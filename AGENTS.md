# AGENTS.md — Diretrizes para Agentes de Codificação

> **Fonte da verdade:** Antes de criar ou alterar qualquer tabela, RPC, política RLS, regra de negócio, permissão ou tela, consulte [SPEC.md](./SPEC.md).

---

## 1. Contexto Rápido e Stack

Projeto **Água Viva Campo Novo**: aplicativo web **mobile-first (PWA)** com suporte web/desktop para gestão comunitária de consumo de água, rateio de custos e contabilidade, migrado de `Água Viva Campo Novo.ods`.

- **Frontend:** React 19 + Vite + TypeScript (`strict: true`) + Tailwind CSS + shadcn/ui (Radix UI) + Lucide React + Recharts + TanStack Query + React Router + React Hook Form + Zod + `vite-plugin-pwa`.
- **Hospedagem Frontend (Custo Zero):** Vercel ou Cloudflare Pages.
- **Backend / Infra (Custo Zero):** **Supabase Free Tier** — Supabase Auth (Google + E-mail/Senha), PostgreSQL (`supabase/migrations/` com RLS, Triggers e SQL RPCs) e Supabase Storage (bucket privado `attachments`).
- **Testes:** Vitest + Testing Library + suíte de testes de RLS/SQL contra PostgreSQL/Supabase.

---

## 2. Restrições Invioláveis (Hard Rules)

1. **Zero Custo / Supabase Free Tier Only:**
   - **Proibido** introduzir servidores backend pagos, containers ou recursos fora da camada gratuita do Supabase e hospedagem estática gratuita.
   - Lógica de cálculo roda em funções puras (`src/domain/`); operações transacionais multi-tabela rodam em **SQL RPCs** no PostgreSQL; carga inicial roda via script local administrativo (`scripts/seed.ts`) ou SQL (`supabase/seed.sql`).
2. **RBAC Autoritativo no PostgreSQL (RLS + Triggers + RPCs):**
   - Nunca dependa apenas de esconder botões ou rotas na UI. Toda regra de permissão (`user`, `admin`, `super_admin`, `active`) deve ser aplicada via **Row Level Security (RLS)**, triggers e RPCs (`SECURITY DEFINER` com `SET search_path = public` e validação explícita de papel).
   - Toda alteração em tabelas ou fluxos de permissão exige atualização simultânea das migrações em `supabase/migrations/` e da suíte de testes de RLS.
3. **Precisão Numérica (Sem Ponto Flutuante em Dinheiro/Volume):**
   - Valores monetários são sempre armazenados e somados em **centavos inteiros** (`amount_cents`, `total_cost_cents`, `paid_cents`).
   - Leituras e consumos são calculados em **litros inteiros** (`Math.round(m3 * 1000)`), exibindo `m³` com até 3 casas decimais na UI.
   - O rateio do período **sempre** usa o **Método dos Maiores Restos (Largest Remainder Method)** para que `SUM(charge_cents) === total_cost_cents`.
4. **Domínio Puro em `src/domain/`:**
   - Cálculos de consumo, troca de hidrômetro, consumo atípico, tarifa (`R$/m³`), rateio, status contábil, texto para WhatsApp e exportação CSV devem ser **funções puras** sem imports de React ou `@supabase/supabase-js`, com testes unitários em Vitest.
5. **Atomicidade e Auditoria Obrigatórias:**
   - Operações compostas (fechamento/destravamento de período, criação/estorno de lançamento, registro de pagamento, alteração de papel/ativação de usuário) devem executar em transação SQL (**RPCs**) no PostgreSQL.
   - Toda ação crítica de `admin` ou `super_admin` deve registrar um evento *append-only* na tabela `public.audit_logs` (cujas políticas RLS nunca permitem `UPDATE` ou `DELETE`).
6. **Proteção contra Lockout do `super_admin`:**
   - Impedir (tanto na UI quanto em trigger/RLS do PostgreSQL) que um `super_admin` altere o próprio `role` ou defina `active = false` para si mesmo.
7. **Separação de Entidades (`profiles` × `members`):**
   - Nunca fundir contas de acesso (`public.profiles`) com unidades consumidoras/hidrômetros (`public.members`). O vínculo é opcional e N:N via tabela associativa `public.profile_members`.
8. **Anexos no Supabase Storage (Bucket Privado `attachments`):**
   - O bucket `attachments` deve ser **privado (`public = false`)**, protegido por RLS em `storage.objects` e acessado na UI exclusivamente por **Signed URLs** temporárias carregadas sob demanda.
   - Comprimir fotos no cliente antes do upload (WebP com fallback JPEG, dimensão máx. `1280px`), respeitando o teto de **`2 MB` (`2097152 bytes`)** no bucket e aceitando PDF apenas em custos e comprovantes de pagamento, via `AttachmentStorageAdapter` (`src/services/attachments/`).
   - **Proibido** tornar o bucket público, **proibido** armazenar binários/Base64 dentro das tabelas PostgreSQL e **proibido** usar links públicos do Google Drive.
