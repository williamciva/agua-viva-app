# AGENTS.md — Diretrizes para Agentes de Codificação

> **Fonte da verdade:** Antes de criar ou alterar qualquer coleção, regra de negócio, permissão ou tela, consulte [SPEC.md](./SPEC.md).

---

## 1. Contexto Rápido e Stack

Projeto **Água Viva Campo Novo**: aplicativo web **mobile-first (PWA)** com suporte web/desktop para gestão comunitária de consumo de água, rateio de custos e contabilidade, migrado de `Água Viva Campo Novo.ods`.

- **Frontend:** React 19 + Vite + TypeScript (`strict: true`) + Tailwind CSS + shadcn/ui (Radix UI) + Lucide React + Recharts + TanStack Query + React Router + React Hook Form + Zod + `vite-plugin-pwa`.
- **Backend / Infra (Custo Zero):** **Firebase Spark Plan** — Firebase Authentication (Google + E-mail/Senha), Cloud Firestore (`firestore.rules` + `firestore.indexes.json`) e Firebase Hosting.
- **Testes:** Vitest + Testing Library + `@firebase/rules-unit-testing` (com Firebase Emulator Suite).

---

## 2. Restrições Invioláveis (Hard Rules)

1. **Zero Custo / Firebase Spark Only:**
   - **Proibido** introduzir Cloud Functions, Cloud Run, triggers server-side ou qualquer serviço que exija o plano **Blaze** ou hospedagem backend paga.
   - Todo processamento roda no cliente (`src/domain/`) ou via scripts locais administrativos (`scripts/`).
2. **RBAC Autoritativo no Banco (`firebase/firestore.rules`):**
   - Nunca dependa apenas de esconder botões ou rotas na UI. Toda regra de permissão (`user`, `admin`, `super_admin`, `active`) deve ser aplicada nas `firestore.rules`.
   - Toda alteração em coleções ou fluxos de permissão exige atualização simultânea das `firestore.rules` e da suíte de testes de segurança.
3. **Precisão Numérica (Sem Ponto Flutuante em Dinheiro/Volume):**
   - Valores monetários são sempre armazenados e somados em **centavos inteiros** (`amountCents`, `totalCostCents`, `paidCents`).
   - Leituras e consumos são calculados em **litros inteiros** (`Math.round(m3 * 1000)`), exibindo `m³` com até 3 casas decimais na UI.
   - O rateio do período **sempre** usa o **Método dos Maiores Restos (Largest Remainder Method)** para que `SUM(chargeCents) === totalCostCents`.
4. **Domínio Puro em `src/domain/`:**
   - Cálculos de consumo, troca de hidrômetro, tarifa (`R$/m³`), rateio, status de lançamentos e geração de texto para WhatsApp devem ser **funções puras** sem imports de React ou Firebase SDK, com testes unitários em Vitest.
5. **Atomicidade e Auditoria Obrigatórias:**
   - Operações multi-documento (fechamento/reabertura de período, criação de lançamento/ajuste manual, estorno, alteração de papel/ativação de usuário) devem usar **`writeBatch` ou `runTransaction`**.
   - Toda ação crítica de `admin` ou `super_admin` deve registrar um evento *append-only* na coleção `audit_logs` (que nunca permite `update` ou `delete`).
6. **Proteção contra Lockout do `super_admin`:**
   - Impedir (tanto na UI quanto nas `firestore.rules`) que um `super_admin` altere o próprio `role` ou defina `active: false` para si mesmo.
7. **Separação de Entidades (`users` × `members`):**
   - Nunca fundir contas de acesso (`users/{uid}`) com unidades consumidoras/hidrômetros (`members/{memberId}`). O vínculo é opcional via `linkedMemberIds: string[]`.
8. **Anexos Fotográficos no Spark (`attachments`):**
   - Comprimir fotos no cliente antes do upload (WebP com fallback JPEG, dimensão máx. `1280px`, teto rígido `409600` bytes / `400 KB`) e persistir como `Bytes` exclusivamente na coleção dedicada `attachments/{attachmentId}` via `AttachmentStorageAdapter` (`src/services/attachments/`), com carregamento sob demanda.
   - **Proibido** embutir binários/Base64 dentro de `readings`, `costs` ou `ledger_entries`, **proibido** usar links públicos do Google Drive e **proibido** ativar Cloud Storage (Blaze).
