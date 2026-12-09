# SPEC.md — Água Viva Campo Novo

> **Versão:** 2.0  
> **Data:** 09/12/2026  
> **Origem dos dados:** `Água Viva Campo Novo.ods`  
> **Escopo:** Aplicativo web mobile-first (PWA) com suporte web/desktop para gestão comunitária de consumo, rateio de custos e contabilidade de água, operando com **custo zero** sobre o **Supabase Free Tier** + hospedagem estática gratuita (**Vercel** ou **Cloudflare Pages**).

---

## 1. Visão Geral e Objetivo

A associação comunitária **Água Viva Campo Novo** gerencia o fornecimento coletivo de água para 16 unidades consumidoras (residências e espaços comunitários). Atualmente, todo o controle mensal de custos, leituras de hidrômetros, cálculo do valor por metro cúbico (`R$/m³`), rateio proporcional e acompanhamento de pagamentos é feito em uma planilha LibreOffice (`Água Viva Campo Novo.ods`).

O objetivo deste projeto é substituir a planilha por um aplicativo web **mobile-first (PWA)** responsivo, também confortável em desktop, com:
- **Custo zero de backend e hospedagem**, utilizando **Supabase Free Tier** (PostgreSQL + Auth + RLS + Storage + SQL RPCs) e frontend estático gratuito;
- **Autenticação** via conta Google e E-mail/Senha;
- **Controle de acesso rigoroso (RBAC)** com três perfis (`Super Admin`, `Admin` e `User`) aplicados diretamente no banco via **Row Level Security (RLS)** e **funções SQL transacionais (`RPC`)**;
- **Travamento em dois níveis** (fechamento de leituras e fechamento de contabilidade) com destravamento exclusivo pelo `Super Admin` mediante justificativa;
- **Auditoria visual com anexos** (fotos de hidrômetros, contas/notas e comprovantes de pagamento em bucket privado no Supabase Storage);
- **Dashboard analítico** para transparência comunitária e acompanhamento financeiro;
- **Motor de cálculo exato** com correção das limitações da planilha original (suporte a troca de hidrômetro, aviso de leitura menor, alerta de consumo atípico, precisão em centavos/litros, lançamentos manuais com justificativa, compartilhamento via WhatsApp e exportação CSV PT-BR).

---

## 2. Análise da Planilha de Origem (`Água Viva Campo Novo.ods`)

### 2.1. Mapeamento das 8 Abas para o Sistema

| Aba da Planilha | Função Original | Destino no Sistema (PostgreSQL) |
| :--- | :--- | :--- |
| `Períodos` | Lista mensal sequencial (`DATE(2026;7;1)` ...) | Tabela `public.periods` (`id: YYYY-MM`) |
| `Sócios` | Cadastro dos 16 nomes de unidades consumidoras | Tabela `public.members` |
| `Custos` | Despesas mensais por categoria + descritivo | Tabela `public.costs` |
| `Leituras_M3` | Matriz de leituras acumuladas por período × sócio | Tabela `public.readings` |
| `Custos_M3` | Custo total, soma das leituras, diferença mensal, `R$/m³` e `¢/m³` | Colunas consolidadas no fechamento em `public.periods` |
| `Consumo_M3` | Consumo mensal por sócio (`leitura atual - leitura anterior`) | `consumption_liters` em `public.readings`, calculado por `src/domain/` |
| `Rateio` | Valor devido por sócio (`consumo × R$/m³`) | Lançamentos `type = 'rateio'` em `public.ledger_entries` |
| `Contabilidade` | Lista achatada de débitos > 0, vencimento (`+35d`) e data de pagamento | Tabelas `public.ledger_entries` e `public.ledger_payments` |

### 2.2. Inventário de Dados Históricos (Seed Inicial)

#### Sócios / Unidades Consumidoras (16 unidades)
- **Unidades Comunitárias / Públicas (4):** `Colégio`, `CTG`, `Posto de Saúde`, `Salão`.
- **Unidades Residenciais (12):** `Dirceu`, `Fabio Dalponte`, `Iracema`, `João Cunha`, `Leonir Dalponte`, `Lurdes`, `Matheus Basso`, `Nair`, `Vanderlei Tatim`, `Vina`, `Walmor`, `Zeneiva`.
- **Observação histórica:** `Vanderlei Tatim` manteve leitura constante em `183,120 m³` de Jul/2026 a Nov/2026 (`consumo = 0 m³` em todos os meses).

#### Períodos e Contabilidade (Jul/2026 – Nov/2026)

| Período | Tipo / Travas Iniciais | Custo Total (Eletricidade) | Consumo Considerado | Tarifa (`R$/m³`) | Lançamentos em Contabilidade | Situação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Jul/2026** (`2026-07`) | `baseline` / totalmente travado | R$ 170,62 | `0,000 m³` (leituras iniciais) | R$ 0,00 | 0 cobranças (mês marco zero) | Fechado (sem rateio) |
| **Ago/2026** (`2026-08`) | `regular` / totalmente travado | R$ 125,11 | `85,384 m³` | R$ 1,4653 | 13 débitos | Todos pagos em 05/09/2026 |
| **Set/2026** (`2026-09`) | `regular` / totalmente travado | R$ 147,54 | Planilha: `88,955 m³` / Soma real: `88,990 m³` | Planilha: R$ 1,6586 | 14 débitos | Todos pagos em 06/10/2026 |
| **Out/2026** (`2026-10`) | `regular` / totalmente travado | R$ 154,98 | `107,000 m³` | R$ 1,4484 | 14 débitos | Todos pagos em 05/11/2026 |
| **Nov/2026** (`2026-11`) | `regular` / leituras travadas, contabilidade aberta | R$ 223,36 | `123,000 m³` | R$ 1,8159 | 14 débitos (venc. 06/12/2026) | Em aberto (sem data de pagamento) |

Total histórico a importar na carga inicial: **16 sócios**, **5 períodos**, **5 registros de custos**, **80 leituras** e **55 lançamentos contábeis** (com **41 pagamentos quitados** referentes a Ago–Out/2026).

> **Nota sobre Set/2026 na importação histórica:** Na planilha, a leitura de `Dirceu` caiu de `1611,035` (Ago) para `1611,000` (Set). Como `Custos_M3` calculava a diferença pela soma total das leituras (`37826,120 - 37737,165 = 88,955 m³`) enquanto `Consumo_M3` truncava o negativo de Dirceu para `0` (soma real `88,990 m³`), a tarifa da planilha ficou ligeiramente maior. Para preservar a **fidelidade histórica contábil** do que já foi pago em Set/2026, o seed importa os valores históricos exatos já consolidados para Jul–Nov/2026 (sinalizando `lower_than_previous_confirmed = true` e nota explicativa no registro de Set/2026), e aplica integralmente a nova regra corrigida a partir dos próximos períodos.

