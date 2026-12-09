# SPEC.md — Água Viva Campo Novo

> **Versão:** 1.3  
> **Data:** 09/12/2026  
> **Origem dos dados:** `Água Viva Campo Novo.ods`  
> **Escopo:** Aplicativo web mobile-first (PWA) com suporte web/desktop para gestão comunitária de consumo, rateio de custos e contabilidade de água, operando com **custo zero de hospedagem** sobre o **Firebase Spark Plan**.

---

## 1. Visão Geral e Objetivo

A associação comunitária **Água Viva Campo Novo** gerencia o fornecimento coletivo de água para 16 unidades consumidoras (residências e espaços comunitários). Atualmente, todo o controle mensal de custos, leituras de hidrômetros, cálculo do valor por metro cúbico (`R$/m³`), rateio proporcional e acompanhamento de pagamentos é feito em uma planilha LibreOffice (`Água Viva Campo Novo.ods`).

O objetivo deste projeto é substituir a planilha por um aplicativo web **mobile-first (PWA)** responsivo, também confortável em desktop, com:
- **Custo zero de backend e hospedagem**, utilizando integralmente a camada gratuita do ecossistema Google (**Firebase Spark Plan**);
- **Autenticação** via conta Google e E-mail/Senha;
- **Controle de acesso rigoroso (RBAC)** com três perfis (`Super Admin`, `Admin` e `User`) aplicados diretamente nas **Firestore Security Rules**;
- **Dashboard analítico** para transparência comunitária e acompanhamento financeiro;
- **Motor de cálculo exato** com correção das limitações da planilha original (suporte a troca de hidrômetro, precisão em centavos/litros, lançamentos manuais com justificativa e compartilhamento rápido via WhatsApp).

---

## 2. Análise da Planilha de Origem (`Água Viva Campo Novo.ods`)

### 2.1. Mapeamento das 8 Abas para o Sistema

| Aba da Planilha | Função Original | Destino no Sistema |
| :--- | :--- | :--- |
| `Períodos` | Lista mensal sequencial (`DATE(2026;7;1)` ...) | Coleção `periods/{YYYY-MM}` |
| `Sócios` | Cadastro dos 16 nomes de unidades consumidoras | Coleção `members/{memberId}` |
| `Custos` | Despesas mensais por categoria + descritivo | Coleção `costs/{costId}` |
| `Leituras_M3` | Matriz de leituras acumuladas por período × sócio | Coleção `readings/{periodId}_{memberId}` |
| `Custos_M3` | Custo total, soma das leituras, diferença mensal, `R$/m³` e `¢/m³` | Campos calculados no fechamento em `periods/{periodId}` |
| `Consumo_M3` | Consumo mensal por sócio (`leitura atual - leitura anterior`) | `consumptionLiters` armazenado em `readings` e calculado por `src/domain/` |
| `Rateio` | Valor devido por sócio (`consumo × R$/m³`) | Lançamentos do tipo `rateio` em `ledger_entries` |
| `Contabilidade` | Lista achatada de débitos > 0, vencimento (`+35d`) e data de pagamento | Coleção `ledger_entries` (com histórico de pagamentos e ajustes manuais) |

### 2.2. Inventário de Dados Históricos (Seed Inicial)

#### Sócios / Unidades Consumidoras (16 unidades)
- **Unidades Comunitárias / Públicas (4):** `Colégio`, `CTG`, `Posto de Saúde`, `Salão`.
- **Unidades Residenciais (12):** `Dirceu`, `Fabio Dalponte`, `Iracema`, `João Cunha`, `Leonir Dalponte`, `Lurdes`, `Matheus Basso`, `Nair`, `Vanderlei Tatim`, `Vina`, `Walmor`, `Zeneiva`.
- **Observação histórica:** `Vanderlei Tatim` manteve leitura constante em `183,120 m³` de Jul/2026 a Nov/2026 (`consumo = 0 m³` em todos os meses).

#### Períodos e Contabilidade (Jul/2026 – Nov/2026)

| Período | Tipo / Status | Custo Total (Eletricidade) | Consumo Considerado | Tarifa (`R$/m³`) | Lançamentos em Contabilidade | Situação |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Jul/2026** (`2026-07`) | `baseline` / `closed` | R$ 170,62 | `0,000 m³` (leituras iniciais) | R$ 0,00 | 0 cobranças (mês marco zero) | Fechado (sem rateio) |
| **Ago/2026** (`2026-08`) | `regular` / `closed` | R$ 125,11 | `85,384 m³` | R$ 1,4653 | 13 débitos | Todos pagos em 05/09/2026 |
| **Set/2026** (`2026-09`) | `regular` / `closed` | R$ 147,54 | Planilha: `88,955 m³` / Soma real: `88,990 m³` | Planilha: R$ 1,6586 | 14 débitos | Todos pagos em 06/10/2026 |
| **Out/2026** (`2026-10`) | `regular` / `closed` | R$ 154,98 | `107,000 m³` | R$ 1,4484 | 14 débitos | Todos pagos em 05/11/2026 |
| **Nov/2026** (`2026-11`) | `regular` / `closed` | R$ 223,36 | `123,000 m³` | R$ 1,8159 | 14 débitos (venc. 06/12/2026) | Em aberto (sem data de pagamento) |

Total histórico a importar na carga inicial: **16 sócios**, **5 períodos**, **5 registros de custos**, **80 leituras** e **55 lançamentos contábeis**.

> **Nota sobre Set/2026 na importação histórica:** Na planilha, a leitura de `Dirceu` caiu de `1611,035` (Ago) para `1611,000` (Set). Como `Custos_M3` calculava a diferença pela soma total das leituras (`37826,120 - 37737,165 = 88,955 m³`) enquanto `Consumo_M3` truncava o negativo de Dirceu para `0` (soma real `88,990 m³`), a tarifa da planilha ficou ligeiramente maior. Para preservar a **fidelidade histórica contábil** do que já foi pago em Set/2026, o seed deve importar os valores históricos exatos já consolidados para Jul–Nov/2026 (marcando eventual nota explicativa no registro de Set/2026), e aplicar integralmente a nova regra corrigida a partir dos próximos períodos.