9. **Governança de `app_settings` e Imutabilidade Pós-Pagamento:**
   - Apenas `super_admin` pode alterar `public.app_settings` (chave PIX, prazo padrão de vencimento).
   - Lançamentos com `paid_cents > 0` nunca são editados ou apagados diretamente: correções exigem `reversal` + novo lançamento/ajuste com justificativa obrigatória (`reason`).
10. **Travamento em Dois Níveis (`readings_locked` / `accounting_locked`) e Modo Online:**
    - Uma vez fechado o bloco de leituras (`readings_locked = true`), `readings`, `costs` e seus anexos ficam imutáveis no RLS/RPCs. Uma vez fechada a contabilidade (`accounting_locked = true`), `ledger_entries`, `ledger_payments` e comprovantes ficam imutáveis. **Apenas `super_admin`** pode destravar (`true → false`) mediante justificativa gravada em `audit_logs`.
    - Operar em modo online padrão (**sem** persistência offline de banco de dados no cliente).

---

## 3. Estrutura de Diretórios Prevista

```text
agua-viva-app/
├── SPEC.md
├── AGENTS.md
├── supabase/
│   ├── config.toml
│   ├── migrations/              # Schema PostgreSQL, triggers, RLS, Storage policies e RPCs
│   ├── seed.sql                 # Opcional: seed SQL complementar
│   └── tests/                   # Testes de RLS, travas e RPCs
├── scripts/
│   └── seed.ts                  # Importação idempotente (Jul–Nov/2026) e bootstrap super_admin
├── src/
│   ├── domain/                  # Funções puras + testes unitários (*.test.ts)
│   │   ├── consumption.ts       # Consumo normal, leitura inicial, troca de hidrômetro e consumo atípico
│   │   ├── apportionment.ts     # Tarifa R$/m³ e Método dos Maiores Restos
│   │   ├── ledger.ts            # Status contábil, saldo restante, vencimento (+35d)
│   │   ├── whatsapp.ts          # Templates de cobrança individual e resumo mensal
│   │   ├── csv.ts               # Exportação CSV PT-BR (separador ';' e UTF-8 BOM)
│   │   └── formatting.ts        # Formatação pt-BR (R$, m³, DD/MM/AAAA) e conversões inteiras
│   ├── services/
│   │   ├── supabase/            # Cliente @supabase/supabase-js, tipos gerados e chamadas RPC
│   │   └── attachments/         # Compressor client-side, Signed URLs e AttachmentStorageAdapter
│   ├── components/
│   │   ├── ui/                  # Componentes base shadcn/ui
│   │   ├── layout/              # Shell responsivo (Bottom Nav mobile + Sidebar desktop)
│   │   └── shared/              # Badges de status, empty states, dialogs, upload e lightbox
│   └── features/
│       ├── auth/                # Login Google/E-mail, cadastro, aguardando aprovação, guards
│       ├── dashboard/           # KPIs, gráficos Recharts e card Minhas Unidades
│       ├── periods/             # Lista, criação, fechamento e destravamento de períodos
│       ├── costs/               # Lançamento de despesas por categoria + anexos/PDF
│       ├── readings/            # Lançamento de hidrômetros + troca de medidor + fotos
│       ├── ledger/              # Contabilidade, pagamentos parciais/totais, ajustes/estornos
│       ├── members/             # Cadastro de sócios e histórico individual
│       ├── users/               # Gestão RBAC (Admin gere User; Super Admin gere todos)
│       ├── settings/            # Chave PIX, prazo padrão de vencimento, exportação CSV
│       └── audit/               # Visualização da trilha audit_logs
└── tests/
    └── rls/                     # Suíte de testes de integração para RLS e travas
```

---

## 4. Convenções de Código, Idioma e UX Mobile-First

- **Idioma:**
  - Código-fonte, nomes de arquivos, tabelas/colunas SQL (`snake_case` no PostgreSQL: `ledger_entries`, `consumption_liters`, `meter_replaced`), tipos TypeScript e mensagens de commit em **inglês**.
  - Toda a interface do usuário, rótulos, erros de validação, formatação numérica (`R$ 1.234,56`, `12,340 m³`, `DD/MM/AAAA`) e textos de WhatsApp em **português brasileiro (pt-BR)**.
- **Tipagem e Validação:**
  - `strict: true` no `tsconfig.json`; **proibido usar `any`**.
  - Validar todos os formulários e entradas numéricas com schemas **Zod** antes de persistir no Supabase.
- **Mobile-First Real:**
  - Projetar e validar primeiro em viewport mobile (`375×812`) e depois em desktop (`1280×800`).
  - Alvos de toque com altura/largura mínima de **`44×44px`** (especialmente na tela de lançamento de leituras em campo).
  - Usar `inputMode="decimal"` em campos de leitura (`m³`) e valores monetários (`R$`), aceitando vírgula ou ponto na digitação e convertendo com segurança.
  - Em mobile, renderizar listas financeiras, leituras e sócios em **cards** sem scroll horizontal forçado; usar tabelas completas apenas em breakpoints `md:` / `lg:`.