### 2.3. Problemas da Planilha Corrigidos pelo App
1. **Divergência entre soma das leituras e soma dos consumos:** `Custos_M3` subtraía somas totais de hidrômetros em vez de somar os consumos individuais válidos (`MAX(0, ...)`). O app sempre calcula o consumo total como a soma dos consumos individuais positivos, garantindo que `Σ Rateio = Custo Total`.
2. **Erro de ponto flutuante IEEE-754:** leituras e subtrações geravam ruídos como `11.549999999999272`. O app converte tudo para inteiros (**litros** e **centavos**).
3. **Troca ou reset de hidrômetro:** a planilha zerava o consumo se um hidrômetro fosse substituído. O app suporta troca formal com leitura final do antigo + leitura inicial do novo.
4. **Entrada de novo sócio:** na planilha, um sócio novo com leitura inicial alta distorceria a `Leitura Total M3` do mês. No app, o primeiro registro de um sócio novo pode ser marcado como leitura inicial (`is_initial_reading = true`, consumo `0`).
5. **Tipografia e usabilidade mobile:** corrige `"Eltrecidade"` → `"Eletricidade"` e substitui células horizontais extensas por cartões responsivos otimizados para celular.

---

## 3. Arquitetura e Stack Tecnológica (Custo Zero — Supabase Free Tier)

### 3.1. Por que Supabase Free Tier + Hospedagem Estática Gratuita?
- **Google AI Pro** é uma assinatura voltada a recursos de IA e armazenamento pessoal, não oferecendo banco de dados transacional nem hospedagem de aplicação web.
- **Supabase Free Tier (Gratuito, sem cartão de crédito)** oferece em uma única plataforma **PostgreSQL relacional** (ideal para dados financeiros, `JOIN`s, `CHECK` constraints e transações ACID), **Supabase Auth** (Google OAuth + E-mail/Senha), **Row Level Security (RLS)** nativo e **Supabase Storage** (1 GB gratuito para fotos e PDFs).
- **Observação operacional do Free Tier:** projetos gratuitos do Supabase são pausados automaticamente após **7 dias consecutivos sem nenhuma requisição** ao banco. Basta reativar com 1 clique no painel do Supabase (ou configurar um *keep-alive* semanal opcional via GitHub Actions).
- **Frontend estático gratuito:** hospedagem na **Vercel** ou **Cloudflare Pages** com SSL e deploy contínuo via Git, sem custo.

### 3.2. Diagrama de Arquitetura

```mermaid
flowchart TB
    subgraph Client["Cliente Web / PWA (Mobile-First & Desktop)"]
        UI["React 19 + TypeScript + Tailwind + shadcn/ui"]
        Domain["Motor de Cálculo Puro (src/domain/)"]
        Query["TanStack Query + PWA Instalável (Online)"]
    end

    subgraph Hosting["Hospedagem Estática Gratuita"]
        CDN["Vercel / Cloudflare Pages (HTTPS)"]
    end

    subgraph Supabase["Supabase Free Tier (Custo Zero)"]
        Auth["Supabase Auth\n(Google OAuth + E-mail/Senha)"]
        PG[("PostgreSQL\n(Tabelas + Triggers + SQL RPCs)")]
        RLS["Row Level Security (RLS)\n(RBAC + Travas de Período)"]
        Storage["Supabase Storage\n(Bucket Privado 'attachments')"]
    end

    UI --> Domain
    UI --> Query
    CDN --> Client
    UI -->|Login / JWT| Auth
    UI -->|Queries & RPCs| RLS
    RLS --> PG
    UI -->|Upload / Signed URLs| Storage
    Storage -->|Políticas RLS| PG
```

### 3.3. Stack Tecnológica Definida

| Camada | Tecnologia | Finalidade |
| :--- | :--- | :--- |
| **Core Frontend** | React 19 + Vite + TypeScript (`strict: true`) | SPA rápida e tipada |
| **PWA** | `vite-plugin-pwa` (Workbox) | Instalação na tela inicial do celular e ícones (modo online padrão, sem cache offline de banco) |
| **Estilização / UI** | Tailwind CSS + shadcn/ui (Radix UI) + Lucide React | Interface limpa, acessível e responsiva |
| **Gráficos** | Recharts | Visualizações interativas no Dashboard |
| **Formulários / Validação** | React Hook Form + Zod | Validação estrita antes de enviar ao Supabase |
| **Estado Remoto / Rotas** | TanStack Query + React Router | Cache reativo em memória, estados de loading/erro e rotas protegidas |
| **Autenticação** | Supabase Auth (`@supabase/supabase-js`) | Google Sign-In + E-mail/Senha + recuperação de senha |
| **Banco, RBAC & Transações** | Supabase PostgreSQL + RLS + SQL RPCs | Persistência relacional, integridade referencial, RBAC e atomicidade ACID |
| **Anexos / Arquivos** | Supabase Storage (Bucket privado `attachments`) | Fotos de hidrômetros, contas de energia, notas e comprovantes PIX |
| **Hospedagem Frontend** | Vercel ou Cloudflare Pages | Deploy estático com SSL gratuito |
| **Testes** | Vitest + Testing Library + testes de RLS/SQL (`supabase db test` / client suite) | Testes unitários do domínio, UI e segurança no PostgreSQL |

### 3.4. Limites do Supabase Free Tier e Estratégia Sem Servidor Pago
- **Limites gratuitos:** 500 MB de banco PostgreSQL, 1 GB de Storage, 5 GB de egress/mês e 50.000 MAUs no Auth. Para ~16–50 sócios, o uso estimado ficará abaixo de **2% da cota gratuita**.
- **Sem backend pago / sem Edge Functions obrigatórias:**
  1. **Autorização real** fica 100% no banco via **RLS (`CREATE POLICY`)**, **Triggers** e **SQL RPCs (`SECURITY DEFINER`)** com checagem explícita de papel;
  2. **Cálculos** rodam de forma determinística e testável no cliente em `src/domain/`;
  3. **Atomicidade multi-tabela** (fechar/destravar período, gerar rateio, registrar pagamento, estornar lançamento) roda dentro de transações SQL em RPCs no PostgreSQL + gravação automática em `public.audit_logs`;
  4. **Modo online padrão:** não usar persistência offline de banco, garantindo leitura sempre alinhada com as travas e permissões vigentes no PostgreSQL;
  5. **Seed inicial:** roda localmente via `scripts/seed.ts` (usando `SUPABASE_SERVICE_ROLE_KEY` apenas em máquina local) ou `supabase/seed.sql`.

### 3.5. Estratégia de Anexos (Fotos e Comprovantes) no Supabase Storage
- **Por que NÃO usar Google Drive:** sem backend intermediário para tokens/ACLs, arquivos privados no Drive quebram o acesso para usuários autenticados por E-mail/Senha e para contas desativadas; já links públicos vazam fotos e comprovantes PIX fora das regras de acesso.
- **Solução Adotada (Supabase Storage — 1 GB gratuito, sem cartão de crédito):**
  1. **Bucket privado `attachments`** (`public = false`) protegido por RLS em `storage.objects`: apenas usuários autenticados com `active = true` podem visualizar, e apenas `admin`/`super_admin` podem enviar ou remover (respeitando as travas do período).
  2. **Signed URLs sob demanda:** listagens de leituras, custos e contabilidade consultam apenas metadados leves na tabela `public.attachments`. Quando o usuário clica para abrir o **Lightbox** ou documento, o app solicita uma **Signed URL** temporária (validade de `900s` / 15 minutos).
  3. **Compressão client-side para fotos:** antes do upload, imagens são redimensionadas/comprimidas no navegador (`<canvas>` → `image/webp` com fallback `image/jpeg`, máx. `1280px`, qualidade `~0.75`, alvo `80–200 KB`).
  4. **Limite e tipos aceitos:** teto por arquivo de **`2 MB` (`2097152 bytes`)**; imagens (`image/webp`, `image/jpeg`, `image/png`) em todos os fluxos e também **PDF (`application/pdf`)** em **Custos** (conta de luz/nota fiscal) e **Comprovantes de Pagamento**.
  5. **Convenção de caminho no bucket:** `{period_id}/{entity_type}/{entity_id}/{attachment_id}.{ext}`.
  6. **Projeção de capacidade:** ~35 anexos/mês (~150 KB média) ≈ 5 MB/mês ≈ 60 MB/ano → **~15+ anos** dentro do **1 GB gratuito** sem consumir espaço do banco PostgreSQL.
  7. **Abstração:** encapsular upload, compressão, Signed URL e remoção atrás da interface `AttachmentStorageAdapter` em `src/services/attachments/`.