### 2.3. Problemas da Planilha Corrigidos pelo App
1. **Divergência entre soma das leituras e soma dos consumos:** `Custos_M3` subtraía somas totais de hidrômetros em vez de somar os consumos individuais válidos (`MAX(0, ...)`). O app sempre calcula o consumo total como a soma dos consumos individuais positivos, garantindo que `Σ Rateio = Custo Total`.
2. **Erro de ponto flutuante IEEE-754:** leituras e subtrações geravam ruídos como `11.549999999999272`. O app converte tudo para inteiros (**litros** e **centavos**).
3. **Troca ou reset de hidrômetro:** a planilha zerava o consumo se um hidrômetro fosse substituído. O app suporta troca formal com leitura final do antigo + leitura inicial do novo.
4. **Entrada de novo sócio:** na planilha, um sócio novo com leitura inicial alta distorceria a `Leitura Total M3` do mês. No app, o primeiro registro de um sócio novo pode ser marcado como leitura inicial (`isInitialReading = true`, consumo `0`).
5. **Tipografia e usabilidade mobile:** corrige `"Eltrecidade"` → `"Eletricidade"` e substitui células horizontais extensas por cartões responsivos otimizados para celular.

---

## 3. Arquitetura e Stack Tecnológica (Custo Zero — Firebase Spark)

### 3.1. Por que Firebase Spark em vez de Google AI Pro ou Supabase?
- **Google AI Pro** é uma assinatura voltada a recursos de IA e armazenamento pessoal (Gemini / Google One), não oferecendo banco de dados transacional nem hospedagem de aplicação web.
- **Firebase Spark Plan (Gratuito)** pertence ao ecossistema Google, oferece **Authentication**, **Cloud Firestore** e **Firebase Hosting** em plano gratuito contínuo **sem pausa automática por inatividade** (diferente do free tier do Supabase, que pausa projetos após 7 dias sem uso).

### 3.2. Diagrama de Arquitetura

```mermaid
flowchart TB
    subgraph Client["Cliente Web / PWA (Mobile-First & Desktop)"]
        UI["React 19 + TypeScript + Tailwind + shadcn/ui"]
        Domain["Motor de Cálculo Puro (src/domain/)"]
        Cache["TanStack Query + PWA Instalável"]
    end

    subgraph Firebase["Firebase Spark Plan (Custo Zero)"]
        Hosting["Firebase Hosting (CDN + HTTPS)"]
        Auth["Firebase Authentication\n(Google OAuth + E-mail/Senha)"]
        DB[("Cloud Firestore\n(Banco NoSQL em Tempo Real)")]
        Rules["Firestore Security Rules\n(Camada Autoritativa de RBAC)"]
    end

    UI --> Domain
    UI --> Cache
    Hosting --> Client
    UI -->|Login / Token JWT| Auth
    UI -->|Leituras & Batches/Transactions| Rules
    Rules -->|Valida Papel e Regras| DB
```

### 3.3. Stack Tecnológica Definida

| Camada | Tecnologia | Finalidade |
| :--- | :--- | :--- |
| **Core Frontend** | React 19 + Vite + TypeScript (`strict: true`) | SPA rápida e tipada |
| **PWA** | `vite-plugin-pwa` (Workbox) | Instalação na tela inicial do celular e ícones (modo online padrão, sem persistência offline do Firestore) |
| **Estilização / UI** | Tailwind CSS + shadcn/ui (Radix UI) + Lucide React | Interface limpa, acessível e responsiva |
| **Gráficos** | Recharts | Visualizações interativas no Dashboard |
| **Formulários / Validação** | React Hook Form + Zod | Validação estrita antes de enviar ao Firestore |
| **Estado Remoto / Rotas** | TanStack Query + React Router | Cache reativo, estados de loading/erro e rotas protegidas |
| **Autenticação** | Firebase Auth | Google Sign-In + E-mail/Senha + recuperação de senha |
| **Banco & Autorização** | Cloud Firestore + `firestore.rules` | Persistência + RBAC autoritativo no servidor |
| **Hospedagem** | Firebase Hosting | Deploy estático com SSL gratuito |
| **Testes** | Vitest + Testing Library + `@firebase/rules-unit-testing` | Testes unitários do domínio, UI e Security Rules no emulador |

### 3.4. Limites do Firebase Spark e Estratégia Sem Cloud Functions
- **Limites gratuitos diários/mensais:** 50.000 leituras/dia, 20.000 escritas/dia, 20.000 exclusões/dia, 1 GiB de armazenamento Firestore e 10 GB/mês de transferência no Hosting. Para ~16–50 sócios, o uso estimado ficará abaixo de **2% da cota gratuita**.
- **Sem Cloud Functions:** Cloud Functions exige o plano pago **Blaze**. Portanto:
  1. **Autorização real** fica 100% nas `firestore.rules` (nunca apenas na UI).
  2. **Cálculos** rodam de forma determinística e testável em `src/domain/`.
  3. **Consistência multi-documento** (ex.: fechar período e gerar `ledger_entries` + `audit_logs`) usa **Firestore `writeBatch` / `runTransaction`**.
  4. **Bootstrap e Seed inicial** rodam localmente via script Node.js (`scripts/seed.ts`) usando Firebase Admin SDK ou manualmente no setup inicial (sem precisar de endpoint cloud).
  5. **Modo Online Padrão:** o Cloud Firestore opera **sem** persistência offline (`persistentLocalCache` desativado), garantindo leitura sempre sincronizada com as regras e travas vigentes no servidor.