- **Segurança de Segredos:**
  - Nunca commitar `.env.local`, `.env` ou a chave `SUPABASE_SERVICE_ROLE_KEY`. No frontend, usar apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`, mantendo `.env.example` documentado.

---

## 5. Comandos Padrão e Definition of Done (DoD)

Scripts padrão esperados no `package.json`:

```bash
npm run dev          # Servidor local Vite
npm run build        # Build de produção + geração do manifest/SW PWA
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm test             # Testes unitários (Vitest)
npm run test:rls     # Testes de políticas RLS, triggers e RPCs no Supabase/PostgreSQL
npm run seed         # Execução local idempotente da carga inicial
```

### Checklist antes de considerar uma tarefa concluída
- [ ] `npm run typecheck` e `npm run lint` passam sem erros ou warnings novos.
- [ ] Toda lógica de cálculo adicionada/alterada em `src/domain/` possui testes unitários em `npm test` cobrindo casos de borda.
- [ ] Se houve mudança em permissões, triggers, RPCs ou schema, `supabase/migrations/` e `npm run test:rls` foram atualizados e passaram.
- [ ] A tela foi verificada em viewport mobile (`375px`) e desktop (`1280px`), sem quebra de layout ou overflow horizontal.
- [ ] Se algum contrato de dados ou fluxo mudou, [SPEC.md](./SPEC.md) foi atualizado junto com o código.

### Fluxo de Entrega por Fases e Git
- Executar o desenvolvimento **estritamente fase por fase** (Fases 1 a 5 da Seção 8 do [SPEC.md](./SPEC.md)), sem misturar escopos de fases futuras.
- Ao concluir uma fase e validar 100% do checklist acima (incluindo `npm run build`), criar um **commit Git limpo em inglês (Conventional Commits)** representando a entrega da fase (ex.: `feat(phase-1): scaffold app and pure domain engine with unit tests`, `feat(phase-2): implement supabase schema, RLS, auth and RBAC`).
- Reportar ao usuário o resumo da fase concluída (arquivos criados/alterados, resultados dos testes e hash do commit) antes de avançar para a próxima fase.
- Nunca commitar `.env.local` ou chaves privadas (`SUPABASE_SERVICE_ROLE_KEY`).

---

## 6. Armadilhas Conhecidas (Pitfalls)

- **Nunca calcular consumo total pela diferença da soma bruta das leituras:** isso quebra quando há entrada de novo sócio, leitura menor ou troca de hidrômetro (bug real encontrado em Set/2026 na planilha original). Sempre somar os `consumption_liters` individuais válidos.
- **Nunca confiar em `active: true` ou `role: 'admin'` vindos do cliente no cadastro:** o trigger `on_auth_user_created` em `auth.users` deve sempre inserir `public.profiles` com `role = 'user'` e `active = false`.
- **Nunca permitir que `admin` edite um `admin` ou `super_admin`:** políticas/triggers em `public.profiles` e `public.profile_members` devem bloquear alterações em perfis privilegiados por um `admin` comum.
- **Cuidado com `SECURITY DEFINER` em RPCs:** toda função `SECURITY DEFINER` deve definir `SET search_path = public` e validar `public.is_admin()` / `public.is_super_admin()` no início do corpo da função.
- **Idempotência de rateio:** ao fechar as leituras de um período, sempre usar o ID determinístico `rateio_{periodId}_{memberId}` em `ledger_entries` para evitar cobranças duplicadas.
- **Períodos `baseline` e consumo zero:** períodos com `kind = 'baseline'` (Jul/2026) e sócios com `consumption_liters = 0` (ex.: `Vanderlei Tatim`) **não** devem gerar lançamentos em `ledger_entries`.
- **Bucket `attachments` sempre privado + limpeza de órfãos:** nunca deixar o bucket `attachments` público; acessar somente via Signed URLs; ao remover um anexo, remover o objeto do Storage e a linha em `public.attachments`.
- **Bloqueio de `app_settings` e destravamento para `admin`:** garantir no RLS e nas RPCs que apenas `super_admin` edite `public.app_settings` ou execute transição `true → false` em `readings_locked` e `accounting_locked`.
- **`period_id` obrigatório em `ledger_entries`, `ledger_payments` e `attachments`:** garante que todas as políticas RLS verifiquem `is_readings_unlocked(period_id)` e `is_accounting_unlocked(period_id)` sem brechas.
- **Pausa do Supabase Free Tier (7 dias sem uso):** avisar o usuário caso ocorra erro de conexão após dias sem atividade (basta restaurar no painel do Supabase ou manter um *keep-alive* semanal).
