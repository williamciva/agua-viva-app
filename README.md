# Água Viva Campo Novo

Aplicativo web **mobile-first (PWA)** com suporte desktop para gestão comunitária de consumo de água, rateio de custos e contabilidade da associação **Água Viva Campo Novo**, substituindo a planilha original (`Água Viva Campo Novo.ods`).

Projetado para operar com **custo zero** utilizando **Supabase Free Tier** (PostgreSQL, Auth, RLS, SQL RPCs e Storage privado) e hospedagem estática gratuita (Vercel ou Cloudflare Pages).

> Para detalhes completos de arquitetura, regras de negócio e schema do banco, consulte [SPEC.md](./SPEC.md) e [AGENTS.md](./AGENTS.md).

---

## Principais Funcionalidades

- **Autenticação e Controle de Acesso (RBAC):** Login com Google OAuth ou E-mail/Senha via Supabase Auth. Novos cadastros iniciam inativos (`active = false`) até aprovação. Três perfis (`user`, `admin`, `super_admin`) aplicados diretamente no PostgreSQL via Row Level Security (RLS), triggers e RPCs.
- **Dashboard Analítico:** Visão geral com KPIs do período, gráficos de evolução de custos, consumo e tarifa (`R$/m³`) com Recharts, além do card **Minhas Unidades** para sócios vinculados.
- **Períodos com Travamento em Dois Níveis:** Controle mensal separado para fechamento de **Leituras & Custos** (`readings_locked`) e **Contabilidade** (`accounting_locked`). Apenas `super_admin` pode destravar um bloco fechado, mediante justificativa registrada em auditoria.
- **Lançamento de Custos:** Despesas organizadas por categoria com suporte a anexos (fotos comprimidas ou PDFs em bucket privado).
- **Leituras de Hidrômetros em Campo:** Interface otimizada para celular com alvos de toque amplos, suporte a leitura inicial, troca de hidrômetro, confirmação de leitura menor que a anterior, detecção de consumo atípico e foto do medidor.
- **Motor de Cálculo Exato:** Cálculos em **litros inteiros** e **centavos inteiros** (sem erros de ponto flutuante) e rateio proporcional pelo **Método dos Maiores Restos**, garantindo que a soma das cobranças seja exatamente igual ao custo total do período.
- **Contabilidade e Pagamentos:** Controle de vencimentos (`+35 dias`), pagamentos parciais ou quitação total com comprovantes, lançamentos extras manuais, cancelamento de lançamentos em aberto, estorno (`reversal`) com justificativa obrigatória e geração de mensagens prontas para WhatsApp.
- **Sócios / Unidades Consumidoras:** Cadastro das unidades residenciais e comunitárias com histórico individual de consumo e financeiro, além de vínculo N:N com contas de usuários.
- **Auditoria e Exportação:** Trilha *append-only* em `audit_logs` para ações críticas e exportação CSV em padrão PT-BR (`;` e UTF-8 BOM).

---

## Stack Tecnológica

- **Frontend:** React 19, Vite, TypeScript (`strict: true`), Tailwind CSS, shadcn/ui (Radix UI), Lucide React
- **Estado, Rotas e Validação:** TanStack Query, React Router, React Hook Form, Zod
- **Gráficos e PWA:** Recharts, `vite-plugin-pwa` (Workbox)
- **Backend / Banco (Custo Zero):** Supabase Free Tier (PostgreSQL, Auth, RLS, Triggers, SQL RPCs, Storage privado `attachments`)
- **Testes:** Vitest (testes unitários de domínio + suíte de testes de RLS/SQL)

---

## Estrutura do Projeto

```text
agua-viva-app/
├── SPEC.md                     # Especificação completa do sistema
├── AGENTS.md                   # Diretrizes de arquitetura, segurança e desenvolvimento
├── scripts/                    # Scripts administrativos locais (seed e limpeza do banco)
│   ├── seed.ts                 # Carga inicial idempotente (Jul–Nov/2026)
│   ├── clean.ts                # Limpeza de dados mantendo usuários/perfis
│   └── historical-data.ts      # Dados históricos extraídos da planilha original
├── src/
│   ├── domain/                 # Funções puras de cálculo (consumo, rateio, ledger, CSV, WhatsApp) + testes
│   ├── services/
│   │   ├── supabase/           # Cliente Supabase e chamadas tipadas/RPCs
│   │   └── attachments/        # Compressão de imagens, upload e Signed URLs
│   ├── components/
│   │   ├── layout/             # Shell responsivo (Bottom Nav mobile + Sidebar desktop)
│   │   ├── shared/             # Componentes compartilhados (upload, lightbox, badges, modais)
│   │   └── ui/                 # Componentes base shadcn/ui
│   └── features/               # Módulos de tela (auth, dashboard, periods, costs, readings, ledger, members, users, settings, audit)
├── supabase/
│   ├── migrations/             # Schema PostgreSQL, triggers, RLS, Storage policies e RPCs
│   ├── seed.sql                # Seed SQL complementar
│   └── tests/                  # Testes SQL de RLS
└── tests/
    └── rls/                    # Suíte Vitest de validação das políticas RLS e travas
```

---

## Configuração e Execução Local

### 1. Pré-requisitos

- **Node.js** 20+ e **npm**
- Um projeto criado no **Supabase** (Free Tier)

### 2. Instalar dependências

```bash
npm install
```

### 3. Configurar variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha com as credenciais do seu projeto Supabase:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key

# Opcional: apenas para execução local de scripts administrativos (npm run seed / db:clean)
# SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key
```

> Nunca commite `.env.local` ou `SUPABASE_SERVICE_ROLE_KEY` no Git.

### 4. Aplicar migrações no Supabase

Aplique os arquivos em `supabase/migrations/` em ordem cronológica (`202612090001_initial_schema.sql` até `202612090007_check_email_registered.sql`) via Supabase CLI ou SQL Editor do painel do Supabase.

### 5. Carga inicial (opcional)

Com `SUPABASE_SERVICE_ROLE_KEY` configurada no `.env.local` e ao menos um perfil `super_admin` existente (ou informando `SEED_SUPER_ADMIN_EMAIL` no `.env.local`):

```bash
npm run seed
```

### 6. Iniciar o servidor de desenvolvimento

```bash
npm run dev
```

---

## Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor local de desenvolvimento (Vite) |
| `npm run build` | Compila TypeScript e gera o build de produção + PWA (`dist/`) |
| `npm run preview` | Visualiza localmente o build de produção |
| `npm run typecheck` | Executa verificação de tipos (`tsc --noEmit`) |
| `npm run lint` | Executa análise estática com ESLint |
| `npm test` | Executa os testes unitários do domínio (`src/domain/*.test.ts`) |
| `npm run test:coverage` | Executa os testes unitários com relatório de cobertura |
| `npm run test:rls` | Executa a suíte de testes de RLS e travas no Supabase |
| `npm run seed` | Executa a carga inicial idempotente dos dados históricos |
| `npm run db:clean` | Limpa dados operacionais e anexos mantendo contas/perfis |
| `npm run db:reset` | Executa `db:clean` seguido de `seed` |