### 3.5. Estratégia de Anexos Fotográficos (Auditoria Visual) em Custo Zero
- **Por que NÃO usar Google Drive:** Sem um backend intermediário para gerenciar tokens e ACLs, arquivos privados no Drive quebram o acesso para usuários autenticados via E-mail/Senha (que não possuem conta Google vinculada) e para contas recém-desativadas; já links compartilhados ("qualquer pessoa com o link") vazam fotos de hidrômetros, notas e comprovantes PIX fora da proteção das `firestore.rules`.
- **Por que NÃO usar Cloud Storage for Firebase:** Buckets de Cloud Storage exigem upgrade para o plano pago **Blaze** (cadastro de cartão de crédito).
- **Solução Adotada (100% Spark Free):**
  1. As fotos são **comprimidas automaticamente no navegador/celular** antes do envio (`<canvas>` → `image/webp` com fallback `image/jpeg`, dimensão máxima `1280px`, qualidade `~0.72`, alvo `80–150 KB`, teto rígido **`400 KB` = `409600 bytes`**).
  2. Os binários comprimidos são salvos como campo nativo **`Bytes`** em uma coleção dedicada **`attachments/{attachmentId}`** no próprio Cloud Firestore, herdando 100% da proteção RBAC das `firestore.rules`.
  3. **Carregamento sob demanda (*lazy loading*):** documentos operacionais (`readings`, `costs`, `ledger_entries`) armazenam apenas referências (`attachmentIds` / `receiptAttachmentId`), nunca o binário da foto. A imagem só é baixada quando o usuário abre o visualizador.
  4. **Projeção de capacidade:** ~35 fotos/mês ≈ 4 MB/mês ≈ 48 MB/ano → comporta **~15 a 20 anos** dentro do **1 GiB** gratuito do plano Spark.
  5. **Abstração:** Toda leitura/escrita de anexos deve passar pela interface `AttachmentStorageAdapter` em `src/services/attachments/`, permitindo eventual troca futura de provedor sem alterar as telas.

---

## 4. Autenticação e Controle de Permissões (RBAC)

### 4.1. Métodos de Login e Fluxo de Onboarding Seguro
- Login obrigatório para acessar qualquer dado do sistema.
- Provedores habilitados: **Google (OAuth popup/redirect)** e **E-mail/Senha** (com fluxo de cadastro e "Esqueci minha senha").
- **Proteção contra acesso não autorizado:** qualquer novo usuário que se cadastrar por conta própria cria automaticamente o documento `users/{uid}` com:
  - `role: 'user'`
  - `active: false` *(pendente de aprovação)*
- Enquanto `active === false`:
  - As Security Rules bloqueiam leitura de todas as coleções operacionais (`members`, `periods`, `costs`, `readings`, `ledger_entries`, `audit_logs`, `settings`).
  - A UI exibe a tela `/aguardando-aprovacao` informando que o cadastro aguarda ativação por um administrador (ou "Acesso Desativado" caso um usuário existente tenha sido inativado).
- **Bootstrap do primeiro Super Admin:** definido no setup inicial via script de seed/bootstrap (ou manualmente no console do Firestore criando/atualizando o documento `users/{uid}` com `role: 'super_admin'`, `active: true`).

### 4.2. Papéis (Roles) e Matriz de Permissões

| Capacidade / Funcionalidade | Pendente / Inativo | `user` (Ativo) | `admin` (Ativo) | `super_admin` (Ativo) |
| :--- | :---: | :---: | :---: | :---: |
| Ver tela de aprovação / logout | ✅ | ✅ | ✅ | ✅ |
| Ver Dashboard, Custos, Leituras, Rateio e Contabilidade (todos os sócios) | ❌ | ✅ (Leitura) | ✅ | ✅ |
| Ver histórico detalhado por sócio e gerar resumo WhatsApp | ❌ | ✅ (Leitura) | ✅ | ✅ |
| Visualizar anexos fotográficos (leituras, custos e comprovantes) | ❌ | ✅ (Leitura) | ✅ | ✅ |
| Anexar / remover fotos em leituras, custos e pagamentos | ❌ | ❌ | ✅ | ✅ |
| Cadastrar / editar / inativar Sócios (`members`) | ❌ | ❌ | ✅ | ✅ |
| Criar / editar Períodos, Custos e Leituras (enquanto destravados) | ❌ | ❌ | ✅ | ✅ |
| Fechar (travar) Leituras/Custos e Fechar (travar) Contabilidade de um período | ❌ | ❌ | ✅ | ✅ |
| Destravar Leituras/Custos ou Destravar Contabilidade de um período fechado | ❌ | ❌ | ❌ | ✅ *(com motivo)* |
| Registrar pagamentos (total/parcial) e lançamentos/ajustes manuais (enquanto Contabilidade destravada) | ❌ | ❌ | ✅ | ✅ |
| Estornar/cancelar lançamentos manuais com justificativa (enquanto Contabilidade destravada) | ❌ | ❌ | ✅ | ✅ |
| Ativar / desativar usuários com papel `user` e editar `linkedMemberIds` de `user` | ❌ | ❌ | ✅ | ✅ |
| Ativar / desativar usuários `admin` | ❌ | ❌ | ❌ | ✅ |
| Promover / rebaixar papéis (`user` ↔ `admin` ↔ `super_admin`) | ❌ | ❌ | ❌ | ✅ |
| Editar configurações globais (`settings/app` — chave PIX, vencimento padrão) | ❌ | ❌ | ❌ | ✅ |
| Visualizar logs de auditoria (`audit_logs`) | ❌ | ❌ | ✅ | ✅ |
| Auto-rebaixar ou auto-desativar a própria conta | ❌ | ❌ | ❌ | ❌ *(bloqueado)* |

### 4.3. Especificação das `firestore.rules`
As regras do Firestore devem implementar exatamente as travas abaixo:

```javascript
// Helpers conceituais obrigatórios em firestore.rules
function isSignedIn() {
  return request.auth != null;
}

function userDoc(uid) {
  return get(/databases/$(database)/documents/users/$(uid)).data;
}

function isActive() {
  return isSignedIn()
    && exists(/databases/$(database)/documents/users/$(request.auth.uid))
    && userDoc(request.auth.uid).active == true;
}

function role() {
  return userDoc(request.auth.uid).role;
}

function isUserOrAbove() {
  return isActive() && role() in ['user', 'admin', 'super_admin'];
}

function isAdmin() {
  return isActive() && role() in ['admin', 'super_admin'];
}

function isSuperAdmin() {
  return isActive() && role() == 'super_admin';
}

function periodDoc(periodId) {
  return get(/databases/$(database)/documents/periods/$(periodId)).data;
}

function isReadingsUnlocked(periodId) {
  return exists(/databases/$(database)/documents/periods/$(periodId))
    && periodDoc(periodId).readingsLocked == false;
}

function isAccountingUnlocked(periodId) {
  return exists(/databases/$(database)/documents/periods/$(periodId))
    && periodDoc(periodId).accountingLocked == false;
}
```