---

## 4. Autenticação e Controle de Permissões (RBAC)

### 4.1. Métodos de Login e Fluxo de Onboarding Seguro
- Login obrigatório para acessar qualquer dado do sistema.
- Provedores habilitados no Supabase Auth: **Google (OAuth)** e **E-mail/Senha** (com cadastro e "Esqueci minha senha").
- **Proteção contra acesso não autorizado (Trigger `on_auth_user_created`):** ao criar qualquer usuário em `auth.users`, um trigger no PostgreSQL insere automaticamente uma linha em `public.profiles` com:
  - `role = 'user'`
  - `active = false` *(pendente de aprovação)*
- Enquanto `active = false`:
  - Todas as políticas RLS bloqueiam leitura e escrita nas tabelas operacionais e no Storage.
  - A UI exibe a tela `/aguardando-aprovacao` informando que o cadastro aguarda ativação por um administrador (ou "Acesso Desativado" caso um usuário existente tenha sido inativado).
- **Bootstrap do primeiro Super Admin:** definido no setup inicial via `scripts/seed.ts` (ou SQL no painel do Supabase atualizando `public.profiles` para `role = 'super_admin'`, `active = true`).

### 4.2. Papéis (Roles) e Matriz de Permissões

| Capacidade / Funcionalidade | Pendente / Inativo | `user` (Ativo) | `admin` (Ativo) | `super_admin` (Ativo) |
| :--- | :---: | :---: | :---: | :---: |
| Ver tela de aprovação / logout | ✅ | ✅ | ✅ | ✅ |
| Ver Dashboard, Custos, Leituras, Rateio e Contabilidade (todos os sócios) | ❌ | ✅ (Leitura) | ✅ | ✅ |
| Ver histórico detalhado por sócio e gerar resumo WhatsApp | ❌ | ✅ (Leitura) | ✅ | ✅ |
| Visualizar anexos (fotos de leituras, custos/PDFs e comprovantes) | ❌ | ✅ (Leitura) | ✅ | ✅ |
| Anexar / remover fotos e comprovantes (enquanto etapa destravada) | ❌ | ❌ | ✅ | ✅ |
| Cadastrar / editar / inativar Sócios (`members`) | ❌ | ❌ | ✅ | ✅ |
| Criar / editar Períodos, Custos e Leituras (enquanto `readings_locked = false`) | ❌ | ❌ | ✅ | ✅ |
| Fechar (travar) Leituras/Custos e Fechar (travar) Contabilidade de um período | ❌ | ❌ | ✅ | ✅ |
| Destravar Leituras/Custos ou Destravar Contabilidade de um período fechado | ❌ | ❌ | ❌ | ✅ *(com motivo)* |
| Registrar pagamentos (total/parcial) e lançamentos/ajustes manuais (enquanto `accounting_locked = false`) | ❌ | ❌ | ✅ | ✅ |
| Estornar/cancelar lançamentos manuais com justificativa (enquanto `accounting_locked = false`) | ❌ | ❌ | ✅ | ✅ |
| Ativar / desativar usuários com papel `user` e vincular sócios (`profile_members`) de `user` | ❌ | ❌ | ✅ | ✅ |
| Ativar / desativar usuários `admin` | ❌ | ❌ | ❌ | ✅ |
| Promover / rebaixar papéis (`user` ↔ `admin` ↔ `super_admin`) | ❌ | ❌ | ❌ | ✅ |
| Editar configurações globais (`app_settings` — chave PIX, vencimento padrão) | ❌ | ❌ | ❌ | ✅ |
| Visualizar logs de auditoria (`audit_logs`) | ❌ | ❌ | ✅ | ✅ |
| Auto-rebaixar ou auto-desativar a própria conta | ❌ | ❌ | ❌ | ❌ *(bloqueado)* |

### 4.3. Especificação de Segurança no PostgreSQL (RLS + Triggers + RPCs)

Funções auxiliares SQL (`SECURITY DEFINER`, `SET search_path = public`, `STABLE`):
- `public.current_user_role()` → retorna o `role` do usuário autenticado (`auth.uid()`) se `active = true`, caso contrário `NULL`.
- `public.is_active_user()` → `true` se existir perfil em `public.profiles` com `id = auth.uid()` e `active = true`.
- `public.is_admin()` → `public.current_user_role() IN ('admin', 'super_admin')`.
- `public.is_super_admin()` → `public.current_user_role() = 'super_admin'`.
- `public.is_readings_unlocked(p_period_id text)` → `EXISTS (SELECT 1 FROM public.periods WHERE id = p_period_id AND readings_locked = false)`.
- `public.is_accounting_unlocked(p_period_id text)` → `EXISTS (SELECT 1 FROM public.periods WHERE id = p_period_id AND accounting_locked = false)`.

Políticas RLS e travas obrigatórias por tabela:
1. **`public.profiles`**:
   - `SELECT`: próprio usuário (`id = auth.uid()`) OU `public.is_admin()`.
   - `INSERT`: bloqueado para clientes (`false`); criado exclusivamente pelo trigger `on_auth_user_created` com `role = 'user'` e `active = false`.
   - `UPDATE`:
     - **Próprio usuário (`id = auth.uid()`):** permitido via RPC ou política restrita apenas para `display_name` (trigger `BEFORE UPDATE` impede usuário comum de alterar `role` ou `active`).
     - **`admin`:** permitido apenas quando `OLD.role = 'user'` e `NEW.role = 'user'` (não pode editar `admin` nem `super_admin`).
     - **`super_admin`:** pode alterar `role` e `active` de outros usuários; **trigger/CHECK impede** que `auth.uid() = id` altere o próprio `role` ou defina `active = false` (proteção anti-lockout).
   - `DELETE`: negado (`false`); usar `active = false`.
2. **`public.profile_members` (vínculo Usuário ↔ Sócio)**:
   - `SELECT`: próprio usuário (`profile_id = auth.uid()`) OU `public.is_admin()`.
   - `INSERT`, `UPDATE`, `DELETE`: `public.is_admin()` quando o `profile_id` alvo tiver `role = 'user'`, ou `public.is_super_admin()` para qualquer perfil.
3. **`public.members`**:
   - `SELECT`: `public.is_active_user()`.
   - `INSERT`, `UPDATE`, `DELETE`: `public.is_admin()`.