9. **Governança de `settings/app` e Imutabilidade Pós-Pagamento:**
   - Apenas `super_admin` pode alterar `settings/app` (chave PIX, prazo padrão de vencimento).
   - Lançamentos com `paidCents > 0` nunca são editados ou apagados diretamente: correções exigem `reversal` + novo lançamento/ajuste com justificativa obrigatória (`reason`).
10. **Travamento em Dois Níveis (`readingsLocked` / `accountingLocked`) e Modo Online:**
   - Uma vez fechado o bloco de leituras (`readingsLocked == true`), `readings`, `costs` e seus anexos ficam imutáveis nas `firestore.rules`. Uma vez fechada a contabilidade (`accountingLocked == true`), `ledger_entries`, pagamentos e comprovantes ficam imutáveis. **Apenas `super_admin`** pode destravar (`true → false`) mediante justificativa em `audit_logs`.
   - **Proibido** ativar persistência offline do Firestore (`persistentLocalCache`); operar em modo online padrão.

---

## 3. Estrutura de Diretórios Prevista

```text
agua-viva-app/
├── SPEC.md
├── AGENTS.md
├── firebase/
│   ├── firestore.rules
│   └── firestore.indexes.json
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
│   │   ├── firebase/            # Inicialização SDK, repositórios Firestore e batches
│   │   └── attachments/         # Compressor client-side (<= 400 KB) e AttachmentStorageAdapter
│   ├── components/
│   │   ├── ui/                  # Componentes base shadcn/ui
│   │   ├── layout/              # Shell responsivo (Bottom Nav mobile + Sidebar desktop)
│   │   └── shared/              # Badges de status, empty states, dialogs, upload e lightbox de fotos
│   └── features/
│       ├── auth/                # Login Google/E-mail, cadastro, aguardando aprovação, guards
│       ├── dashboard/           # KPIs, gráficos Recharts e card Minhas Unidades
│       ├── periods/             # Lista, criação, fechamento e reabertura de períodos
│       ├── costs/               # Lançamento de despesas por categoria
│       ├── readings/            # Lançamento de hidrômetros + fluxo de troca de medidor
│       ├── ledger/              # Contabilidade, pagamentos parciais/totais, ajustes/estornos
│       ├── members/             # Cadastro de sócios e histórico individual
│       ├── users/               # Gestão RBAC (Admin gere User; Super Admin gere todos)
│       ├── settings/            # Chave PIX, prazo padrão de vencimento, exportação CSV
│       └── audit/               # Visualização da trilha audit_logs
└── tests/
    └── rules/                   # Testes de Firestore Security Rules no emulador
```

---

## 4. Convenções de Código, Idioma e UX Mobile-First

- **Idioma:**
  - Código-fonte, nomes de arquivos, coleções, campos do Firestore, tipos TypeScript e mensagens de commit em **inglês** (`ledger_entries`, `consumptionLiters`, `meterReplaced`).
  - Toda a interface do usuário, rótulos, erros de validação, formatação numérica (`R$ 1.234,56`, `12,340 m³`, `DD/MM/AAAA`) e textos de WhatsApp em **português brasileiro (pt-BR)**.
- **Tipagem e Validação:**
  - `strict: true` no `tsconfig.json`; **proibido usar `any`**.
  - Validar todos os formulários e entradas numéricas com schemas **Zod** antes de persistir no Firestore.
- **Mobile-First Real:**
  - Projetar e validar primeiro em viewport mobile (`375×812`) e depois em desktop (`1280×800`).
  - Alvos de toque com altura/largura mínima de **`44×44px`** (especialmente na tela de lançamento de leituras em campo).
  - Usar `inputMode="decimal"` em campos de leitura (`m³`) e valores monetários (`R$`), aceitando vírgula ou ponto na digitação e convertendo com segurança.
  - Em mobile, renderizar listas financeiras, leituras e sócios em **cards** sem scroll horizontal forçado; usar tabelas completas apenas em breakpoints `md:` / `lg:`.
- **Segurança de Segredos:**
  - Nunca commitar `.env.local`, chaves privadas ou arquivos de credencial do Firebase Admin SDK (`serviceAccountKey.json`). Manter apenas `.env.example` documentado.