Regras por coleção:
1. **`users/{uid}`**:
   - `read`: próprio usuário (`request.auth.uid == uid`) OU `isAdmin()`.
   - `create`: apenas o próprio usuário (`request.auth.uid == uid`), **exigindo obrigatoriamente** `request.resource.data.role == 'user'` e `request.resource.data.active == false` e `request.resource.data.linkedMemberIds == []` (impede escalação de privilégio no cadastro).
   - `update`:
     - **Próprio usuário (não-admin):** pode atualizar apenas `displayName` e `updatedAt` (não pode alterar `role`, `active` nem `linkedMemberIds`).
     - **`admin`:** pode atualizar apenas documentos onde `resource.data.role == 'user'` **e** `request.resource.data.role == 'user'`, alterando somente `active`, `linkedMemberIds`, `displayName`, `updatedAt`. Nunca pode criar/alterar/desativar um `admin` ou `super_admin`.
     - **`super_admin`:** pode alterar `role`, `active`, `linkedMemberIds`, `displayName`, `updatedAt` de qualquer usuário, **exceto** alterar o próprio `role` ou definir `active == false` para `request.auth.uid == uid` (proteção anti-lockout).
   - `delete`: negado (`false`) para preservar histórico e auditoria; usar desativação (`active = false`).
2. **`members/{memberId}`**:
   - `read`: `isUserOrAbove()`.
   - `write`: `isAdmin()`.
3. **`periods/{periodId}`**:
   - `read`: `isUserOrAbove()`.
   - `create`: `isAdmin()`, exigindo `request.resource.data.readingsLocked == false` e `request.resource.data.accountingLocked == false`.
   - `update`:
     - Invariante obrigatória: `!(request.resource.data.accountingLocked == true && request.resource.data.readingsLocked == false)` *(contabilidade nunca pode ficar fechada com leituras abertas)*.
     - **`admin`:** pode atualizar apenas quando o período não está totalmente fechado (`resource.data.accountingLocked == false`) e **nunca pode destravar** (`!(resource.data.readingsLocked == true && request.resource.data.readingsLocked == false)` e `!(resource.data.accountingLocked == true && request.resource.data.accountingLocked == false)`). Se `resource.data.readingsLocked == true`, `admin` só pode alterar campos de fechamento contábil (`accountingLocked: true`), nunca os totais de leituras/custos.
     - **`super_admin`:** pode também destravar (`true → false`) `accountingLocked`, ou destravar `readingsLocked` **desde que** `request.resource.data.accountingLocked == false`.
   - `delete`: **negado (`false`)** para preservar histórico.
4. **`costs/{costId}` e `readings/{readingId}`**:
   - `read`: `isUserOrAbove()`.
   - `create`: `isAdmin() && isReadingsUnlocked(request.resource.data.periodId)`.
   - `update`: `isAdmin() && isReadingsUnlocked(resource.data.periodId) && request.resource.data.periodId == resource.data.periodId`.
   - `delete`: `isAdmin() && isReadingsUnlocked(resource.data.periodId)`.
5. **`ledger_entries/{entryId}`**:
   - `read`: `isUserOrAbove()`.
   - `create`: `isAdmin() && isAccountingUnlocked(request.resource.data.periodId)` *(campo `periodId` obrigatório em todo lançamento)*.
   - `update`: `isAdmin() && isAccountingUnlocked(resource.data.periodId) && request.resource.data.periodId == resource.data.periodId`.
   - `delete`: `isAdmin() && isAccountingUnlocked(resource.data.periodId)` *(preferir estorno/cancelamento em vez de exclusão física)*.
6. **`settings/{docId}`**:
   - `read`: `isUserOrAbove()`.
   - `write`: **`isSuperAdmin()`** *(edição exclusiva de Super Admin para proteger chave PIX e prazo padrão de vencimento)*.
7. **`attachments/{attachmentId}`**:
   - `read`: `isUserOrAbove()`.
   - `create`: `isAdmin()`, exigindo `request.resource.data.uploadedByUid == request.auth.uid`, `request.resource.data.sizeBytes <= 409600`, `request.resource.data.data.size() <= 409600`, `request.resource.data.mimeType in ['image/webp', 'image/jpeg', 'image/png']`, `request.resource.data.periodId is string` e trava desbloqueada conforme o tipo:
     - Se `entityType in ['reading', 'cost']`: `isReadingsUnlocked(request.resource.data.periodId)`;
     - Se `entityType == 'payment'`: `isAccountingUnlocked(request.resource.data.periodId)`.
   - `update`: **negado (`false`)** — anexos são imutáveis (para substituir uma foto, criar o novo documento e excluir o anterior no mesmo batch).
   - `delete`: `isAdmin()` **e** trava correspondente desbloqueada (`isReadingsUnlocked(resource.data.periodId)` para `reading`/`cost`, ou `isAccountingUnlocked(resource.data.periodId)` para `payment`).
8. **`audit_logs`**:
   - `read`: `isAdmin()`.
   - `create`: `isAdmin()`, exigindo `request.resource.data.actorUid == request.auth.uid`.
   - `update`, `delete`: **sempre negado (`false`)** — trilha de auditoria imutável (*append-only*).

---

## 5. Regras de Negócio e Motor de Cálculo (`src/domain/`)

Todas as funções de cálculo e formatação devem residir em `src/domain/` como código TypeScript puro, sem dependências externas de UI ou Firebase.

### 5.1. Precisão Numérica (Zero Erro de Ponto Flutuante)
- **Valores monetários:** sempre armazenados e somados como **inteiros em centavos** (`amountCents`, `totalCostCents`, `paidCents`). Ex.: `R$ 170,62` = `17062`.
- **Leituras e consumos:** embora a UI exiba e aceite valores em `m³` (com até 3 casas decimais, ex.: `5963.850`), todo cálculo aritmético converte primeiro para **litros inteiros** (`Math.round(m3 * 1000)`). Ex.: `11,550 m³` = `11550 L`.

### 5.2. Separação entre Usuários (`users`) e Sócios (`members`)
- Um **Sócio (`member`)** representa uma ligação/hidrômetro físico (ex.: `Colégio`, `CTG`, `Leonir Dalponte`). Ele existe independentemente de possuir login no aplicativo.
- Uma **Conta (`user`)** pode ser vinculada a `0`, `1` ou `N` sócios via `linkedMemberIds: string[]`. Isso permite, por exemplo, que um morador acompanhe tanto sua casa quanto a unidade do `Salão` ou `CTG`.