4. **`public.periods`**:
   - `SELECT`: `public.is_active_user()`.
   - `INSERT`: `public.is_admin()`, exigindo `readings_locked = false` e `accounting_locked = false`.
   - `UPDATE`: bloqueado diretamente ou restrito por trigger para metadados não-travados (`label`, `due_date`, `notes` quando `readings_locked = false`); **transições de trava/destrava e fechamento** acontecem via RPCs transacionais (`close_period_readings`, `unlock_period_readings`, `close_period_accounting`, `unlock_period_accounting`) com checagem de papel (`admin` fecha; apenas `super_admin` destrava com justificativa) + constraint `CHECK (NOT (accounting_locked AND NOT readings_locked))`.
   - `DELETE`: negado (`false`).
5. **`public.costs` e `public.readings`**:
   - `SELECT`: `public.is_active_user()`.
   - `INSERT`: `public.is_admin() AND public.is_readings_unlocked(period_id)`.
   - `UPDATE`: `public.is_admin() AND public.is_readings_unlocked(period_id)` (e `period_id` imutável).
   - `DELETE`: `public.is_admin() AND public.is_readings_unlocked(period_id)`.
6. **`public.ledger_entries` e `public.ledger_payments`**:
   - `SELECT`: `public.is_active_user()`.
   - `INSERT`, `UPDATE`, `DELETE`: `public.is_admin() AND public.is_accounting_unlocked(period_id)` *(preferir RPCs `record_ledger_payment` e `reverse_ledger_entry` para garantir consistência atômica entre `ledger_payments`, `paid_cents`, `status` e `audit_logs`; trigger impede edição/exclusão direta quando `paid_cents > 0`)*.
7. **`public.app_settings`**:
   - `SELECT`: `public.is_active_user()`.
   - `INSERT`, `UPDATE`: **`public.is_super_admin()`** *(edição exclusiva de Super Admin)*.
   - `DELETE`: negado (`false`).
8. **`public.attachments` + `storage.objects` (bucket `attachments`)**:
   - `SELECT`: `public.is_active_user()`.
   - `INSERT`: `public.is_admin()` com validação de trava (`is_readings_unlocked(period_id)` para `reading`/`cost`, ou `is_accounting_unlocked(period_id)` para `payment`), `size_bytes <= 2097152` e `mime_type` permitido.
   - `UPDATE`: negado (`false`) — anexos são imutáveis.
   - `DELETE`: `public.is_admin()` e trava correspondente desbloqueada.
9. **`public.audit_logs`**:
   - `SELECT`: `public.is_admin()`.
   - `INSERT`: `public.is_admin()` (com `actor_uid = auth.uid()`), preferencialmente via triggers/RPCs.
   - `UPDATE`, `DELETE`: **sempre negado (`false`)** — trilha imutável (*append-only*).

---

## 5. Regras de Negócio e Motor de Cálculo (`src/domain/`)

Todas as funções de cálculo, formatação e exportação devem residir em `src/domain/` como código TypeScript puro, sem dependências externas de UI ou Supabase SDK.

### 5.1. Precisão Numérica (Zero Erro de Ponto Flutuante)
- **Valores monetários:** sempre armazenados e somados como **inteiros em centavos** (`amount_cents`, `total_cost_cents`, `paid_cents`). Ex.: `R$ 170,62` = `17062`.
- **Leituras e consumos:** embora a UI exiba e aceite valores em `m³` (com até 3 casas decimais, ex.: `5963.850`), todo cálculo aritmético converte primeiro para **litros inteiros** (`Math.round(m3 * 1000)`). Ex.: `11,550 m³` = `11550 L`.

### 5.2. Separação entre Usuários (`profiles`) e Sócios (`members`)
- Um **Sócio (`member`)** representa uma ligação/hidrômetro físico (ex.: `Colégio`, `CTG`, `Leonir Dalponte`). Ele existe independentemente de possuir login no aplicativo.
- Uma **Conta (`profile`)** pode ser vinculada a `0`, `1` ou `N` sócios via tabela associativa `public.profile_members`. Isso permite, por exemplo, que um morador acompanhe tanto sua casa quanto a unidade do `Salão` ou `CTG`.

### 5.3. Ciclo de Vida dos Períodos e Travamento em Dois Níveis
Cada período segue uma máquina de estados em **3 estágios**, com travas independentes aplicadas tanto na UI quanto no PostgreSQL (RLS + RPCs):

1. **Estágio 1 — Aberto (`readings_locked: false`, `accounting_locked: false`, `status: 'open'`):**
   - `admin` e `super_admin` podem lançar/editar `costs`, `readings`, anexos correspondentes e simular a prévia do rateio em tempo real.
   - Em períodos `baseline` (Jul/2026), ao fechar as leituras não são gerados lançamentos de rateio.
2. **Estágio 2 — Leituras Fechadas / Contabilidade Aberta (`readings_locked: true`, `accounting_locked: false`, `status: 'readings_closed'`):**
   - Ao chamar a RPC `close_period_readings(p_period_id)` (permitida a `admin` e `super_admin`), o PostgreSQL executa atomicamente em transação:
     1. Consolida `total_cost_cents`, `total_consumption_liters` e `rate_per_m3_cents`;
     2. Gera (com `ON CONFLICT (id) DO NOTHING` / upsert idempotente `rateio_{periodId}_{memberId}`) os lançamentos em `ledger_entries` apenas para sócios com `charge_cents > 0`;
     3. Define `readings_locked = true` e grava evento em `audit_logs`.
   - **Efeito da trava:** uma vez `readings_locked = true`, **ninguém** consegue criar, editar ou excluir `readings`, `costs` ou anexos (`reading`/`cost`) desse período no banco.
   - A contabilidade continua aberta para recebimentos, comprovantes, ajustes manuais e estornos.
3. **Estágio 3 — Contabilidade Fechada / Totalmente Travado (`readings_locked: true`, `accounting_locked: true`, `status: 'closed'`):**
   - Exige `readings_locked = true`. Ao encerrar o mês financeiro, `admin` ou `super_admin` chama a RPC `close_period_accounting(p_period_id)`, definindo `accounting_locked = true` e gravando em `audit_logs`.
   - **Efeito da trava:** uma vez `accounting_locked = true`, **ninguém** consegue criar, editar, quitar, estornar ou anexar/remover comprovantes (`payment`) em `ledger_entries` / `ledger_payments` daquele período.
4. **Destravamento Exclusivo do `super_admin`:**
   - **Apenas `super_admin`** pode destravar via RPCs `unlock_period_accounting(p_period_id, p_reason)` ou `unlock_period_readings(p_period_id, p_reason)` (esta última exige `accounting_locked = false`), mediante **justificativa obrigatória (`p_reason`)** gravada em `audit_logs`.
   - Se `readings_locked` for destravado após já existirem cobranças de rateio, o sistema exige que não haja pagamentos confirmados (`paid_cents > 0`) nos rateios daquele período antes de refazer o fechamento e recalcular o rateio.
5. **Estado inicial no seed histórico:**
   - **Jul–Out/2026:** importados já totalmente travados (`readings_locked = true`, `accounting_locked = true`).
   - **Nov/2026:** importado com leituras fechadas e contabilidade em aberto (`readings_locked = true`, `accounting_locked = false`) para permitir o recebimento das contas em aberto.