---

## 5. Comandos Padrão e Definition of Done (DoD)

Scripts padrão esperados no `package.json`:

```bash
npm run dev          # Servidor local Vite
npm run build        # Build de produção + geração do manifest/SW PWA
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint
npm test             # Testes unitários (Vitest)
npm run test:rules   # Testes das Firestore Security Rules (Firebase Emulator)
npm run seed         # Execução local idempotente da carga inicial (via Admin SDK)
```

### Checklist antes de considerar uma tarefa concluída
- [ ] `npm run typecheck` e `npm run lint` passam sem erros ou warnings novos.
- [ ] Toda lógica de cálculo adicionada/alterada em `src/domain/` possui testes unitários em `npm test` cobrindo casos de borda.
- [ ] Se houve mudança em permissões ou schema, `firebase/firestore.rules` e `npm run test:rules` foram atualizados e passaram.
- [ ] A tela foi verificada em viewport mobile (`375px`) e desktop (`1280px`), sem quebra de layout ou overflow horizontal.
- [ ] Se algum contrato de dados ou fluxo mudou, [SPEC.md](./SPEC.md) foi atualizado junto com o código.

### Fluxo de Entrega por Fases e Git
- Executar o desenvolvimento **estritamente fase por fase** (Fases 1 a 5 da Seção 8 do [SPEC.md](./SPEC.md)), sem misturar escopos de fases futuras.
- Ao concluir uma fase e validar 100% do checklist acima (incluindo `npm run build`), criar um **commit Git limpo em inglês (Conventional Commits)** representando a entrega da fase (ex.: `feat(phase-1): scaffold app and pure domain engine with unit tests`, `feat(phase-2): implement auth, RBAC and Firestore security rules`).
- Reportar ao usuário o resumo da fase concluída (arquivos criados/alterados, resultados dos testes e hash do commit) antes de avançar para a próxima fase.
- Nunca commitar `.env.local`, chaves privadas ou `serviceAccountKey.json`.

---

## 6. Armadilhas Conhecidas (Pitfalls)

- **Nunca calcular consumo total pela diferença da soma bruta das leituras:** isso quebra quando há entrada de novo sócio, leitura menor ou troca de hidrômetro (bug real encontrado em Set/2026 na planilha original). Sempre somar os `consumptionLiters` individuais válidos.
- **Nunca confiar em `active: true` ou `role: 'admin'` vindos do cliente no auto-cadastro:** `firestore.rules` deve exigir `role == 'user'`, `active == false` e `linkedMemberIds == []` no `create` de `users/{uid}`.
- **Nunca permitir que `admin` edite um `admin` ou `super_admin`:** apenas `super_admin` pode alterar `role` ou ativar/desativar contas com papel `admin`.
- **Idempotência de rateio:** ao fechar um período, sempre usar o ID determinístico `rateio_{periodId}_{memberId}` em `ledger_entries` para evitar cobranças duplicadas em caso de reenvio ou reabertura.
- **Períodos `baseline` e consumo zero:** períodos com `kind === 'baseline'` (Jul/2026) e sócios com `consumptionLiters === 0` (ex.: `Vanderlei Tatim`) **não** devem gerar lançamentos em `ledger_entries`.
- **Nunca gravar `Bytes`/Base64 em documentos operacionais:** manter binários exclusivamente em `attachments/{attachmentId}` para não destruir a performance e o consumo de leitura das listagens de `readings`, `costs` e `ledger_entries`.
- **Validação de anexos nas `firestore.rules` e limpeza de órfãos:** exigir `sizeBytes <= 409600`, `data.size() <= 409600` e `mimeType` de imagem permitido na criação em `attachments`; ao substituir ou remover uma foto, excluir o documento antigo de `attachments` no mesmo `writeBatch`.
- **Bloqueio de `settings/app` para `admin`:** garantir nas `firestore.rules` e nos testes que apenas `super_admin` possa gravar em `settings/{docId}`.
- **`periodId` obrigatório em `ledger_entries` e `attachments`:** todo lançamento contábil e todo anexo deve possuir `periodId` válido para que as `firestore.rules` validem `readingsLocked` e `accountingLocked` sem brechas; `admin` nunca pode executar transição `true → false` nessas travas.