### 5.3. Ciclo de Vida dos Períodos e Travamento em Dois Níveis
Cada período segue uma máquina de estados em **3 estágios**, com travas independentes aplicadas tanto na UI quanto nas `firestore.rules`:

1. **Estágio 1 — Aberto (`readingsLocked: false`, `accountingLocked: false`, `status: 'open'`):**
   - `admin` e `super_admin` podem lançar/editar `costs`, `readings`, anexos fotográficos correspondentes e simular a prévia do rateio em tempo real.
   - Em períodos `baseline` (Jul/2026), ao fechar as leituras não são gerados lançamentos de rateio (`rateioGenerated = false`).
2. **Estágio 2 — Leituras Fechadas / Contabilidade Aberta (`readingsLocked: true`, `accountingLocked: false`, `status: 'readings_closed'`):**
   - Ao fechar as leituras/custos de um período regular (ação permitida a `admin` e `super_admin`), o sistema em um único `writeBatch`:
     1. Consolida `totalCostCents`, `totalConsumptionLiters` e `ratePerM3Cents`;
     2. Gera os lançamentos `rateio_{periodId}_{memberId}` em `ledger_entries` apenas para sócios com `chargeCents > 0`;
     3. Define `readingsLocked: true` e grava evento em `audit_logs`.
   - **Efeito da trava:** uma vez `readingsLocked == true`, **ninguém** (nem `admin` nem `super_admin` diretamente) consegue criar, editar ou excluir `readings`, `costs` ou anexos (`reading`/`cost`) desse período.
   - A contabilidade continua aberta para recebimentos (pagamentos parciais/totais), comprovantes, ajustes manuais e estornos.
3. **Estágio 3 — Contabilidade Fechada / Totalmente Travado (`readingsLocked: true`, `accountingLocked: true`, `status: 'closed'`):**
   - Exige `readingsLocked == true`. Quando o fechamento financeiro do mês for concluído, `admin` ou `super_admin` fecha a contabilidade (`accountingLocked: true`) com registro em `audit_logs`.
   - **Efeito da trava:** uma vez `accountingLocked == true`, **ninguém** consegue criar, editar, quitar, estornar ou anexar/remover comprovantes (`payment`) em `ledger_entries` daquele `periodId`.
4. **Destravamento Exclusivo do `super_admin`:**
   - **Apenas `super_admin`** pode destravar um período (`accountingLocked: true → false`, ou `readingsLocked: true → false` desde que `accountingLocked == false`), mediante confirmação e **justificativa obrigatória (`reason`)** gravada em `audit_logs`.
   - Se `readingsLocked` for destravado após já existirem cobranças de rateio, o sistema exige que não haja pagamentos confirmados (`paidCents > 0`) naquele período (ou estorno prévio enquanto a contabilidade estiver aberta) antes de refazer o fechamento e recalcular o rateio idempotente.
5. **Estado inicial no seed histórico:**
   - **Jul–Out/2026:** importados já totalmente travados (`readingsLocked: true`, `accountingLocked: true`).
   - **Nov/2026:** importado com leituras fechadas e contabilidade em aberto (`readingsLocked: true`, `accountingLocked: false`) para permitir o recebimento das contas em aberto.

### 5.4. Cálculo de Consumo e Troca de Hidrômetro
Para cada sócio em um período regular:
- **Leitura inicial de novo sócio (`isInitialReading === true`):** `consumptionLiters = 0`.
- **Leitura normal (`meterReplaced === false`):**
  - Se `currentReadingLiters >= prevReadingLiters`: `consumptionLiters = currentReadingLiters - prevReadingLiters`.
  - Se `currentReadingLiters < prevReadingLiters` sem flag de troca: o formulário exibe um **aviso/confirmação explícita** comparando a leitura informada com a leitura anterior, alertando que o consumo calculado será **`0,000 m³`** e perguntando se deseja continuar, com 3 opções:
    1. **Corrigir leitura** (retorna ao campo para ajuste);
    2. **Marcar troca de hidrômetro** (habilita os campos de leitura final do relógio antigo e leitura inicial do relógio novo);
    3. **Continuar mesmo assim (`consumo = 0,000 m³`)** (permite salvar registrando `lowerThanPreviousConfirmed: true` e exibindo indicador discreto na auditoria da leitura). Para dados históricos importados nessa condição, aplica-se `Math.max(0, ...)` com a mesma sinalização visual.
- **Troca / Reset de hidrômetro (`meterReplaced === true`):**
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
- **Data de vencimento padrão:** `referenceDate + defaultDueDays` (padrão `35 dias` conforme planilha, configurável em `settings/app` e editável por período). Ex.: `01/11/2026 + 35 dias = 06/12/2026`.
- **Tipos de lançamento (`ledger_entries`):**
  - `rateio`: gerado automaticamente no fechamento do mês (`direction: 'debit'`).
  - `manual_debit`: cobrança extra manual (ex.: taxa de religação, conserto individual, multa).
  - `manual_credit`: crédito avulso em favor do sócio (ex.: adiantamento, reembolso).
  - `adjustment`: acerto positivo ou negativo de saldo com justificativa.
  - `reversal`: estorno ligado a um lançamento anterior (`relatedEntryId`), mantendo trilha contábil sem apagar histórico.
- **Justificativa obrigatória:** todo lançamento manual (`manual_debit`, `manual_credit`, `adjustment`, `reversal`) exige campo `reason` (mínimo 5 caracteres).
- **Isenção para consumo zero:** sócios com `consumptionLiters === 0` (ex.: `Vanderlei Tatim`) continuam isentos de cobrança (`R$ 0,00`, sem taxa fixa mínima) e não geram lançamento de rateio.
- **Imutabilidade após pagamento:** lançamentos com pagamento já registrado (`paidCents > 0`) **não** podem ser editados ou excluídos diretamente. Qualquer correção exige **estorno (`reversal`) + novo lançamento/ajuste** com justificativa obrigatória.
- **Pagamentos Totais e Parciais:**
  - Cada lançamento mantém `amountCents`, `paidCents`, `remainingCents = amountCents - paidCents` e array `payments[]` (`id`, valor, data do pagamento, método opcional, `receiptAttachmentId` opcional e quem deu baixa).
  - Um pagamento pode ser **total** (1 clique "Quitar") ou **parcial** (informando valor recebido e data).
  - **Status calculado:**
    - `cancelled`: se estornado/cancelado.
    - `paid`: se `paidCents >= amountCents` (ou para `credit` aplicado).
    - `partial`: se `0 < paidCents < amountCents`.
    - `overdue`: se `paidCents < amountCents` e `hoje > dueDate`.
    - `pending`: caso contrário.