### 5.4. Cálculo de Consumo, Aviso de Leitura Menor, Vazamento e Troca de Hidrômetro
Para cada sócio em um período regular:
- **Leitura inicial de novo sócio (`is_initial_reading === true`):** `consumptionLiters = 0`.
- **Leitura normal (`meter_replaced === false`):**
  - Se `currentReadingLiters >= prevReadingLiters`: `consumptionLiters = currentReadingLiters - prevReadingLiters`.
  - Se `currentReadingLiters < prevReadingLiters` sem flag de troca: o formulário exibe um **aviso/confirmação explícita** comparando a leitura informada com a leitura anterior, alertando que o consumo calculado será **`0,000 m³`** e perguntando se deseja continuar, com 3 opções:
    1. **Corrigir leitura** (retorna ao campo para ajuste);
    2. **Marcar troca de hidrômetro** (habilita os campos de leitura final do relógio antigo e leitura inicial do relógio novo);
    3. **Continuar mesmo assim (`consumo = 0,000 m³`)** (permite salvar registrando `lower_than_previous_confirmed = true` e exibindo indicador discreto na auditoria da leitura). Para dados históricos importados nessa condição, aplica-se `Math.max(0, ...)` com a mesma sinalização visual.
- **Troca / Reset de hidrômetro (`meter_replaced === true`):**
  - Campos adicionais obrigatórios: `previousMeterFinalLiters` (última leitura anotada no relógio antigo antes de retirar) e `newMeterInitialLiters` (leitura inicial do relógio novo, geralmente `0`).
  - Fórmula exata:
    $$\text{consumptionLiters} = \max(0,\ \text{previousMeterFinalLiters} - \text{prevReadingLiters}) + \max(0,\ \text{currentReadingLiters} - \text{newMeterInitialLiters})$$
- **Alerta de consumo atípico / possível vazamento (não-bloqueante):**
  - Durante o lançamento da leitura, uma função pura em `src/domain/consumption.ts` compara o `consumptionLiters` calculado com a média dos últimos até 3 períodos regulares válidos com consumo `> 0` do mesmo sócio.
  - Se houver histórico válido e `consumptionLiters > 2 * avgLast3ValidPeriodsLiters` **e** `consumptionLiters > 5000` (`5,000 m³`), a interface exibe um **aviso amarelo não-bloqueante** (*"Consumo muito acima da média histórica — verifique erro de digitação ou possível vazamento"*), permitindo corrigir ou salvar normalmente.

### 5.5. Cálculo de Tarifa (`R$/m³`) e Rateio pelo Método dos Maiores Restos
1. **Consumo Total do Mês:**
   $$\text{totalConsumptionLiters} = \sum_{i} \text{consumptionLiters}_i$$
2. **Tarifa Unitária (`R$/m³`):**
   - Exibida em reais/m³ e centavos/m³: $\text{ratePerM3} = \frac{\text{totalCostCents} / 100}{\text{totalConsumptionLiters} / 1000}$.
   - Se `totalConsumptionLiters === 0`, tarifa e rateios individuais são `0`.
3. **Distribuição Exata em Centavos (Largest Remainder Method / Método de Hamilton):**
   - Para cada sócio com `consumptionLiters > 0`:
     - Cota exata em centavos: $\text{exact}_i = \frac{\text{totalCostCents} \times \text{consumptionLiters}_i}{\text{totalConsumptionLiters}}$
     - Parte inteira: $\text{floor}_i = \lfloor \text{exact}_i \rfloor$
     - Resto fracionário: $\text{rem}_i = \text{exact}_i - \text{floor}_i$
   - Diferença a distribuir: $\Delta = \text{totalCostCents} - \sum_i \text{floor}_i$ (sempre inteiro entre `0` e `N - 1`).
   - Ordenam-se os sócios por $\text{rem}_i$ decrescente (desempate por maior consumo, depois ordem alfabética do ID) e soma-se `+1` centavo aos $\Delta$ primeiros.
   - **Garantia matemática:** $\sum_i \text{chargeCents}_i \equiv \text{totalCostCents}$ sempre fecha ao centavo, sem sobras nem perdas de arredondamento.

### 5.6. Vencimento, Contabilidade e Lançamentos Manuais
- **Data de vencimento padrão:** `reference_date + default_due_days` (padrão `35 dias` conforme planilha, configurável em `app_settings` e editável por período). Ex.: `01/11/2026 + 35 dias = 06/12/2026`.
- **Tipos de lançamento (`ledger_entries`):**
  - `rateio`: gerado automaticamente no fechamento das leituras (`direction: 'debit'`).
  - `manual_debit`: cobrança extra manual (ex.: taxa de religação, conserto individual, multa).
  - `manual_credit`: crédito avulso em favor do sócio (ex.: adiantamento, reembolso).
  - `adjustment`: acerto positivo ou negativo de saldo com justificativa.
  - `reversal`: estorno ligado a um lançamento anterior (`related_entry_id`), mantendo trilha contábil sem apagar histórico.
- **Justificativa obrigatória:** todo lançamento manual (`manual_debit`, `manual_credit`, `adjustment`, `reversal`) exige campo `reason` (mínimo 5 caracteres).
- **Isenção para consumo zero:** sócios com `consumptionLiters === 0` (ex.: `Vanderlei Tatim`) continuam isentos de cobrança (`R$ 0,00`, sem taxa fixa mínima) e não geram lançamento de rateio.
- **Imutabilidade após pagamento:** lançamentos com pagamento já registrado (`paid_cents > 0`) **não** podem ser editados ou excluídos diretamente. Qualquer correção exige **estorno (`reversal`) + novo lançamento/ajuste** com justificativa obrigatória.
- **Pagamentos Totais e Parciais (`ledger_payments`):**
  - Cada lançamento mantém `amount_cents`, `paid_cents`, saldo restante (`amount_cents - paid_cents`) e linhas filhas na tabela `public.ledger_payments` (valor, data do pagamento, método opcional, `receipt_attachment_id` opcional e quem deu baixa).
  - Um pagamento pode ser **total** (1 clique "Quitar") ou **parcial** (informando valor recebido e data).
  - **Status calculado:**
    - `cancelled`: se estornado/cancelado.
    - `paid`: se `paid_cents >= amount_cents` (ou para `credit` aplicado).
    - `partial`: se `0 < paid_cents < amount_cents`.
    - `overdue`: se `paid_cents < amount_cents` e `hoje > due_date`.
    - `pending`: caso contrário.

### 5.7. Compartilhamento via WhatsApp
Duas ações nativas (botão **Copiar texto** + botão **Abrir WhatsApp** via `https://wa.me/{phone}?text=...`):
1. **Cobrança Individual:**
   - Inclui nome do sócio, mês/ano de referência, leitura anterior/atual, consumo em `m³`, tarifa `R$/m³`, valor devido (e saldo restante se parcial), data de vencimento e chave PIX cadastrada em `app_settings`.
2. **Resumo Mensal da Comunidade:**
   - Inclui mês/ano, custo total discriminado por categoria, consumo total (`m³`), tarifa `R$/m³` e lista resumida dos sócios com consumo, valor e status (`Pago` / `Em aberto`).

### 5.8. Anexos Fotográficos e Documentos para Auditoria
- **Leituras (`readings`):** até **1 foto** em leitura normal (`role: 'meter_current'`); até **2 fotos** em troca de hidrômetro (`role: 'meter_old'` + `role: 'meter_new'`).
- **Custos (`costs`):** **múltiplos anexos** por despesa (`role: 'cost_receipt'`, limite prático de até **5 anexos** por despesa — fotos ou PDFs de conta de energia, nota fiscal, recibo).
- **Pagamentos (`ledger_payments`):** **comprovante opcional** (`role: 'payment_receipt'`, até **1 anexo** foto ou PDF por pagamento registrado — ex.: comprovante PIX).
- **UX Mobile de Captura e Auditoria:**
  - Input otimizado para celular com câmera direta (`accept="image/*"` + `capture="environment"` para leituras; aceitando também `.pdf` para custos/comprovantes);
  - Compressão automática client-side de imagens com exibição do tamanho final antes de enviar;
  - Ícone/badge indicando quantidade de anexos (`📷 1`, `📎 2`); ao clicar, abre modal **Lightbox** com zoom/pinça para imagens (ou visualizador/download seguro para PDF) via Signed URL para qualquer usuário ativo (`user`, `admin`, `super_admin`).

### 5.9. Exportação CSV Compatível com Excel/LibreOffice (PT-BR)
- Função pura em `src/domain/csv.ts` gerando arquivos `.csv` com codificação **UTF-8 com BOM (`\uFEFF`)**, separador **ponto e vírgula (`;`)** e valores formatados em **pt-BR** (`R$ 12,34`, `m³` com vírgula, datas `DD/MM/AAAA`), abrindo diretamente sem quebra de acentuação ou colunas no Excel e LibreOffice Calc.
- Relatórios exportáveis:
  1. **Contabilidade (por período ou filtros aplicados):** Referência, Sócio, Tipo, Descrição/Motivo, Valor (`R$`), Pago (`R$`), Saldo (`R$`), Vencimento, Status e Data do Último Pagamento.
  2. **Leituras, Consumo e Rateio (por período):** Sócio, Tipo, Leitura Anterior (`m³`), Leitura Atual (`m³`), Troca de Hidrômetro, Consumo (`m³`), Tarifa (`R$/m³`) e Valor Rateado (`R$`).

---

## 6. Modelo de Dados Relacional (PostgreSQL / Supabase)

### 6.1. Tabelas Principais

#### `public.profiles`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `uuid` | PK, `REFERENCES auth.users(id) ON DELETE CASCADE` |
| `email` | `text` | `NOT NULL` |
| `display_name` | `text` | `NOT NULL` |
| `avatar_url` | `text` | Nullable |
| `role` | `text` | `NOT NULL DEFAULT 'user' CHECK (role IN ('super_admin', 'admin', 'user'))` |
| `active` | `boolean` | `NOT NULL DEFAULT false` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.members`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `text` | PK slug determinístico (ex.: `colegio`, `fabio-dalponte`) |
| `name` | `text` | `NOT NULL` |
| `type` | `text` | `NOT NULL CHECK (type IN ('residential', 'community'))` |
| `phone` | `text` | WhatsApp opcional (somente dígitos) |
| `active` | `boolean` | `NOT NULL DEFAULT true` |
| `sort_order` | `integer` | `NOT NULL DEFAULT 0` |
| `notes` | `text` | Observações |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.profile_members` (N:N Usuário ↔ Sócios)
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `profile_id` | `uuid` | PK composta, `REFERENCES public.profiles(id) ON DELETE CASCADE` |
| `member_id` | `text` | PK composta, `REFERENCES public.members(id) ON DELETE CASCADE` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.periods` (ID no formato `YYYY-MM`, ex.: `2026-11`)
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `text` | PK (`YYYY-MM`) |
| `label` | `text` | `NOT NULL` (ex.: `Novembro/2026`) |
| `reference_date` | `date` | `NOT NULL` (`YYYY-MM-01`) |
| `due_date` | `date` | `NOT NULL` (padrão `+35 dias`) |
| `kind` | `text` | `NOT NULL CHECK (kind IN ('baseline', 'regular'))` |
| `status` | `text` | `NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'readings_closed', 'closed'))` |
| `readings_locked` | `boolean` | `NOT NULL DEFAULT false` |
| `readings_closed_at` / `readings_closed_by` | `timestamptz` / `uuid` | Carimbo do fechamento de leituras |
| `accounting_locked` | `boolean` | `NOT NULL DEFAULT false` |
| `accounting_closed_at` / `accounting_closed_by` | `timestamptz` / `uuid` | Carimbo do fechamento contábil |
| `total_cost_cents` | `integer` | `NOT NULL DEFAULT 0 CHECK (total_cost_cents >= 0)` |
| `total_consumption_liters` | `integer` | `NOT NULL DEFAULT 0 CHECK (total_consumption_liters >= 0)` |
| `rate_per_m3_cents` | `integer` | `NOT NULL DEFAULT 0 CHECK (rate_per_m3_cents >= 0)` |
| `notes` | `text` | Observações |
| *Constraint* | `chk_locks_order` | `CHECK (NOT (accounting_locked AND NOT readings_locked))` |

#### `public.costs`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `text` | PK (`2026-11_electricity` ou UUID string) |
| `period_id` | `text` | `NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT` |
| `category` | `text` | `NOT NULL CHECK (category IN ('electricity', 'maintenance', 'operational', 'other'))` |
| `description` | `text` | `NOT NULL` |
| `amount_cents` | `integer` | `NOT NULL CHECK (amount_cents > 0)` |
| `created_by` | `uuid` | `NOT NULL REFERENCES public.profiles(id)` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.readings`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `text` | PK (`{period_id}_{member_id}`) |
| `period_id` | `text` | `NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT` |
| `member_id` | `text` | `NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT` |
| `previous_reading_liters` | `integer` | `NOT NULL DEFAULT 0 CHECK (previous_reading_liters >= 0)` |
| `current_reading_liters` | `integer` | `NOT NULL CHECK (current_reading_liters >= 0)` |
| `is_initial_reading` | `boolean` | `NOT NULL DEFAULT false` |
| `meter_replaced` | `boolean` | `NOT NULL DEFAULT false` |
| `lower_than_previous_confirmed` | `boolean` | `NOT NULL DEFAULT false` |
| `previous_meter_final_liters` | `integer` | Nullable (`>= 0`) |
| `new_meter_initial_liters` | `integer` | Nullable (`>= 0`) |
| `consumption_liters` | `integer` | `NOT NULL DEFAULT 0 CHECK (consumption_liters >= 0)` |
| `notes` | `text` | Observação de campo |
| `updated_by` | `uuid` | `NOT NULL REFERENCES public.profiles(id)` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |
| *Constraint* | `uq_readings_period_member` | `UNIQUE (period_id, member_id)` |