### 5.7. Compartilhamento via WhatsApp
Duas ações nativas (botão **Copiar texto** + botão **Abrir WhatsApp** via `https://wa.me/{phone}?text=...`):
1. **Cobrança Individual:**
   - Inclui nome do sócio, mês/ano de referência, leitura anterior/atual, consumo em `m³`, tarifa `R$/m³`, valor devido (e saldo restante se parcial), data de vencimento e chave PIX cadastrada em `settings/app`.
2. **Resumo Mensal da Comunidade:**
   - Inclui mês/ano, custo total discriminado por categoria, consumo total (`m³`), tarifa `R$/m³` e lista resumida dos sócios com consumo, valor e status (`Pago` / `Em aberto`).

### 5.8. Anexos Fotográficos para Auditoria
- **Leituras (`readings`):** até **1 foto** em leitura normal (`role: 'meter_current'`); até **2 fotos** em troca de hidrômetro (`role: 'meter_old'` + `role: 'meter_new'`).
- **Custos (`costs`):** **múltiplos anexos** por despesa (`role: 'cost_receipt'`, limite prático de até **5 fotos** por despesa — conta de energia, nota fiscal, recibo).
- **Pagamentos (`ledger_entries.payments[]`):** **comprovante opcional** (`role: 'payment_receipt'`, até **1 foto** por pagamento registrado — ex.: comprovante PIX).
- **UX Mobile de Captura e Auditoria:**
  - Input de arquivo otimizado para celular com câmera direta (`accept="image/*"` + `capture="environment"`) ou escolha da galeria;
  - Compressão automática client-side com exibição do tamanho final antes de salvar;
  - Ícone/badge indicando quantidade de fotos anexadas (`📷 1`, `📎 2`); ao clicar, abre modal **Lightbox** com zoom/pinça para qualquer usuário ativo (`user`, `admin`, `super_admin`) auditar os números do relógio ou comprovantes.

### 5.9. Exportação CSV Compatível com Excel/LibreOffice (PT-BR)
- Função pura em `src/domain/csv.ts` gerando arquivos `.csv` com codificação **UTF-8 com BOM (`\uFEFF`)**, separador **ponto e vírgula (`;`)** e valores formatados em **pt-BR** (`R$ 12,34` ou decimal com vírgula, `m³` com vírgula, datas `DD/MM/AAAA`), abrindo diretamente sem quebra de acentuação ou colunas no Excel e LibreOffice Calc.
- Relatórios exportáveis:
  1. **Contabilidade (por período ou filtros aplicados):** Referência, Sócio, Tipo, Descrição/Motivo, Valor (`R$`), Pago (`R$`), Saldo (`R$`), Vencimento, Status e Data do Último Pagamento.
  2. **Leituras, Consumo e Rateio (por período):** Sócio, Tipo, Leitura Anterior (`m³`), Leitura Atual (`m³`), Troca de Hidrômetro, Consumo (`m³`), Tarifa (`R$/m³`) e Valor Rateado (`R$`).

---

## 6. Modelo de Dados (Cloud Firestore)

### 6.1. Coleções e Schemas

#### `users/{uid}`
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `uid` | `string` | UID do Firebase Auth |
| `email` | `string` | E-mail da conta |
| `displayName` | `string` | Nome exibido |
| `photoURL` | `string \| null` | Avatar do Google (quando houver) |
| `role` | `'super_admin' \| 'admin' \| 'user'` | Papel RBAC (padrão `'user'`) |
| `active` | `boolean` | Conta ativa (padrão `false` no auto-cadastro) |
| `linkedMemberIds` | `string[]` | IDs de sócios vinculados à conta |
| `createdAt` | `Timestamp` | Data de criação |
| `updatedAt` | `Timestamp` | Última atualização |

#### `members/{memberId}`
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | Slug determinístico (ex.: `colegio`, `fabio-dalponte`) |
| `name` | `string` | Nome do sócio / unidade |
| `type` | `'residential' \| 'community'` | Residencial ou comunitário (`Colégio`, `CTG`, `Posto de Saúde`, `Salão`) |
| `phone` | `string \| null` | WhatsApp opcional (somente dígitos, com DDD) |
| `active` | `boolean` | Sócio ativo para novas leituras |
| `sortOrder` | `number` | Ordem de exibição padrão |
| `notes` | `string \| null` | Observações (ex.: localização do hidrômetro) |
| `createdAt` / `updatedAt` | `Timestamp` | Metadados |

#### `periods/{periodId}` (ID no formato `YYYY-MM`, ex.: `2026-11`)
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | `YYYY-MM` |
| `label` | `string` | Ex.: `Novembro/2026` |
| `referenceDate` | `string` | ISO `YYYY-MM-01` |
| `dueDate` | `string` | ISO `YYYY-MM-DD` (padrão `+35 dias`) |
| `kind` | `'baseline' \| 'regular'` | `baseline` para Jul/2026; `regular` nos demais |
| `status` | `'open' \| 'readings_closed' \| 'closed'` | Estado do período (sincronizado com as travas abaixo) |
| `readingsLocked` | `boolean` | Trava `readings`, `costs` e anexos (`reading`/`cost`) após fechamento das leituras |
| `readingsClosedAt` / `readingsClosedByUid` | `Timestamp \| null` / `string \| null` | Carimbo do fechamento de leituras |
| `accountingLocked` | `boolean` | Trava `ledger_entries`, pagamentos e comprovantes após fechamento contábil |
| `accountingClosedAt` / `accountingClosedByUid` | `Timestamp \| null` / `string \| null` | Carimbo do fechamento contábil |
| `totalCostCents` | `number` | Soma dos custos do período em centavos |
| `totalConsumptionLiters` | `number` | Soma dos consumos individuais em litros |
| `ratePerM3Cents` | `number` | Tarifa média em centavos/m³ (referência) |
| `notes` | `string \| null` | Observações do período |