#### `public.ledger_entries`
*(Para rateios gerados automaticamente, usar ID determinístico `rateio_{period_id}_{member_id}` garantindo idempotência).*
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `text` | PK (`rateio_{period_id}_{member_id}` ou UUID string) |
| `period_id` | `text` | `NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT` *(governa a trava `accounting_locked`)* |
| `member_id` | `text` | `NOT NULL REFERENCES public.members(id) ON DELETE RESTRICT` |
| `type` | `text` | `NOT NULL CHECK (type IN ('rateio', 'manual_debit', 'manual_credit', 'adjustment', 'reversal'))` |
| `direction` | `text` | `NOT NULL CHECK (direction IN ('debit', 'credit'))` |
| `amount_cents` | `integer` | `NOT NULL CHECK (amount_cents > 0)` |
| `paid_cents` | `integer` | `NOT NULL DEFAULT 0 CHECK (paid_cents >= 0 AND paid_cents <= amount_cents)` |
| `due_date` | `date` | `NOT NULL` |
| `status` | `text` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'paid', 'cancelled'))` |
| `reason` | `text` | Obrigatória em lançamentos manuais e estornos |
| `related_entry_id` | `text` | `REFERENCES public.ledger_entries(id)` (para `reversal`) |
| `created_by` | `uuid` | `NOT NULL REFERENCES public.profiles(id)` |
| `created_at` / `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.ledger_payments`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `uuid` | PK `DEFAULT gen_random_uuid()` |
| `entry_id` | `text` | `NOT NULL REFERENCES public.ledger_entries(id) ON DELETE RESTRICT` |
| `period_id` | `text` | `NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT` |
| `amount_cents` | `integer` | `NOT NULL CHECK (amount_cents > 0)` |
| `paid_at` | `date` | `NOT NULL` |
| `method` | `text` | `pix`, `cash`, `transfer`, `other` |
| `note` | `text` | Observação opcional |
| `recorded_by` | `uuid` | `NOT NULL REFERENCES public.profiles(id)` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.attachments`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `uuid` | PK `DEFAULT gen_random_uuid()` |
| `period_id` | `text` | `NOT NULL REFERENCES public.periods(id) ON DELETE RESTRICT` |
| `entity_type` | `text` | `NOT NULL CHECK (entity_type IN ('reading', 'cost', 'payment'))` |
| `entity_id` | `text` | `NOT NULL` (ID da reading, cost ou ledger_payment) |
| `role` | `text` | `NOT NULL CHECK (role IN ('meter_current', 'meter_old', 'meter_new', 'cost_receipt', 'payment_receipt'))` |
| `storage_path` | `text` | `NOT NULL UNIQUE` (caminho no bucket privado `attachments`) |
| `mime_type` | `text` | `NOT NULL CHECK (mime_type IN ('image/webp', 'image/jpeg', 'image/png', 'application/pdf'))` |
| `size_bytes` | `integer` | `NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152)` |
| `width` / `height` | `integer` | Nullable (preenchido para imagens) |
| `caption` | `text` | Legenda opcional |
| `uploaded_by` | `uuid` | `NOT NULL REFERENCES public.profiles(id)` |
| `uploaded_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.audit_logs`
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `uuid` | PK `DEFAULT gen_random_uuid()` |
| `actor_uid` | `uuid` | `NOT NULL REFERENCES public.profiles(id)` |
| `actor_name` | `text` | `NOT NULL` |
| `action` | `text` | Ex.: `PERIOD_READINGS_CLOSED`, `PERIOD_UNLOCKED`, `USER_ROLE_CHANGED`, `PAYMENT_RECORDED` |
| `target_table` | `text` | `NOT NULL` |
| `target_id` | `text` | `NOT NULL` |
| `summary` | `text` | `NOT NULL` (descrição legível em pt-BR) |
| `metadata` | `jsonb` | `NOT NULL DEFAULT '{}'::jsonb` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

#### `public.app_settings` (linha única `id = 'app'`)
| Coluna | Tipo PostgreSQL | Restrições / Descrição |
| :--- | :--- | :--- |
| `id` | `text` | PK (`'app' CHECK (id = 'app')`) |
| `association_name` | `text` | `NOT NULL DEFAULT 'Água Viva Campo Novo'` |
| `default_due_days` | `integer` | `NOT NULL DEFAULT 35 CHECK (default_due_days > 0)` |
| `pix_key` | `text` | Chave PIX para mensagens de cobrança |
| `pix_receiver_name` | `text` | Nome do recebedor PIX |
| `updated_by` | `uuid` | `REFERENCES public.profiles(id)` |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` |

### 6.2. Índices e RPCs SQL Principais
- **Índices:** `costs(period_id, category)`, `readings(period_id, member_id)`, `readings(member_id, period_id DESC)`, `ledger_entries(period_id, member_id)`, `ledger_entries(member_id, created_at DESC)`, `ledger_entries(status, due_date)`, `ledger_payments(entry_id)`, `attachments(entity_type, entity_id, uploaded_at DESC)`, `audit_logs(created_at DESC)`.
- **RPCs transacionais (`SECURITY DEFINER` com checagem de papel):**
  - `close_period_readings(p_period_id, p_total_cost_cents, p_total_consumption_liters, p_rate_per_m3_cents, p_charges jsonb)`
  - `unlock_period_readings(p_period_id, p_reason)` *(exclusivo `super_admin`)*
  - `close_period_accounting(p_period_id)`
  - `unlock_period_accounting(p_period_id, p_reason)` *(exclusivo `super_admin`)*
  - `record_ledger_payment(p_entry_id, p_amount_cents, p_paid_at, p_method, p_note)`
  - `reverse_ledger_entry(p_entry_id, p_reason)`

---

## 7. Interface do Usuário (Mobile-First + Web) e Dashboard

### 7.1. Diretrizes Mobile-First & PWA
- **Projeto projetado de `360px` para cima:** layout primário em coluna única para celulares, evoluindo suavemente para grid/tabelas em `md:` (`768px+`) e `lg:` (`1024px+`).
- **Navegação adaptativa:**
  - **Mobile:** barra fixa inferior (*Bottom Navigation*) com até 4–5 itens principais (`Dashboard`, `Períodos`, `Contabilidade`, `Sócios`, `Admin` quando aplicável) + cabeçalho enxuto.
  - **Desktop:** menu lateral fixo (*Sidebar*) com o mesmo mapa de navegação e tabelas densas ordenáveis.
- **Usabilidade em campo (leitura de hidrômetros):**
  - Alvos clicáveis com altura mínima `44px`;
  - Teclado numérico decimal (`inputMode="decimal"`) nos campos de leitura e valores;
  - Exibição imediata da leitura anterior e cálculo instantâneo do consumo enquanto o administrador digita a nova leitura;
  - Cartões resumidos no mobile (substituindo tabelas com scroll horizontal) e tabelas completas no desktop.

### 7.2. Especificação do Dashboard (`/`)
O Dashboard é a página inicial para todos os usuários ativos (`user`, `admin`, `super_admin`):

1. **Seletor de Período no Topo:** permite alternar rapidamente entre o mês mais recente (padrão `Novembro/2026` no seed) ou visão acumulada/histórica.
2. **Card Destaque "Minhas Unidades" (quando houver sócios em `profile_members`):** mostra consumo do mês, valor do rateio e status de pagamento de cada sócio vinculado ao usuário logado.
3. **Cartões de KPI (4 métricas principais em grid 2×2 no mobile, 4×1 no desktop):**
   - **Custo Total do Mês** (`R$`) + variação vs. mês anterior;
   - **Consumo Total** (`m³`) + variação vs. mês anterior;
   - **Tarifa Média** (`R$/m³` e `¢/m³`);
   - **Arrecadação / Pendências** (`R$ Pago` vs. `R$ Em aberto / Vencido` + percentual quitado).
4. **Gráficos Interativos (Recharts):**
   - **Evolução de Custos e Tarifa (`R$/m³`):** gráfico combinado (Barras de Custo Total × Linha de `R$/m³` ao longo dos meses);
   - **Evolução do Consumo Total (`m³`):** gráfico de linha/área mensal;
   - **Composição de Custos por Categoria:** gráfico de rosca/barras empilhadas (`Eletricidade`, `Manutenção`, `Operacional`, `Outros`);
   - **Consumo e Rateio por Sócio (Período Selecionado):** barras horizontais ordenadas do maior ao menor consumo;
   - **Status Financeiro (Arrecadado vs. Em Aberto/Vencido):** resumo visual da adimplência por período e lista rápida de cobranças pendentes/vencidas.

### 7.3. Mapa de Rotas e Telas

| Rota | Acesso | Descrição da Tela |
| :--- | :--- | :--- |
| `/login` | Público | Login com Google, login com E-mail/Senha, cadastro e recuperação de senha |
| `/aguardando-aprovacao` | Autenticado inativo | Mensagem clara de cadastro pendente ou conta desativada + botão Sair |
| `/` | Todos ativos | Dashboard analítico completo + resumo das unidades vinculadas |
| `/periodos` | Todos ativos | Lista de períodos (`Jul/2026`, `Ago/2026`...) com totais e status das travas; Admin cria novo período |
| `/periodos/:periodId` | Todos ativos | Detalhe do período em 3 abas: **Custos** (com captura/anexo de notas/PDFs), **Leituras & Consumo** (com foto do hidrômetro e visualizador lightbox para auditoria) e **Prévia/Rateio** (fechamento por Admin+; destravamento exclusivo `super_admin`) |
| `/contabilidade` | Todos ativos | Extrato geral de cobranças e lançamentos manuais, filtros por período/sócio/status, baixa de pagamento com comprovante opcional e lightbox, ajustes manuais, estornos, fechamento/destravamento contábil, exportação CSV e compartilhamento WhatsApp |
| `/socios` | Todos ativos | Lista dos sócios/unidades com resumo de último consumo e pendências; Admin cadastra/edita |
| `/socios/:memberId` | Todos ativos | Histórico completo do sócio (gráfico de consumo, histórico de leituras com fotos auditáveis e extrato financeiro individual) |
| `/admin/usuarios` | `admin` e `super_admin` | Ativar/desativar contas, vincular sócios (`profile_members`) e, exclusivo `super_admin`, alterar papéis e gerir `admin` |
| `/admin/configuracoes` | `admin` (leitura/export) e `super_admin` (edição) | Chave PIX, nome da associação, prazo padrão de vencimento (`35` dias — edição exclusiva `super_admin`) e exportação CSV |
| `/admin/auditoria` | `admin` e `super_admin` | Trilha cronológica somente-leitura de todas as ações críticas |

---

## 8. Roadmap de Implementação por Fases e Critérios de Aceite

> **Política de entrega:** cada fase abaixo representa uma entrega incremental isolada. Ao concluir e validar todos os critérios de aceite de uma fase, deve ser criado um **commit Git dedicado** antes de iniciar a fase seguinte.

### Fase 1 — Fundação, Supabase Client & Motor de Domínio
- **Entregáveis:** Scaffold React + Vite + TypeScript + Tailwind + shadcn/ui + PWA; configuração `@supabase/supabase-js` + `.env.example` (modo online padrão); `src/domain/` completo (cálculo de consumo, troca de hidrômetro, aviso de leitura menor, alerta de consumo atípico, Método dos Maiores Restos, status contábil, formatação WhatsApp e gerador CSV PT-BR) com **100% de cobertura de testes unitários** no Vitest.
- **Critério de Aceite:** `npm run typecheck`, `npm run lint`, `npm test` e `npm run build` passam sem erros; soma do rateio sempre igual ao `totalCostCents` em casos extremos de arredondamento.

### Fase 2 — Banco PostgreSQL, RLS, Auth e RBAC
- **Entregáveis:** Migrações SQL em `supabase/migrations/` (tabelas, constraints, trigger `on_auth_user_created`, funções helpers, políticas RLS de todas as tabelas e do bucket privado `attachments`, além das RPCs transacionais de fechamento/destravamento/pagamento/estorno); suíte de testes de segurança/RLS (`npm run test:rls`); Login Google + E-mail/Senha; onboarding `active: false`; guarda de rotas e `/admin/usuarios`.
- **Critério de Aceite:** Testes de RLS/SQL garantem que auto-cadastro nasce `user`/`active = false`, `user` nunca escreve, `admin` não altera `admin`/`super_admin` nem `app_settings` nem destrava períodos, `super_admin` não pode auto-desativar ou auto-rebaixar, travas bloqueiam edições no banco e bucket `attachments` rejeita acesso não autenticado/inativo.

### Fase 3 — Seed Histórico, Sócios, Períodos e Anexos no Storage
- **Entregáveis:** Script idempotente `scripts/seed.ts` (e/ou `supabase/seed.sql`) importando Jul–Nov/2026 da planilha `Água Viva Campo Novo.ods` (Jul–Out totalmente travados; Nov com leituras fechadas e contabilidade aberta); `AttachmentStorageAdapter` com compressor client-side (WebP/JPEG `<= 1280px`), upload no bucket privado `attachments`, geração de Signed URLs e modal Lightbox; telas `/socios`, `/socios/:memberId`, `/periodos` e `/periodos/:periodId` (Custos com múltiplos anexos/PDF, Leituras com foto, aviso de leitura menor, alerta de consumo atípico, troca de medidor, fechamento via RPC e destravamento exclusivo `super_admin`).
- **Critério de Aceite:** Dados importados conferem centavo a centavo com a planilha; fechamento de leituras gera `ledger_entries` de forma idempotente via RPC e grava `audit_logs`; upload/visualização por Signed URL funciona sem expor bucket público.

### Fase 4 — Contabilidade, Lançamentos Manuais, Comprovantes, CSV e WhatsApp
- **Entregáveis:** Tela `/contabilidade` com baixa total/parcial (`record_ledger_payment`) + comprovante opcional (foto/PDF) e lightbox, modal de lançamento/ajuste manual com justificativa obrigatória, estorno (`reverse_ledger_entry`), fechamento contábil e destravamento exclusivo `super_admin`, botões de cópia/envio via WhatsApp, exportação CSV PT-BR (`;` + UTF-8 BOM) e `/admin/configuracoes` + `/admin/auditoria`.
- **Critério de Aceite:** Fluxos completos de pagamento parcial, comprovante PIX, crédito/débito manual, estorno, travamento contábil, exportação CSV e mensagem WhatsApp funcionando no mobile (`375px`) e desktop (`1280px`).

### Fase 5 — Dashboard Analítico, Polimento PWA e Deploy
- **Entregáveis:** Dashboard completo (`/`) com KPIs, 5 visualizações Recharts e card "Minhas Unidades"; validação PWA instalável (manifest + ícones); deploy gratuito na Vercel ou Cloudflare Pages apontando para o Supabase Free Tier.
- **Critério de Aceite:** `npm run build` limpo, Lighthouse PWA/Mobile validado e fluxo ponta a ponta testado em produção sem custos.