#### `costs/{costId}`
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | ID do custo (ex.: `2026-11_electricity` no seed ou auto-ID) |
| `periodId` | `string` | Referência a `periods/{periodId}` |
| `category` | `'electricity' \| 'maintenance' \| 'operational' \| 'other'` | Eletricidade, Manutenção, Custo Operacional, Outros |
| `description` | `string` | Descritivo do custo |
| `amountCents` | `number` | Valor em centavos (`> 0`) |
| `attachmentIds` | `string[]` | IDs das fotos/recibos em `attachments` (0 a 5) |
| `createdAt` / `createdByUid` | `Timestamp` / `string` | Auditoria |

#### `readings/{periodId}_{memberId}`
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | `{periodId}_{memberId}` |
| `periodId` | `string` | Ex.: `2026-11` |
| `memberId` | `string` | Ex.: `colegio` |
| `previousReadingLiters` | `number` | Leitura anterior em litros |
| `currentReadingLiters` | `number` | Leitura atual em litros |
| `isInitialReading` | `boolean` | Marca entrada de novo sócio / baseline (`consumo = 0`) |
| `meterReplaced` | `boolean` | Indica troca/reset do hidrômetro |
| `lowerThanPreviousConfirmed` | `boolean` | Indica confirmação intencional de leitura menor que a anterior (`consumptionLiters = 0`) |
| `previousMeterFinalLiters` | `number \| null` | Leitura final do relógio antigo (se `meterReplaced`) |
| `newMeterInitialLiters` | `number \| null` | Leitura inicial do relógio novo (se `meterReplaced`) |
| `consumptionLiters` | `number` | Consumo calculado no período em litros |
| `attachmentIds` | `string[]` | IDs das fotos do hidrômetro em `attachments` (0 a 2) |
| `notes` | `string \| null` | Observação de campo |
| `updatedAt` / `updatedByUid` | `Timestamp` / `string` | Auditoria |

#### `ledger_entries/{entryId}`
*(Para rateios gerados automaticamente, usar ID determinístico `rateio_{periodId}_{memberId}` garantindo idempotência contra duplicidade).*
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | `rateio_{periodId}_{memberId}` ou auto-ID |
| `periodId` | `string` | Período contábil associado (obrigatório para governar a trava `accountingLocked`) |
| `memberId` | `string` | Sócio |
| `type` | `'rateio' \| 'manual_debit' \| 'manual_credit' \| 'adjustment' \| 'reversal'` | Origem do lançamento |
| `direction` | `'debit' \| 'credit'` | Natureza contábil |
| `amountCents` | `number` | Valor original em centavos (`> 0`) |
| `paidCents` | `number` | Total já quitado/amortizado (`0 <= paidCents <= amountCents`) |
| `dueDate` | `string` | Data de vencimento ISO `YYYY-MM-DD` |
| `status` | `'pending' \| 'partial' \| 'paid' \| 'cancelled'` | Estado armazenado (`overdue` é derivado na UI comparando `dueDate < hoje`) |
| `payments` | `Array<{ id, amountCents, paidAt, method?, note?, receiptAttachmentId?: string \| null, recordedByUid }>` | Histórico de baixas parciais/totais com comprovante opcional |
| `reason` | `string \| null` | Justificativa (obrigatória em lançamentos manuais/estornos) |
| `relatedEntryId` | `string \| null` | Referência ao lançamento original em caso de estorno |
| `createdAt` / `createdByUid` | `Timestamp` / `string` | Auditoria |

#### `attachments/{attachmentId}`
*(Coleção dedicada e carregada sob demanda para armazenar fotos comprimidas no plano Spark sem onerar as listagens).*
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | Auto-ID |
| `periodId` | `string` | Período associado (obrigatório para validação das travas nas `firestore.rules`) |
| `entityType` | `'reading' \| 'cost' \| 'payment'` | Tipo do registro de origem |
| `entityId` | `string` | ID do documento associado (`{periodId}_{memberId}`, `costId` ou `entryId`) |
| `role` | `'meter_current' \| 'meter_old' \| 'meter_new' \| 'cost_receipt' \| 'payment_receipt'` | Papel da foto na auditoria |
| `mimeType` | `'image/webp' \| 'image/jpeg' \| 'image/png'` | Tipo MIME permitido |
| `sizeBytes` | `number` | Tamanho comprimido em bytes (`<= 409600`) |
| `width` | `number` | Largura em pixels (`<= 1280`) |
| `height` | `number` | Altura em pixels (`<= 1280`) |
| `data` | `Bytes` | Conteúdo binário (`Firestore Bytes`) da imagem comprimida |
| `caption` | `string \| null` | Legenda opcional |
| `uploadedByUid` | `string` | UID do autor do upload |
| `uploadedAt` | `Timestamp` | Data/hora do envio |

#### `audit_logs/{logId}`
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `id` | `string` | Auto-ID |
| `actorUid` | `string` | UID do autor da ação |
| `actorName` | `string` | Nome do autor |
| `action` | `string` | Ex.: `PERIOD_CLOSED`, `USER_ROLE_CHANGED`, `MANUAL_LEDGER_CREATED`, `PAYMENT_RECORDED` |
| `targetCollection` | `string` | Coleção afetada |
| `targetId` | `string` | ID do documento afetado |
| `summary` | `string` | Descrição legível em pt-BR |
| `metadata` | `Record<string, unknown>` | Snapshot reduzido antes/depois |
| `createdAt` | `Timestamp` | Carimbo de tempo |

#### `settings/app`
| Campo | Tipo | Descrição |
| :--- | :--- | :--- |
| `associationName` | `string` | `"Água Viva Campo Novo"` |
| `defaultDueDays` | `number` | `35` |
| `pixKey` | `string \| null` | Chave PIX para mensagens de cobrança |
| `pixReceiverName` | `string \| null` | Nome do recebedor PIX |
| `updatedAt` / `updatedByUid` | `Timestamp` / `string` | Auditoria |

### 6.2. Índices Compostos (`firestore.indexes.json`)
- `costs`: `(periodId ASC, category ASC)`
- `readings`: `(periodId ASC, memberId ASC)` e `(memberId ASC, periodId DESC)`
- `ledger_entries`: `(periodId ASC, memberId ASC)`, `(memberId ASC, createdAt DESC)` e `(status ASC, dueDate ASC)`
- `attachments`: `(entityType ASC, entityId ASC, uploadedAt DESC)`
- `audit_logs`: `(createdAt DESC)` e `(actorUid ASC, createdAt DESC)`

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
2. **Card Destaque "Minhas Unidades" (quando `linkedMemberIds.length > 0`):** mostra consumo do mês, valor do rateio e status de pagamento de cada sócio vinculado ao usuário logado.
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
| `/periodos` | Todos ativos | Lista de períodos (`Jul/2026`, `Ago/2026`...) com totais; Admin cria novo período |
| `/periodos/:periodId` | Todos ativos | Detalhe do período em 3 abas: **Custos** (com captura/anexo de notas e recibos), **Leituras & Consumo** (com foto do hidrômetro e visualizador lightbox para auditoria) e **Prévia/Rateio** (edição/fechamento restritos a Admin+) |
| `/contabilidade` | Todos ativos | Extrato geral de cobranças e lançamentos manuais, filtros por período/sócio/status, baixa de pagamento com comprovante opcional e lightbox, ajustes manuais, estornos e compartilhamento WhatsApp |
| `/socios` | Todos ativos | Lista dos sócios/unidades com resumo de último consumo e pendências; Admin cadastra/edita |
| `/socios/:memberId` | Todos ativos | Histórico completo do sócio (gráfico de consumo, histórico de leituras com fotos auditáveis e extrato financeiro individual) |
| `/admin/usuarios` | `admin` e `super_admin` | Ativar/desativar contas, vincular sócios (`linkedMemberIds`) e, exclusivo `super_admin`, alterar papéis e gerir `admin` |
| `/admin/configuracoes` | `admin` (leitura/export) e `super_admin` (edição) | Chave PIX, nome da associação, prazo padrão de vencimento (`35` dias — edição exclusiva `super_admin`) e exportação CSV |
| `/admin/auditoria` | `admin` e `super_admin` | Trilha cronológica somente-leitura de todas as ações críticas |

---

## 8. Roadmap de Implementação por Fases e Critérios de Aceite

> **Política de entrega:** cada fase abaixo representa uma entrega incremental isolada. Ao concluir e validar todos os critérios de aceite de uma fase, deve ser criado um **commit Git dedicado** antes de iniciar a fase seguinte.

### Fase 1 — Fundação, Firebase & Motor de Domínio
- **Entregáveis:** Scaffold React + Vite + TypeScript + Tailwind + shadcn/ui + PWA; configuração Firebase SDK (sem persistência offline do Firestore); `src/domain/` completo (cálculo de consumo, troca de hidrômetro, alerta de consumo atípico, Método dos Maiores Restos, status contábil, formatação WhatsApp e gerador CSV PT-BR) com **100% de cobertura de testes unitários** no Vitest.
- **Critério de Aceite:** `npm run typecheck`, `npm run lint` e `npm test` passam sem erros; soma do rateio sempre igual ao `totalCostCents` em casos extremos de arredondamento.

### Fase 2 — Autenticação, RBAC e `firestore.rules`
- **Entregáveis:** Login Google + E-mail/Senha; onboarding com `active: false`; guarda de rotas; tela `/admin/usuarios` respeitando separação `Admin` vs. `Super Admin`; arquivo `firebase/firestore.rules` (incluindo `settings` exclusivo `super_admin`, regras de tamanho/MIME de `attachments` e travas em dois níveis `readingsLocked` / `accountingLocked`) + suíte de testes automatizados com `@firebase/rules-unit-testing`.
- **Critério de Aceite:** Todos os testes de segurança no emulador passam (auto-cadastro não pode definir `admin`/`active: true`; `user` não escreve em coleções; `admin` não altera `admin`/`super_admin`, não altera `settings` e não destrava períodos; `super_admin` não pode auto-desativar ou auto-rebaixar; `readings`/`costs` travados bloqueiam edição após `readingsLocked`; `ledger_entries` bloqueiam edição após `accountingLocked`; `attachments` rejeita payloads > `409600` bytes).

### Fase 3 — Seed Histórico da Planilha, Sócios, Períodos e Fotos de Auditoria
- **Entregáveis:** Script idempotente `scripts/seed.ts` importando os dados de Jul–Nov/2026 da planilha `Água Viva Campo Novo.ods` (Jul–Out totalmente travados; Nov com leituras fechadas e contabilidade aberta); `AttachmentStorageAdapter` com compressor client-side (WebP/JPEG `<= 400 KB`) e modal Lightbox; telas `/socios`, `/socios/:memberId`, `/periodos` e `/periodos/:periodId` (Custos com múltiplos anexos, Leituras com foto do hidrômetro, aviso de leitura menor, alerta de consumo atípico, troca de medidor, fechamento de leituras e destravamento exclusivo `super_admin`).
- **Critério de Aceite:** Dados importados conferem centavo a centavo com a planilha; fechamento de leituras cria todos os `ledger_entries` de forma idempotente, trava edições de leituras/custos e gera log em `audit_logs`; upload e visualização de fotos funcionam sem onerar listagens.

### Fase 4 — Contabilidade, Lançamentos Manuais, Comprovantes, CSV e WhatsApp
- **Entregáveis:** Tela `/contabilidade` com baixa total/parcial de pagamento + comprovante opcional e lightbox, modal de lançamento/ajuste manual com justificativa obrigatória, estorno de lançamentos, fechamento da contabilidade (`accountingLocked`) e destravamento exclusivo `super_admin`, botões de cópia/envio via WhatsApp, exportação CSV PT-BR (`;` + UTF-8 BOM) e `/admin/configuracoes` + `/admin/auditoria`.
- **Critério de Aceite:** Fluxos completos de pagamento parcial, comprovante PIX, crédito/débito manual, estorno, travamento contábil, exportação CSV e mensagem WhatsApp funcionando no mobile (`375px`) e desktop (`1280px`).

### Fase 5 — Dashboard Analítico, Polimento PWA e Deploy
- **Entregáveis:** Dashboard completo (`/`) com KPIs, 5 visualizações Recharts e card "Minhas Unidades"; validação PWA instalável (manifest + ícones); deploy no Firebase Hosting.
- **Critério de Aceite:** `npm run build` limpo, Lighthouse PWA/Mobile validado e fluxo ponta a ponta testado em produção no plano Firebase Spark sem custos.
