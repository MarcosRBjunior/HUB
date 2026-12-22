# Especificação Técnica: GitHub Action Customizável de Notificação no Slack

| Item | Valor |
| --- | --- |
| Projeto | Projeto 12 – GitHub Action Customizável (nível intermediário) |
| Área de conhecimento exigida | Back-end |
| Tech stack declarada | GitHub (GitHub Actions) |
| Biblioteca declarada | Slack API |
| Documento-fonte | PDF "PROJETO 12" (6 páginas) |
| Versão deste documento | 1.3 (evoluções da v1.2.0: revisão solicitada, atualização da mensagem principal e lembrete de PRs parados) |

> Convenção: tudo que **não** pode ser afirmado a partir do PDF está marcado como
> `PENDÊNCIA / DECISÃO NECESSÁRIA` e detalhado na seção [15. Decisões necessárias](#15-decisões-necessárias).
> Itens já resolvidos pelo responsável do produto aparecem lá como **"Decidido"**.
> Quando este documento adota um padrão provisório para destravar o desenvolvimento, isso é dito explicitamente
> como **"padrão adotado"**, sempre reversível.

## Sumário

1. [Análise do PDF](#1-análise-do-pdf)
2. [Escopo completo](#2-escopo-completo)
3. [Arquitetura](#3-arquitetura)
4. [Modelo de dados](#4-modelo-de-dados)
5. [Interfaces e API](#5-interfaces-e-api)
6. [Interfaces de usuário](#6-interfaces-de-usuário)
7. [Perfis e permissões](#7-perfis-e-permissões)
8. [Fluxos](#8-fluxos)
9. [Backlog](#9-backlog)
10. [MVP](#10-mvp)
11. [Estrutura do repositório](#11-estrutura-do-repositório)
12. [Padrões de desenvolvimento](#12-padrões-de-desenvolvimento)
13. [Estratégia de testes](#13-estratégia-de-testes)
14. [Riscos](#14-riscos)
15. [Decisões necessárias](#15-decisões-necessárias)
16. [Especificação final consolidada](#16-especificação-final-consolidada)

---

## 1. Análise do PDF

### 1.1 Conteúdo por página

| Página | Conteúdo |
| --- | --- |
| 1 | Capa. Nível intermediário, "Projeto 12", palavras-chave GitHub / Action / Customizável, conhecimento requerido: **back-end**. |
| 2 | Título "GitHub Action Customizável". Objetivo: automatizar o processo de envio de código com actions customizadas. Tech stack: GitHub. Biblioteca: Slack API. Briefing: GitHub Actions automatiza tarefas agendadas ou acionadas; uso proposto é notificar o Slack quando uma nova pull request é criada. |
| 3 | Três níveis de entrega: **Nível 1** registrar informações do PR quando criado; **Nível 2** postar mensagem no Slack com link para o PR; **Nível 3** inputs de configuração para outros projetos usarem com a própria instância de Slack e git. |
| 4 | Requisitos detalhados: criar `action.yml` em `.github/workflows`, com exemplo de YAML (gatilhos `opened`, `closed`, `approved`, `rejected`; job `notify-slack` em `ubuntu-latest`; passos checkout v2, `npm install`, `node notify.js`). |
| 5 | Explicação do YAML. `notify.js` na mesma pasta do `action.yml`, contendo channelId, message, title, author e `client.chat.postMessage`. A função notify recebe **token do Slack** e **ID do PR**. A mensagem contém **ID, título, autor e status** do PR. |
| 6 | Variáveis de ambiente a configurar no repositório: `SLACK_API_TOKEN`, `GITHUB_PR_ID`, `GITHUB_PR_TITLE`, `GITHUB_PR_AUTHOR`. Execução manual com `gh workflow run notify-slack`. |

### 1.2 Requisitos funcionais (RF)

| ID | Requisito | Origem | Tipo |
| --- | --- | --- | --- |
| RF-01 | Executar automaticamente quando uma pull request é **criada** (aberta). | p.2, p.3 N1, p.4 | Explícito |
| RF-02 | Obter informações contextuais do PR, no mínimo **quem criou**. | p.3 N1 | Explícito |
| RF-03 | **Registrar (logar)** as informações do PR no console da execução. | p.3 N1 | Explícito |
| RF-04 | **Postar mensagem no Slack** com **link para o PR**. | p.3 N2 | Explícito |
| RF-05 | A mensagem deve conter **ID, título, autor e status** do PR. | p.5 | Explícito |
| RF-06 | Executar também quando o PR é **fechado**. | p.4, p.5 | Explícito |
| RF-07 | Executar quando o PR é **aprovado** ou **rejeitado**. | p.4, p.5 | Explícito, tecnicamente inválido como escrito (ver D-01) |
| RF-08 | Aceitar **inputs de configuração** para que outros projetos usem a Action com **sua própria instância de Slack**. | p.3 N3 | Explícito |
| RF-09 | Aceitar configuração para a **própria instância de git** de cada projeto. | p.3 N3 | Explícito, ambíguo (ver D-08) |
| RF-10 | Permitir **disparo manual** do workflow (`gh workflow run notify-slack`). | p.6 | Explícito, incompleto (ver D-05) |
| RF-11 | Informar o canal de destino (channelId) e um título de mensagem. | p.5 | Explícito |
| RF-12 | Informar se a execução e o envio funcionaram (feedback de sucesso/erro). | p.3 N1 ("garantir que funcione") | Implícito |

### 1.3 Requisitos não funcionais (RNF)

| ID | Requisito | Origem |
| --- | --- | --- |
| RNF-01 | Rodar inteiramente no GitHub Actions (runner `ubuntu-latest`), sem servidor próprio. | p.2, p.4 |
| RNF-02 | Implementação em JavaScript/Node.js (uso de `npm install` e `node notify.js`). | p.4 |
| RNF-03 | Integração via Slack Web API (`chat.postMessage`). | p.2, p.5 |
| RNF-04 | Reutilizável entre projetos diferentes. | p.3 N3 |
| RNF-05 | Credenciais do Slack não podem ficar no código. | Implícito (p.6 usa configuração no repositório) |
| RNF-06 | Notificação "conforme as coisas acontecem", isto é, quase em tempo real. | p.3 N2 |
| RNF-07 | Execução rápida e barata (consome minutos de Actions a cada evento de PR). | Implícito |

### 1.4 Regras de negócio (RN)

| ID | Regra |
| --- | --- |
| RN-01 | Cada evento relevante de PR gera **uma** mensagem no canal configurado. |
| RN-02 | A mensagem identifica o PR por ID, título, autor, status e link. |
| RN-03 | O "status" reflete o evento que disparou a execução (aberto, fechado, aprovado, rejeitado). |
| RN-04 | Cada projeto consumidor usa suas próprias credenciais e canal; nada é compartilhado entre projetos. |
| RN-05 | Falha no envio deve ficar visível no GitHub (padrão adotado: o job falha, configurável). |

### 1.5 Requisitos implícitos identificados

- Distinguir **PR fechado com merge** de **PR fechado sem merge**: o PDF só diz "fechado", mas para o leitor da mensagem são situações opostas (ver D-04).
- **PRs vindos de forks** não recebem secrets no evento `pull_request`; sem tratamento a Action falharia em todo PR externo (ver D-09).
- **PRs em rascunho** (draft) costumam não ser anunciados. O PDF não menciona (ver D-04).
- O app do Slack precisa ser **membro do canal** e ter o escopo `chat:write`, senão a API recusa o envio.
- A Action precisa ser versionada (tags) para que outros projetos a consumam com estabilidade (ver D-12).

### 1.6 Inconsistências técnicas no PDF

São pontos onde o texto do PDF, se seguido literalmente, não funciona. Nenhum deles foi "corrigido em silêncio": todos estão em [Decisões necessárias](#15-decisões-necessárias).

| # | Trecho do PDF | Problema | Decisão |
| --- | --- | --- | --- |
| 1 | `types: approved, rejected` em `pull_request` | Não existem esses tipos de atividade em `pull_request`. Aprovação/reprovação são eventos de **revisão** (`pull_request_review`, ação `submitted`, estados `approved` / `changes_requested`). | D-01 |
| 2 | Criar `action.yml` em `.github/workflows` | Arquivos em `.github/workflows` são **workflows**. O metadado de uma Action reutilizável (`action.yml`) fica na raiz do repositório da Action. O PDF mistura os dois conceitos. | D-02 |
| 3 | `npm install` + `node notify.js` no workflow | Funciona apenas dentro do próprio repositório. Para outros projetos (Nível 3), a Action precisa ser empacotada (JavaScript action com `dist/` ou composite). | D-03 |
| 4 | `GITHUB_PR_ID`, `GITHUB_PR_TITLE`, `GITHUB_PR_AUTHOR` como variáveis do repositório | São dados **de cada PR**, não do repositório. Já chegam no payload do evento (`github.event.pull_request`). Fixá-los no repositório faria toda mensagem repetir o mesmo PR. | D-06 |
| 5 | "O token do seu **canal** do Slack" | Tokens do Slack pertencem a um **app** instalado no workspace (Bot Token `xoxb-`), não a um canal. O canal é um parâmetro separado (channel ID). | D-07 |
| 6 | `gh workflow run notify-slack` | Exige gatilho `workflow_dispatch` (ausente no YAML do PR) e o nome/arquivo do workflow não bate (`Notify Slack Channel on Pull Request Updates`). Também não diz **qual PR** notificar. | D-05 |
| 7 | `actions/checkout@v2` | Versão antiga com runtime Node descontinuado no GitHub Actions. | Padrão adotado: `actions/checkout@v5` |
| 8 | "ID do pull request" | Ambíguo: `number` (ex.: #42, visível ao usuário) ou `id` (identificador interno numérico). | D-06 |

---

## 2. Escopo completo

### 2.1 Módulos

| Módulo | Responsabilidade | Nível do PDF |
| --- | --- | --- |
| M1 – Gatilho e contexto | Reagir aos eventos de PR e extrair dados do payload. | 1 |
| M2 – Registro (log) | Registrar informações do PR no log e no resumo do job. | 1 |
| M3 – Notificação Slack | Montar a mensagem e enviar via `chat.postMessage`. | 2 |
| M4 – Configuração | Inputs, validação e valores padrão para reuso entre projetos. | 3 |
| M5 – Disparo manual | Reenviar/forçar a notificação de um PR via `workflow_dispatch`. | p.6 |
| M6 – Empacotamento e distribuição | Build, versionamento e publicação da Action. | 3 (implícito) |
| M7 – Qualidade | CI, testes, lint, segurança. | Implícito |

### 2.2 Funcionalidades

Formato: **Objetivo → Entrada → Processamento → Saída → Regras → Validações → Permissões → Critérios de aceite**.

#### F1. Detectar evento de pull request (M1)

- **Objetivo:** executar a Action quando algo relevante acontece com um PR.
- **Entrada:** evento do GitHub (`pull_request`, `pull_request_review`, `workflow_dispatch`) e payload JSON.
- **Processamento:** mapear evento + ação para um **status de negócio**:

  | Evento | Ação / estado | Status |
  | --- | --- | --- |
  | `pull_request` | `opened` | `opened` (Aberto) |
  | `pull_request` | `reopened` | `reopened` (Reaberto) |
  | `pull_request` | `ready_for_review` | `ready_for_review` (Pronto para revisão) |
  | `pull_request` | `closed` com `merged=true` | `merged` (Merge realizado) |
  | `pull_request` | `closed` com `merged=false` | `closed` (Fechado sem merge) |
  | `pull_request_review` | `submitted` + `approved` | `approved` (Aprovado) |
  | `pull_request_review` | `submitted` + `changes_requested` | `changes_requested` (Alterações solicitadas, o "rejeitado" do PDF) |
  | `pull_request_review` | `submitted` + `commented` | `commented` (desligado por padrão) |
  | `workflow_dispatch` | – | `manual` |
  | qualquer outro | – | ignorado |

- **Saída:** status resolvido (output `status`) ou encerramento sem erro ("nada a fazer").
- **Regras:** RN-03. `reopened` e `ready_for_review` não estão no PDF e são **sugestões** (D-04).
- **Validações:** evento não mapeado não é erro.
- **Permissões:** `contents: read`, `pull-requests: read` no `GITHUB_TOKEN`.
- **Critérios de aceite:**
  - Dado um PR aberto, o status é `opened`.
  - Dado um PR fechado com merge, o status é `merged`; sem merge, `closed`.
  - Dada uma revisão aprovada, o status é `approved`.
  - Dado um `synchronize` (novo push), nada é enviado e o job termina com sucesso.

#### F2. Extrair e normalizar dados do PR (M1)

- **Objetivo:** produzir um modelo único de notificação independente do evento.
- **Entrada:** `payload.pull_request` (ou PR obtido via API no disparo manual), `payload.review`, `actor`, `repo`.
- **Processamento:** montar `Notification` (seção 4.2).
- **Saída:** objeto `Notification`.
- **Regras:** autor = `pull_request.user.login`; revisor = `review.user.login`; fork = repositório de origem diferente do de destino.
- **Validações:** PR ausente no payload e sem `pr-number` → erro claro.
- **Critérios de aceite:** ID, número, título, autor, link, branches e status sempre preenchidos para um PR válido.

#### F3. Registrar informações no log (M2, Nível 1)

- **Objetivo:** permitir verificar no GitHub que a Action funcionou.
- **Entrada:** `Notification`.
- **Processamento:** escrever cada campo em um grupo recolhível do log e uma tabela no **Job Summary**.
- **Saída:** log + resumo do job.
- **Regras:** o token nunca aparece no log (mascarado com `setSecret`).
- **Critérios de aceite:** ao abrir um PR, o log mostra número, ID, título, autor, status e link; o resumo do job mostra a tabela.

#### F4. Montar mensagem do Slack (M3, Nível 2)

- **Objetivo:** mensagem legível, com link para o PR.
- **Entrada:** `Notification`, `title`.
- **Processamento:** gerar texto de fallback + Block Kit (cabeçalho, título com link, campos Status/Autor/PR/Branches/Revisor, botão "Abrir pull request", contexto).
- **Saída:** `{ text, blocks }`.
- **Regras:** RN-02. Caracteres `&`, `<`, `>` escapados para não quebrar a formatação nem injetar menções.
- **Critérios de aceite:** mensagem contém o número do PR (#N, o "ID" definido em D-06), título, autor, status e link; título com `<script>` aparece como texto.

#### F5. Enviar mensagem ao Slack (M3, Nível 2)

- **Objetivo:** publicar no canal configurado.
- **Entrada:** token, channel ID, mensagem.
- **Processamento:** `chat.postMessage` com retry automático (3 tentativas) para erros transitórios e rate limit.
- **Saída:** outputs `message-ts` e `channel-id`.
- **Regras:** RN-05. Erros do Slack traduzidos para mensagens acionáveis (`not_in_channel`, `channel_not_found`, `invalid_auth`, `missing_scope`, `token_revoked`).
- **Validações:** token com prefixo `xoxb-`; channel ID no formato `C…`/`G…`.
- **Critérios de aceite:**
  - Com token e canal válidos, a mensagem aparece no canal em segundos.
  - Com app fora do canal, o job falha com "convide o app com /invite".
  - Com `fail-on-error=false`, a falha vira aviso e o job passa.

#### F6. Configuração por inputs (M4, Nível 3)

- **Objetivo:** reuso em qualquer projeto com seu próprio Slack e GitHub.
- **Entrada:** inputs da seção 5.1.
- **Processamento:** leitura, normalização (listas, booleanos), validação, valores padrão.
- **Saída:** objeto de configuração.
- **Regras:** RN-04. Sem valores "mágicos" no código.
- **Critérios de aceite:** outro repositório consegue usar a Action só com `uses: MarcosRBjunior/HUB@v1` + secret + variável; input inválido falha **antes** de qualquer chamada externa.

#### F7. Filtro de eventos e rascunhos (M4)

- **Objetivo:** cada projeto escolhe o que quer receber.
- **Entrada:** `notify-on`, `include-drafts`.
- **Critérios de aceite:** `notify-on: merged` só notifica merges; PR draft não notifica com `include-drafts=false`.

#### F8. Disparo manual (M5)

- **Objetivo:** atender `gh workflow run notify-slack` do PDF.
- **Entrada:** `pr_number` (input do `workflow_dispatch`).
- **Processamento:** buscar o PR via `GET /repos/{owner}/{repo}/pulls/{number}` com `github-token`.
- **Saída:** notificação com status `manual`.
- **Critérios de aceite:** `gh workflow run notify-slack.yml -f pr_number=42` envia a mensagem do PR #42; sem número, erro claro; PR inexistente, erro "Não foi possível obter o PR".

#### F9. Modo de registro (dry-run)

- **Objetivo:** executar o Nível 1 isoladamente e permitir testes sem Slack.
- **Critérios de aceite:** com `dry-run: true` nada é enviado, o log mostra a mensagem montada e o job passa.

#### F10. Tratamento de PRs de fork

- **Objetivo:** não quebrar CI de contribuições externas.
- **Critérios de aceite:** PR de fork sem acesso ao secret gera **aviso** e o job passa; PR interno sem token **falha**.

#### F11. Thread por PR (D-10)

- **Objetivo:** reduzir ruído no canal agrupando todos os eventos de um PR numa única conversa.
- **Entrada:** `Notification`, input `thread` (padrão `true`).
- **Processamento:**
  1. Consultar `conversations.history` do canal a partir da data de criação do PR (menos 60 s), com `include_all_metadata=true`, até 10 páginas de 200 mensagens.
  2. Procurar a mensagem principal com metadados `event_type=pr_notification` e `event_payload = { repository, pr_number }`.
  3. Encontrou: publicar resposta compacta (status + quem agiu + link) com `thread_ts`.
  4. Não encontrou: publicar a mensagem completa como principal, gravando os metadados.
- **Saída:** outputs `message-ts` e `thread-ts`.
- **Regras:** a mensagem principal é a mais antiga encontrada; respostas de thread nunca são consideradas principais. O estado fica no próprio Slack: não há banco.
- **Validações / degradação:** sem o escopo `channels:history` (ou `groups:history` em canal privado), a Action emite aviso e publica mensagem avulsa; o job não falha.
- **Permissões:** escopos `chat:write` + `channels:history` (+ `groups:history` se o canal for privado).
- **Critérios de aceite:** abrir, aprovar e fazer merge de um PR resulta em 1 mensagem no canal e 2 respostas na thread; com `thread: false`, 3 mensagens avulsas.

#### F12. Revisão solicitada (v1.2.0)

- **Objetivo:** avisar quando alguém é marcado como revisor, o aviso mais usado no dia a dia de equipes.
- **Entrada:** `pull_request.review_requested`, com `requested_reviewer` (pessoa) ou `requested_team` (time).
- **Saída:** status `review_requested` ("Revisão solicitada"), com o campo "Revisão solicitada a" na mensagem principal e "Revisão solicitada a X por Y" na resposta da thread.
- **Critérios de aceite:** pedir revisão a uma pessoa ou a um time gera a notificação com o nome correto; o status pode ser desligado via `notify-on`.

#### F13. Mensagem principal com status atual (v1.2.0)

- **Objetivo:** ver o estado de cada PR no canal sem abrir as threads.
- **Processamento:** depois de responder na thread, `chat.update` reescreve a mensagem principal com o layout completo e o status do evento atual, preservando os metadados.
- **Regras:** não atualiza em disparo manual (`manual`) nem em review só com comentário (`commented`), que não mudam o estado do PR. Input `update-parent` (padrão `true`).
- **Degradação:** falha no `chat.update` vira aviso; a resposta na thread já foi enviada.
- **Critérios de aceite:** após o merge, a mensagem principal mostra "Merge realizado".

#### F14. Lembrete de PRs parados (v1.2.0)

- **Objetivo:** evitar PRs esquecidos.
- **Entrada:** `mode: stale-reminder`, `stale-days` (padrão 2), `include-drafts`, `reminder-when-empty`.
- **Processamento:** listar PRs abertos (`GET /pulls?state=open`); para os que têm idade ≥ `stale-days` e não são rascunho, consultar revisões (`GET /pulls/{n}/reviews`); é "parado" quem não tem revisão de ninguém além do autor. Ordenar do mais antigo para o mais novo e publicar até 20 itens.
- **Saída:** mensagem avulsa no canal (fora de threads) e output `stale-count`.
- **Agendamento:** workflow `stale-reminder.yml`, dias úteis às 12:00 UTC (09:00 em Brasília), com disparo manual.
- **Critérios de aceite:** PR aberto há 3 dias sem revisão aparece; PR com revisão de outra pessoa não aparece; sem PRs parados, nada é enviado por padrão.

### 2.3 Casos de uso

| UC | Ator | Descrição | Fluxo principal | Fluxos alternativos / exceções |
| --- | --- | --- | --- | --- |
| UC-01 | Autor do PR | Abrir PR e o time ser avisado | Abre PR → workflow dispara → log → Slack | A1: PR é draft → ignorado. E1: token inválido → job falha. E2: fork → aviso. |
| UC-02 | Revisor | Aprovar / pedir alterações | Envia review → workflow → resposta na thread do PR com revisor | A1: review só com comentário → ignorado por padrão. |
| UC-03 | Mantenedor | Fazer merge / fechar PR | Fecha PR → status `merged` ou `closed` → Slack | – |
| UC-04 | Mantenedor | Reenviar notificação | `gh workflow run` com número → Slack | E1: número inexistente → erro. |
| UC-05 | Admin de outro projeto | Adotar a Action | Cria app Slack → secret + variável → copia workflow de exemplo | E1: channel ID errado → falha na validação. |
| UC-06 | Mantenedor da Action | Publicar nova versão | PR → CI verde → merge → tag `v1.x.y` + mover `v1` | E1: `dist/` desatualizado → CI falha. |

---

## 3. Arquitetura

### 3.1 Visão geral

O sistema é uma **GitHub Action do tipo JavaScript**, sem servidor, sem banco e sem frontend próprios. A "infraestrutura" é o runner do GitHub Actions; os serviços externos são a API do GitHub e a Web API do Slack.

```mermaid
flowchart LR
  subgraph GitHub
    PR[Pull request / Review] -- evento --> WF[Workflow do repositório consumidor]
    WF -- uses --> ACT[Action slack-pr-notify<br/>dist/index.mjs em node24]
    ACT -- GET pulls/:n<br/>(só disparo manual) --> GHAPI[(GitHub REST API)]
    ACT -- log + Job Summary --> LOGS[Logs da execução]
  end
  ACT -- chat.postMessage --> SLACK[(Slack Web API)]
  SLACK --> CH[Canal do Slack]
```

Camadas internas:

```mermaid
flowchart TB
  IDX[index.js<br/>adaptador: @actions/core e @actions/github] --> RUN[run.js<br/>orquestração]
  RUN --> CFG[config.js<br/>inputs e validação]
  RUN --> PRM[pull-request.js<br/>status e normalização]
  RUN --> MSG[message.js<br/>Block Kit e escape]
  RUN --> SLK[slack.js<br/>cliente e erros]
```

`run.js` recebe todas as dependências externas por injeção (core, contexto, busca de PR, envio), o que permite testar 100% da lógica sem rede.

### 3.2 Alternativas avaliadas

| Opção | Prós | Contras | Veredito |
| --- | --- | --- | --- |
| **A. JavaScript action (`runs.using: node24`, `dist/` empacotado)** | Execução em ~1 s, sem `npm install` no consumidor; acesso nativo a inputs/outputs/summary; publicável no Marketplace. | Exige build e commit do `dist/`. | **Recomendada** e implementada. |
| B. Workflow com `npm install` + `node notify.js` (literal do PDF) | Igual ao PDF; simples. | Não é reutilizável por outros projetos (falha o Nível 3); instala dependências a cada PR. | Descartada para entrega final; útil só como passo didático do Nível 1. |
| C. Composite action com `curl` | Sem build. | Montar JSON e tratar erros em shell é frágil; difícil testar. | Descartada. |
| D. Docker action | Isolamento total. | Só roda em runners Linux, cold start de vários segundos. | Descartada. |
| E. Slack Incoming Webhook em vez de `chat.postMessage` | Configuração mais simples (uma URL). | Não retorna `ts` (impede threads futuras), canal fixo por URL, PDF pede `chat.postMessage`. | Fora do MVP (D-07). |

### 3.3 Tecnologias e justificativas

| Tecnologia | Por que faz sentido aqui |
| --- | --- |
| Node.js 24 (runtime `node24` do Actions) | O PDF já usa Node (`notify.js`); é o runtime JavaScript suportado atualmente pelo GitHub Actions. |
| `@actions/core` | API oficial para inputs, outputs, logs, mascaramento de secrets e Job Summary. |
| `@actions/github` | Contexto do evento tipado e cliente Octokit que aceita `baseUrl` (GitHub Enterprise Server, Nível 3). |
| `@slack/web-api` | Cliente oficial; o PDF cita `client.chat.postMessage`. Tem retry e tratamento de rate limit embutidos. |
| esbuild | Empacota tudo em um único `dist/index.mjs` em milissegundos; consumidores não precisam instalar nada. |
| `node:test` | Test runner nativo: zero dependências extras, suficiente para o tamanho do projeto. |
| ESLint (flat config) | Padrão de mercado para qualidade de JS. |

### 3.4 Aspectos transversais

| Aspecto | Decisão |
| --- | --- |
| Frontend | Não há. As interfaces são a mensagem do Slack, o log/summary do Actions e o formulário do `workflow_dispatch` (seção 6). |
| Backend | A própria Action, executada sob demanda pelo runner. |
| Banco de dados | Não há (seção 4). |
| APIs | Contrato da Action (inputs/outputs) + APIs consumidas do GitHub e do Slack (seção 5). |
| Autenticação | Slack: Bot Token `xoxb-` em **secret**. GitHub: `GITHUB_TOKEN` automático com permissões mínimas. |
| Autorização | Permissões declaradas no workflow (`contents: read`, `pull-requests: read`) e escopo `chat:write` no app Slack. |
| Armazenamento de arquivos | Não há. |
| Filas / eventos | O próprio sistema de eventos do GitHub cumpre o papel. `concurrency` no workflow evita execuções duplicadas para o mesmo PR + ação. |
| Cache | Não necessário em execução. No CI, cache de npm via `setup-node`. |
| Observabilidade | Log agrupado, Job Summary, outputs (`status`, `message-ts`) e status do job. |
| Logs | `core.info` / `warning` / `setFailed`; token mascarado. Sem dados pessoais além do login público do GitHub. |
| Tratamento de erros | Erros de configuração falham cedo; erros do Slack traduzidos; `fail-on-error` decide entre falhar e avisar. |
| Segurança | Seção 12.13 e riscos de segurança na seção 14. |
| Escalabilidade | Cada evento é uma execução isolada; limite prático é o rate limit do Slack (~1 msg/s por canal), muito acima do volume de PRs de um time. |

---

## 4. Modelo de dados

### 4.1 Banco de dados: não aplicável

Nada no PDF exige persistência: cada execução recebe o evento, envia a mensagem e termina. Criar banco adicionaria infraestrutura, custo e segredos sem requisito que justifique. Por isso **não há schema SQL**.

A decisão D-10 (thread por PR) exige reencontrar a primeira mensagem de cada PR. Isso foi resolvido **sem banco**: a mensagem principal carrega *message metadata* do Slack (`event_type=pr_notification`, `repository`, `pr_number`) e é localizada via `conversations.history`. O próprio canal é a fonte da verdade.

### 4.2 Entidades em memória

**Config** (gerada a partir dos inputs)

| Campo | Tipo | Obrigatório | Valores / padrão |
| --- | --- | --- | --- |
| `slackToken` | string | Sim, se `dryRun=false` (exceto fork) | prefixo `xoxb-` |
| `slackChannelId` | string | Sim, se `dryRun=false` | regex `^[CGD][A-Z0-9]{6,}$` |
| `githubToken` | string | Só para disparo manual | padrão `github.token` |
| `githubApiUrl` | string (URL) | Não | padrão `github.api_url` |
| `title` | string | Não | `Atualização de Pull Request` (cortado em 150 chars no header) |
| `notifyOn` | string[] | Não | subconjunto de `opened, reopened, ready_for_review, closed, merged, approved, changes_requested, commented, manual` |
| `includeDrafts` | boolean | Não | `false` |
| `thread` | boolean | Não | `true` |
| `prNumber` | inteiro > 0 | Só no disparo manual | – |
| `dryRun` | boolean | Não | `false` |
| `failOnError` | boolean | Não | `true` |

**Notification** (modelo de negócio)

| Campo | Tipo | Origem |
| --- | --- | --- |
| `status` | enum (lista acima) | evento + ação |
| `statusLabel` | string pt-BR | tabela de rótulos |
| `eventName` | string | `github.event_name` |
| `actor` | string | `github.actor` |
| `repository` | `owner/repo` | contexto |
| `number` | inteiro | `pull_request.number` |
| `id` | inteiro | `pull_request.id` (só log; não aparece na mensagem, D-06) |
| `title` | string | `pull_request.title` |
| `url` | URL | `pull_request.html_url` |
| `author`, `authorUrl` | string | `pull_request.user` |
| `draft` | boolean | `pull_request.draft` |
| `createdAt` | ISO 8601 | `pull_request.created_at` (limita a busca da thread) |
| `baseRef`, `headRef` | string | branches |
| `isFork` | boolean | `head.repo.full_name != base.repo.full_name` |
| `reviewer`, `reviewUrl` | string? | `review.user`, `review.html_url` |

**SlackMessage**: `{ text: string, blocks: Block[] }`. Mensagem principal: layout completo + `metadata`. Resposta de thread: layout compacto + `thread_ts`.

**ThreadMetadata** (gravado no Slack): `{ event_type: "pr_notification", event_payload: { repository: "owner/repo", pr_number: 42 } }`.

**Integridade:** `Notification` só é criada com PR presente; `Config` é imutável após a validação.

### 4.3 Relacionamento conceitual

```mermaid
erDiagram
  EVENTO_GITHUB ||--o| PULL_REQUEST : "contém (ou é buscado por número)"
  EVENTO_GITHUB ||--o| REVIEW : "contém em pull_request_review"
  PULL_REQUEST ||--|| NOTIFICATION : "normalizado em"
  REVIEW |o--o| NOTIFICATION : "acrescenta revisor"
  CONFIG ||--o{ NOTIFICATION : "filtra e formata"
  NOTIFICATION ||--|| SLACK_MESSAGE : "renderizada como"
  SLACK_MESSAGE }o--|| CANAL_SLACK : "publicada em"
  SLACK_MESSAGE }o--o| SLACK_MESSAGE : "responde na thread de"
```

---

## 5. Interfaces e API

Não há API HTTP própria. A "API" do sistema é o **contrato da Action**, e ela consome duas APIs externas.

### 5.1 Contrato da Action: inputs

| Input | Obrigatório | Padrão | Validação | Descrição |
| --- | --- | --- | --- | --- |
| `slack-token` | Condicional | – | prefixo `xoxb-` | Bot token. **Sempre via secret.** |
| `slack-channel-id` | Condicional | – | `^[CGD][A-Z0-9]{6,}$` | ID do canal (não o nome). |
| `github-token` | Não | `${{ github.token }}` | – | Usado no disparo manual. |
| `github-api-url` | Não | `${{ github.api_url }}` | – | GitHub Enterprise Server. |
| `title` | Não | `Atualização de Pull Request` | – | Cabeçalho da mensagem. |
| `notify-on` | Não | todos exceto `commented` | valores da lista | Filtro de status. |
| `mode` | Não | `notify` | `notify` ou `stale-reminder` | Tipo de execução (F14). |
| `include-drafts` | Não | `false` | booleano | Notificar rascunhos. |
| `thread` | Não | `true` | booleano | Agrupar eventos do PR numa thread (D-10). |
| `update-parent` | Não | `true` | booleano | Atualizar a mensagem principal com o status atual (F13). |
| `stale-days` | Não | `2` | inteiro ≥ 0 | Idade mínima no lembrete (F14). |
| `reminder-when-empty` | Não | `false` | booleano | Enviar lembrete mesmo sem PR parado (F14). |
| `pr-number` | Condicional | – | inteiro > 0 | Obrigatório em `workflow_dispatch`. |
| `dry-run` | Não | `false` | booleano | Só registra (Nível 1). |
| `fail-on-error` | Não | `true` | booleano | Falhar o job em erro de envio. |

### 5.2 Contrato da Action: outputs

| Output | Descrição |
| --- | --- |
| `status` | Status resolvido; vazio se o evento foi ignorado. |
| `message-ts` | ID (`ts`) da mensagem no Slack. |
| `channel-id` | Canal onde a mensagem foi publicada. |
| `thread-ts` | `ts` da mensagem principal (thread) do PR. |
| `stale-count` | Quantidade de PRs parados (modo `stale-reminder`). |

### 5.3 Resultados da execução

| Situação | Resultado do job | Mensagem |
| --- | --- | --- |
| Enviado como mensagem principal | sucesso | `Mensagem enviada ao canal … (ts …)` |
| Enviado na thread | sucesso | `Resposta enviada na thread … (ts …)` |
| Sem escopo de histórico | sucesso com **aviso** | pede `channels:history`; envia mensagem avulsa |
| Evento irrelevante / filtrado / draft | sucesso | "Nada a fazer" / "ignorada" |
| `dry-run` | sucesso | mensagem completa no log |
| Config inválida | **falha** | qual input e por quê |
| Disparo manual sem número | **falha** | pedir `pr-number` |
| Fork sem secret | sucesso com **aviso** | explica limitação de forks |
| Repositório interno sem token | **falha** | `slack-token` vazio |
| Erro do Slack | falha (ou aviso com `fail-on-error=false`) | erro traduzido |

### 5.4 APIs externas consumidas

**GitHub REST: obter pull request** (somente no disparo manual)

| Item | Valor |
| --- | --- |
| Método / rota | `GET {github-api-url}/repos/{owner}/{repo}/pulls/{pull_number}` |
| Autenticação | `Authorization: Bearer {github-token}`; permissão `pull-requests: read` |
| Resposta | 200 com objeto PR |
| Erros | 401/403 (token/permissão), 404 (PR inexistente ou repositório privado sem acesso), 5xx |

**GitHub REST: listar PRs abertos e revisões** (lembrete, F14)

| Item | Valor |
| --- | --- |
| Rotas | `GET /repos/{owner}/{repo}/pulls?state=open` e `GET /repos/{owner}/{repo}/pulls/{n}/reviews` (paginadas) |
| Autenticação | `github-token` com `pull-requests: read` |

**Slack Web API: `chat.update`** (status atual na mensagem principal, F13)

| Item | Valor |
| --- | --- |
| Método / rota | `POST https://slack.com/api/chat.update` |
| Autenticação | `Bearer xoxb-…`, escopo `chat:write` |
| Body | `{ channel, ts, text, blocks, metadata }` |
| Erros | `message_not_found`, `cant_update_message` (viram aviso) |

**Slack Web API: `conversations.history`** (busca da thread, D-10)

| Item | Valor |
| --- | --- |
| Método / rota | `GET https://slack.com/api/conversations.history` |
| Autenticação | `Bearer xoxb-…`, escopo `channels:history` (público) ou `groups:history` (privado) |
| Parâmetros | `channel`, `oldest` (criação do PR − 60 s), `limit=200`, `cursor`, `include_all_metadata=true` |
| Resposta | `{ ok, messages[], response_metadata.next_cursor }` |
| Erros | `missing_scope` (vira aviso e mensagem avulsa), `not_in_channel`, `channel_not_found`, `ratelimited` |

**Slack Web API: `chat.postMessage`**

| Item | Valor |
| --- | --- |
| Método / rota | `POST https://slack.com/api/chat.postMessage` |
| Autenticação | `Authorization: Bearer xoxb-…`, escopo `chat:write` |
| Body | `{ channel, text, blocks, unfurl_links: false, metadata? , thread_ts? }` |
| Resposta | HTTP 200 com `{ ok: true, ts, channel }` |
| Erros (`ok: false`) | `invalid_auth`, `not_authed`, `token_revoked`, `channel_not_found`, `not_in_channel`, `missing_scope`, `ratelimited` (HTTP 429 + `Retry-After`), `invalid_blocks` |

Versionamento do contrato: SemVer nas tags da Action (`v1`, `v1.2.0`). Remover ou renomear input/output é **breaking change** e exige `v2`.

---

## 6. Interfaces de usuário

Não há telas web nem rotas de frontend. As interfaces com que pessoas interagem são estas:

### 6.1 Mensagem no Slack

- **Objetivo:** avisar o time sobre o PR com contexto suficiente para agir.
- **Quem vê:** membros do canal configurado.
- **Componentes da mensagem principal:** header (título configurável) → título do PR com link → campos (Status com emoji, Autor, PR #número, Branches, Revisor quando houver) → botão "Abrir pull request" → contexto (repositório, evento, ator, "rascunho").
- **Respostas na thread (D-10):** uma linha com emoji + status + quem agiu (revisor ou ator) e uma linha de contexto com link `#número` e evento.
- **Ações:** abrir o PR, abrir perfil do autor, abrir a revisão, abrir a thread para ver o histórico do PR.
- **Fallback:** campo `text` legível em notificações push e clientes sem Block Kit.
- **Erro / vazio:** não se aplica (a mensagem só existe se o envio deu certo).

Exemplo do layout:

```
┌──────────────────────────────────────────────┐
│ Atualização de Pull Request                  │
│ Adiciona validação de CPF          (link)    │
│ Status: ✅ Aprovado     Autor: octocat        │
│ PR: #42               Branches: feat → main   │
│ Revisor: revisora                            │
│ [ Abrir pull request ]                       │
│ octo-org/octo-repo • evento pull_request_review • por revisora │
└──────────────────────────────────────────────┘
   └─ 2 respostas
      ✅ Aprovado por revisora          (#42 • pull_request_review)
      💜 Merge realizado por octocat    (#42 • pull_request)
```

### 6.2 Log e Job Summary no GitHub Actions

- **Objetivo:** Nível 1, verificar o funcionamento.
- **Quem vê:** quem tem acesso de leitura às Actions do repositório.
- **Conteúdo:** grupo "Pull request #N" com todos os campos; tabela no Summary; resultado do envio; avisos e erros traduzidos.

### 6.3 Formulário de disparo manual (`workflow_dispatch`)

- **Objetivo:** reenviar uma notificação.
- **Quem acessa:** usuários com permissão de escrita no repositório.
- **Campos:** `pr_number` (número, obrigatório).
- **Via CLI:** `gh workflow run notify-slack.yml -f pr_number=42`.

### 6.4 Configuração no repositório consumidor

- Settings → Secrets and variables → Actions: secret `SLACK_BOT_TOKEN`, variável `SLACK_CHANNEL_ID`.
- Arquivo `.github/workflows/notify-slack.yml` copiado de `examples/consumer-workflow.yml`.

### 6.5 Estrutura de rotas do frontend

Não aplicável: não existe aplicação web.

---

## 7. Perfis e permissões

| Perfil | Descrição | Origem |
| --- | --- | --- |
| Autor do PR | Abre/atualiza PRs; dispara eventos. | PDF ("quem criou") |
| Revisor | Aprova ou pede alterações. | PDF ("aprovado/rejeitado") |
| Mantenedor do repositório consumidor | Configura secret, variável e workflow; faz merge; dispara manualmente. | PDF (p.6, configurar o repositório) |
| Membro do canal Slack | Recebe as mensagens. | PDF (canal do Slack) |
| Admin do workspace Slack | Cria/instala o app e gera o token. | **Hipótese arquitetural**: necessário para obter o `xoxb-`, mas pode ser a mesma pessoa do mantenedor. |
| Mantenedor da Action | Evolui e publica versões da Action. | **Hipótese arquitetural**: separado apenas se a Action for distribuída a terceiros. |
| Contribuidor externo (fork) | Abre PRs a partir de fork. | Implícito (repositório público) |

| Funcionalidade | Autor | Revisor | Mantenedor consumidor | Membro Slack | Admin Slack (hip.) | Mantenedor Action (hip.) | Contribuidor fork |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Disparar notificação ao abrir/fechar PR | Sim (indireto) | – | Sim | – | – | – | Parcial: só log, sem Slack (D-09) |
| Disparar notificação de revisão | – | Sim (indireto) | Sim | – | – | – | – |
| Disparo manual (`workflow_dispatch`) | Só com escrita | Só com escrita | Sim | – | – | – | Não |
| Ver log/summary | Sim (repo público) | Sim | Sim | – | – | – | Sim (repo público) |
| Ver mensagem no Slack | Se membro | Se membro | Se membro | Sim | Sim | – | Não |
| Configurar secret/variável | Não | Não | Sim (admin) | Não | – | – | Não |
| Criar app e token Slack | Não | Não | Hipótese | Não | Sim | – | Não |
| Publicar versão da Action | Não | Não | Não | Não | Não | Sim | Não |

---

## 8. Fluxos

### 8.1 Fluxo principal: PR aberto

1. **Quem inicia:** autor do PR.
2. **O que acontece:** GitHub emite `pull_request.opened`; o workflow do repositório executa a Action.
3. **Dados:** payload do evento, `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`.
4. **Validações:** inputs; status em `notify-on`; draft; presença do token.
5. **Serviços:** GitHub Actions runner, Slack Web API.
6. **Sucesso:** log + summary + mensagem no canal; outputs preenchidos.
7. **Erro:** config inválida → falha cedo; Slack recusa → falha (ou aviso) com causa traduzida.

```mermaid
sequenceDiagram
  actor Autor
  participant GH as GitHub
  participant R as Runner (workflow)
  participant A as Action
  participant S as Slack API
  Autor->>GH: Abre pull request
  GH->>R: Evento pull_request.opened
  R->>A: Executa com inputs
  A->>A: Valida config, resolve status, normaliza PR
  A->>R: Log + Job Summary (Nível 1)
  A->>S: chat.postMessage (Nível 2)
  alt ok
    S-->>A: ok, ts
    A->>R: outputs status, message-ts
  else erro
    S-->>A: ok=false, error
    A->>R: setFailed / warning com mensagem traduzida
  end
```

### 8.2 Decisão interna da Action

```mermaid
flowchart TD
  start([Início]) --> cfg{Inputs válidos?}
  cfg -- não --> fail1[[Falha: input inválido]]
  cfg -- sim --> st{Evento mapeia para status?}
  st -- não --> ok0([Fim: nada a fazer])
  st -- sim --> flt{Status em notify-on?}
  flt -- não --> ok1([Fim: filtrado])
  flt -- sim --> pr{PR no payload?}
  pr -- não --> num{pr-number informado?}
  num -- não --> fail2[[Falha: informe pr-number]]
  num -- sim --> api[Buscar PR na API do GitHub]
  api -- erro --> fail3[[Falha: PR não obtido]]
  api -- ok --> draft
  pr -- sim --> draft{Draft e include-drafts=false?}
  draft -- sim --> ok2([Fim: rascunho ignorado])
  draft -- não --> log[Log + Job Summary]
  log --> dry{dry-run?}
  dry -- sim --> ok3([Fim: só registro])
  dry -- não --> tok{Token presente?}
  tok -- não, fork --> warn([Aviso: fork sem secret])
  tok -- não, interno --> fail4[[Falha: token ausente]]
  tok -- sim --> send[chat.postMessage]
  send -- ok --> done([Fim: enviado])
  send -- erro --> foe{fail-on-error?}
  foe -- sim --> fail5[[Falha: erro do Slack]]
  foe -- não --> warn2([Aviso: erro do Slack])
```

### 8.3 Revisão (aprovado / alterações solicitadas)

1. Revisor envia review → evento `pull_request_review.submitted`.
2. Estado `approved` → status `approved`; `changes_requested` → `changes_requested`; `commented` → ignorado por padrão.
3. A Action localiza a mensagem principal do PR e publica a resposta **na thread**, com o revisor e o link da revisão.
4. Erros iguais ao fluxo 8.1.

```mermaid
sequenceDiagram
  participant A as Action
  participant S as Slack API
  A->>S: conversations.history(oldest = criação do PR, include_all_metadata)
  alt mensagem principal encontrada
    S-->>A: ts da mensagem com metadata pr_notification
    A->>S: chat.postMessage(thread_ts, resposta compacta)
  else não encontrada
    S-->>A: nenhuma correspondência
    A->>S: chat.postMessage(mensagem completa + metadata)
  else sem escopo de histórico
    S-->>A: missing_scope
    A->>A: aviso no log
    A->>S: chat.postMessage(mensagem completa)
  end
```

### 8.4 Fechamento

1. Mantenedor faz merge ou fecha → `pull_request.closed`.
2. `merged=true` → "Merge realizado"; senão "Fechado sem merge".

### 8.5 Disparo manual

```mermaid
sequenceDiagram
  actor M as Mantenedor
  participant GH as GitHub
  participant A as Action
  participant API as GitHub REST
  participant S as Slack
  M->>GH: gh workflow run notify-slack.yml -f pr_number=42
  GH->>A: workflow_dispatch (pr-number=42)
  A->>API: GET /repos/o/r/pulls/42
  API-->>A: 200 PR
  A->>S: chat.postMessage (status manual)
  S-->>A: ok
```

Erro: 404 → "Não foi possível obter o PR #42"; sem número → "Informe o input pr-number".

### 8.6 Adoção por outro projeto (Nível 3)

1. Admin Slack cria app, adiciona escopos `chat:write` e `channels:history` (mais `groups:history` se o canal for privado), instala no workspace e copia o Bot Token.
2. Convida o app no canal (`/invite @app`) e copia o ID do canal.
3. Mantenedor cria secret `SLACK_BOT_TOKEN` e variável `SLACK_CHANNEL_ID`.
4. Copia `examples/consumer-workflow.yml` e ajusta `title` / `notify-on`.
5. Abre um PR de teste. Sucesso: mensagem no canal. Erro: mensagem traduzida no log orienta a correção.

### 8.7 Ciclo de vida do PR (do ponto de vista das notificações)

```mermaid
stateDiagram-v2
  [*] --> Rascunho: opened (draft)
  [*] --> Aberto: opened
  Rascunho --> Aberto: ready_for_review
  Aberto --> Aprovado: review approved
  Aberto --> AlteracoesSolicitadas: review changes_requested
  AlteracoesSolicitadas --> Aprovado: nova review approved
  Aprovado --> Mergeado: closed (merged)
  Aberto --> Fechado: closed (sem merge)
  AlteracoesSolicitadas --> Fechado: closed (sem merge)
  Fechado --> Aberto: reopened
  Mergeado --> [*]
```

### 8.8 Release da Action

1. PR com mudança → CI (lint, testes, cobertura, build, verificação do `dist/`, self-test em dry-run).
2. Merge na `main`.
3. Tag `v1.x.y` + mover tag `v1` + GitHub Release com changelog.
4. Erro: `dist/` desatualizado bloqueia o merge.

---

## 9. Backlog

Formato pronto para Jira / Linear / GitHub Issues. IDs estáveis para referência.

### E1 – Fundação do projeto

**US-1.1** Como mantenedor da Action, quero um repositório estruturado para desenvolver com qualidade.
- Tarefas: `package.json` ESM; ESLint; `node:test`; esbuild gerando `dist/index.mjs`; `.gitignore`, `.env.example`; README.
- Aceite: `npm run check` passa do zero após `npm ci`.
- Dependências: nenhuma.

**US-1.2** Como mantenedor, quero CI em todo PR.
- Tarefas: `ci.yml` com lint, testes com cobertura, build, verificação do `dist/`, self-test dry-run; Dependabot para npm e actions.
- Aceite: PR com `dist/` desatualizado falha; PR válido passa.
- Dependências: US-1.1.

### E2 – Nível 1: registrar informações do PR

**US-2.1** Como mantenedor, quero que a Action registre as informações do PR quando ele é criado.
- Tarefas: `resolveStatus`; `toNotification`; log agrupado; Job Summary; output `status`.
- Aceite: ao abrir PR, log exibe número, ID, título, autor, status e link.
- Dependências: E1.

**US-2.2** Como mantenedor, quero rodar só o registro (sem Slack).
- Tarefas: input `dry-run`; ativação automática quando o secret não existe no workflow do próprio repositório.
- Aceite: com `dry-run: true` nada é enviado e o job passa.

### E3 – Nível 2: notificar o Slack

**US-3.1** Como membro do time, quero receber no Slack uma mensagem com link do PR.
- Tarefas: `buildMessage` (Block Kit + fallback); `escapeSlack`; `postMessage` com retry; outputs `message-ts`, `channel-id`.
- Aceite: mensagem chega com ID, título, autor, status e link.
- Dependências: E2.

**US-3.2** Como membro do time, quero saber quando um PR foi aprovado, teve alterações pedidas, foi mergeado ou fechado.
- Tarefas: gatilho `pull_request_review`; distinção merged × closed; revisor na mensagem.
- Aceite: os 4 cenários geram rótulos corretos.
- Dependências: US-3.1; **D-01**, **D-04**.

**US-3.3** Como mantenedor, quero erros do Slack explicados.
- Tarefas: tradução de códigos; `fail-on-error`.
- Aceite: `not_in_channel` orienta `/invite`.

### E4 – Nível 3: configuração e reuso

**US-4.1** Como admin de outro projeto, quero usar a Action com meu Slack.
- Tarefas: inputs da seção 5.1; validação; `action.yml` com `branding`; exemplo de workflow consumidor.
- Aceite: repositório externo usa `uses: MarcosRBjunior/HUB@v1` só com secret + variável.
- Dependências: E3; **D-02**, **D-03**.

**US-4.2** Como admin de projeto em GitHub Enterprise Server, quero apontar para minha instância.
- Tarefas: `github-api-url`.
- Aceite: busca de PR usa a URL informada.
- Dependências: **D-08**.

**US-4.3** Como admin, quero escolher quais eventos geram mensagem e se drafts entram.
- Tarefas: `notify-on`, `include-drafts`.

**US-4.4** Como contribuidor externo, não quero que meu PR de fork quebre.
- Tarefas: detecção de fork; aviso em vez de falha.
- Dependências: **D-09**.

### E5 – Disparo manual

**US-5.1** Como mantenedor, quero reenviar a notificação de um PR via `gh workflow run`.
- Tarefas: `workflow_dispatch` com `pr_number`; busca do PR via API.
- Aceite: `gh workflow run notify-slack.yml -f pr_number=42` envia a mensagem.
- Dependências: E3; **D-05**.

### E6 – Distribuição

**US-6.1** Como consumidor, quero versões estáveis.
- Tarefas: tags SemVer + tag móvel `v1`; GitHub Release; changelog.
- Dependências: **D-12**.

**US-6.2** (Opcional) Publicar no GitHub Marketplace.
- Dependências: **D-12**, **D-15**.

### E7 – Evoluções (pós-MVP, dependem de decisão)

- ~~US-7.1 Thread por PR (**D-10**)~~: **implementado** na v1.1.0 (F11).
- US-7.2 Template de mensagem customizável e idioma (**D-11**).
- ~~US-7.6 Aviso de revisão solicitada~~: **implementado** na v1.2.0 (F12).
- ~~US-7.7 Status atual na mensagem principal~~: **implementado** na v1.2.0 (F13).
- ~~US-7.8 Lembrete diário de PRs parados~~: **implementado** na v1.2.0 (F14).
- US-7.3 Roteamento de canal por evento/branch (**D-13**).
- US-7.4 Menção a usuários do Slack (mapa GitHub → Slack) (**D-11**).
- US-7.5 Suporte a Incoming Webhook (**D-07**).

---

## 10. MVP

| Item | Classificação | Justificativa |
| --- | --- | --- |
| Gatilho em PR aberto + log (F1–F3) | **Essencial** | Nível 1 do PDF. |
| Mensagem no Slack com link, ID, título, autor, status (F4–F5) | **Essencial** | Nível 2 + p.5. |
| Gatilho em PR fechado, distinguindo merge (F1) | **Essencial** | `closed` está no YAML do PDF; a distinção evita mensagem enganosa. |
| Aprovado / alterações solicitadas via `pull_request_review` | **Essencial** | Pedido explícito do PDF; só a forma técnica muda (D-01). |
| Inputs de configuração (F6) | **Essencial** | Nível 3. |
| Disparo manual (F8) | **Essencial** | p.6 do PDF. |
| `github-api-url` (GHES) | **Essencial (provisório)** | Interpretação mais segura de "própria instância git" (D-08). |
| Tratamento de fork (F10) | **Essencial** | Sem ele, PRs externos falham em repositório público. |
| `dry-run`, `notify-on`, `include-drafts`, `fail-on-error` | Importante | Não pedidos, mas baixo custo e melhoram o reuso do Nível 3. Já implementados. |
| CI + verificação de `dist/` | Importante | Garante que o que é consumido corresponde ao código. |
| Publicação no Marketplace | Pode entrar depois | Não pedido; depende de D-12. |
| Thread por PR | **Essencial** (decidido em D-10) | Implementado na v1.1.0 sem banco, via metadados do Slack. |
| Status atual na mensagem principal | Importante (v1.2.0) | Complementa a thread (F13). |
| Revisão solicitada | Importante (v1.2.0) | F12. |
| Lembrete de PRs parados | Importante (v1.2.0) | F14. |
| CodeQL, release automático, README em inglês, CHANGELOG | Importante (v1.2.0) | Qualidade e apresentação do projeto. |
| Template e idioma customizáveis, menções | Melhoria futura, depende de decisão | D-11. |
| Roteamento por canal | Melhoria futura, depende de decisão | D-13. |
| Webhook em vez de bot token | Depende de decisão | D-07. |

**Status atual:** todos os itens marcados como Essencial e Importante estão implementados neste repositório.

---

## 11. Estrutura do repositório

```
HUB/
├── action.yml                      # Metadados da Action (inputs, outputs, runtime node24)
├── dist/
│   └── index.mjs                   # Bundle gerado pelo esbuild (commitado; é o que o runner executa)
├── src/
│   ├── index.js                    # Adaptador: liga @actions/core e @actions/github ao run()
│   ├── run.js                      # Orquestração (dependências injetadas)
│   ├── config.js                   # Leitura e validação de inputs
│   ├── pull-request.js             # Status de negócio e normalização do PR
│   ├── message.js                  # Block Kit, fallback e escape
│   ├── slack.js                    # Cliente Slack e tradução de erros
│   └── reminder.js                 # Lembrete de PRs parados (modo stale-reminder)
├── tests/
│   ├── fixtures/                   # Payloads reais simplificados de eventos
│   ├── helpers.js                  # Fakes de core/contexto
│   └── *.test.js                   # Testes unitários e de integração da orquestração
├── scripts/
│   ├── build.mjs                   # Build do dist/
│   └── run-local.mjs               # Executa a Action localmente com um payload
├── examples/
│   └── consumer-workflow.yml       # Workflow pronto para outros projetos
├── docs/
│   └── ESPECIFICACAO_TECNICA.md    # Este documento
├── .github/
│   ├── workflows/
│   │   ├── notify-slack.yml        # Uso da Action no próprio repositório
│   │   ├── stale-reminder.yml      # Lembrete agendado de PRs parados
│   │   ├── ci.yml                  # Lint, testes, build, self-test
│   │   ├── codeql.yml              # Análise de segurança
│   │   └── release.yml             # Release automático a partir de tags
│   └── dependabot.yml
├── eslint.config.js
├── package.json / package-lock.json
├── .env.example                    # Variáveis para execução local
├── .gitignore
├── CHANGELOG.md                    # Histórico de versões (fonte das notas de release)
├── LICENSE
├── README.md                       # Documentação em português
└── README.en.md                    # Documentação em inglês
```

Não há `frontend/`, `backend/`, `database/`, `infrastructure/` nem `docker-compose.yml` porque a arquitetura não tem esses componentes (seção 3).

---

## 12. Padrões de desenvolvimento

1. **Código:** JavaScript ESM, Node 24, ESLint `recommended`. Funções puras sempre que possível; I/O só em `index.js` e `slack.js`.
2. **Organização:** um módulo por responsabilidade (seção 11); dependências externas injetadas em `run()`.
3. **Nomenclatura:** arquivos em `kebab-case.js`; funções em `camelCase`; inputs/outputs em `kebab-case`; status em `snake_case` (iguais aos do GitHub).
4. **Erros:** classes próprias (`ConfigError`, `SlackError`) com mensagens em pt-BR que dizem **o que fazer**. Nenhum `throw` vaza sem ser convertido em `setFailed`/`warning`.
5. **Validação:** toda entrada validada em `config.js` antes de qualquer chamada externa.
6. **Logs:** `info` para fluxo, `warning` para degradação, `setFailed` para erro. Nunca logar tokens (`setSecret`).
7. **Testes:** todo comportamento novo vem com teste em `tests/`; cobertura mínima de 90% de linhas.
8. **Documentação:** README para uso; este documento para decisões; JSDoc nos módulos.
9. **Versionamento da API (contrato):** SemVer; tag móvel `vMAJOR`; breaking change = novo major.
10. **Git workflow:** GitHub Flow (branch curta a partir de `main` → PR → CI verde → merge squash). Conventional Commits (`feat:`, `fix:`, `docs:`, `chore:`, `test:`, `ci:`).
11. **Variáveis de ambiente:** a Action lê só inputs; `.env` só para `npm run local` e nunca commitado (`.env.example` documenta).
12. **Secrets:** `SLACK_BOT_TOKEN` como **secret** do repositório ou organização; `SLACK_CHANNEL_ID` como **variable** (não é segredo). Rotação: regenerar o token no app Slack e atualizar o secret.
13. **Segurança:** permissões mínimas no workflow; nunca usar `pull_request_target` com checkout do código do PR; escape de mrkdwn; actions de terceiros fixadas em versão (idealmente SHA); Dependabot ativo.
14. **CI/CD:** `ci.yml` em push/PR; release manual por tag (seção 8.8).

---

## 13. Estratégia de testes

| Tipo | O que cobre | Ferramenta | Estado |
| --- | --- | --- | --- |
| Unitário | `config`, `pull-request`, `message`, `slack` | `node:test` | Implementado |
| Integração (orquestração) | `run()` com core, contexto, API e Slack falsos | `node:test` | Implementado |
| Contrato | Inputs/outputs do `action.yml` batem com o código | revisão + self-test no CI | Parcial (self-test) |
| E2E | PR real em repositório de teste → mensagem em workspace Slack de teste | workflow em repo sandbox | Pendente (requer workspace de teste) |
| Permissões | Fork sem secret; token sem escopo; app fora do canal | unitário + E2E | Unitário implementado |
| Regras de negócio | Mapeamento evento → status; filtros; draft | unitário | Implementado |
| Segurança | Escape de `<`, `>`, `&`; token mascarado; `npm audit` | unitário + CI | Implementado (audit via Dependabot) |
| Performance | Tempo de execução < 5 s; respeito a rate limit | observação no Actions; retry do cliente | Não crítico |

**Casos críticos obrigatórios** (todos cobertos em `tests/`):

1. PR aberto gera mensagem com ID, título, autor, status e link.
2. `closed` com e sem merge geram status diferentes.
3. Review `approved` / `changes_requested` geram status corretos e mostram o revisor.
4. `synchronize` e outros eventos não geram mensagem nem falha.
5. `notify-on` filtra corretamente; valor inválido é rejeitado.
6. Draft ignorado por padrão.
7. `workflow_dispatch` sem `pr-number` falha com mensagem clara; com número, busca o PR.
8. Fork sem token → aviso, não falha.
9. Token interno ausente → falha.
10. Erro do Slack → falha ou aviso conforme `fail-on-error`, com mensagem traduzida.
11. Canal com `#nome` em vez de ID → falha de validação.
12. Título com `<`, `>`, `&` é escapado.
13. Token é registrado como secret (mascarado).
14. Primeira notificação do PR grava metadados; a seguinte responde na thread certa (repositório e número batem).
15. Histórico com várias páginas: a busca segue o cursor e fica com a mensagem mais antiga.
16. Sem `channels:history`: aviso e mensagem avulsa, sem falhar o job.
17. `thread: false` não consulta o histórico.
18. A mensagem não exibe o ID interno do PR (D-06).

Comandos: `npm test`, `npm run test:coverage`, `npm run local` (dry-run local com fixture).

---

## 14. Riscos

### Riscos técnicos

| Risco | Impacto | Prob. | Mitigação |
| --- | --- | --- | --- |
| Seguir o YAML do PDF literalmente (`approved`/`rejected`) | Workflow inválido ou eventos nunca disparam | Alta | Uso de `pull_request_review` (D-01). |
| `dist/` desatualizado em relação a `src/` | Consumidores rodam código antigo | Média | Verificação no CI. |
| Runtime Node descontinuado pelo GitHub | Action para de rodar | Média (a cada ~2 anos) | Dependabot + acompanhar changelog do Actions; trocar `runs.using`. |
| Mudança no Block Kit / API do Slack | Mensagem rejeitada (`invalid_blocks`) | Baixa | Fallback `text`; teste E2E periódico. |

### Riscos de negócio

| Risco | Impacto | Prob. | Mitigação |
| --- | --- | --- | --- |
| Ruído no canal (muitos eventos) | Time passa a ignorar o canal | Média | `notify-on`, drafts ignorados, `commented` desligado. Futuro: threads (D-10). |
| Interpretação diferente de "rejeitado" | Mensagens não atendem à expectativa | Média | D-01/D-04. |
| Escopo do Nível 3 ("instância git") mal entendido | Retrabalho | Média | D-08. |

### Riscos de segurança

| Risco | Impacto | Prob. | Mitigação |
| --- | --- | --- | --- |
| Vazamento do token do Slack em log ou código | Envio de mensagens por terceiros | Baixa | Secret + `setSecret`; nunca em `.env` commitado. |
| Uso de `pull_request_target` para contornar forks | Execução de código não confiável com secrets | Média se alguém "consertar" forks assim | Documentado como proibido; Action não precisa de checkout do código do PR. |
| Injeção de formatação/menções (`<!channel>`) via título do PR | Spam/abuso no canal | Média em repositório público | `escapeSlack` em todo texto vindo do GitHub. |
| Supply chain (dependências npm / actions de terceiros) | Código malicioso no runner | Baixa | Dependabot, poucas dependências, lockfile, versões fixadas. |
| Token com escopos demais | Dano maior se vazar | Média | Documentar escopo único `chat:write`. |

### Riscos de integração

| Risco | Impacto | Prob. | Mitigação |
| --- | --- | --- | --- |
| App não convidado ao canal | Nenhuma mensagem | Alta na adoção | Erro traduzido com instrução `/invite`. |
| Escopo `channels:history` ausente | Mensagens avulsas em vez de thread | Média | Aviso explícito no log; documentado no README. |
| Thread não encontrada (PR antigo com muitas mensagens no canal após sua criação, além de 10 páginas) | Nova mensagem principal para o mesmo PR | Baixa | Busca limitada à data de criação do PR; limite de páginas ajustável no código. |
| Dois eventos do mesmo PR quase simultâneos sem thread ainda criada | Duas mensagens principais | Baixa | `concurrency` por PR no workflow reduz; a busca sempre escolhe a mais antiga. |
| Channel ID confundido com nome | Falha | Alta na adoção | Validação por regex com mensagem explicativa. |
| GHES com versão antiga sem `node24` | Action não roda | Média | Documentar requisito; D-08. |
| Rate limit do Slack em rajadas | Mensagem atrasada/perdida | Baixa | Retry do `@slack/web-api` respeitando `Retry-After`. |

### Riscos de escalabilidade

| Risco | Impacto | Prob. | Mitigação |
| --- | --- | --- | --- |
| Consumo de minutos do Actions em repositórios privados muito ativos | Custo | Baixa (execução ~5–10 s) | `timeout-minutes: 5`; filtros de evento no `on:`. |
| Muitos repositórios usando o mesmo token | Rate limit compartilhado | Baixa | Um app/token por organização ou por time. |

---

## 15. Decisões necessárias

Cada item traz: **dúvida → por que importa → opções → impacto → recomendação**. Onde o código já adota um padrão, isso é indicado.

### D-01 – Como tratar "approved" e "rejected"

> **Decidido (c):** aprovado = review `approved`; "rejeitado" = review `changes_requested` **e** fechado sem merge.

- **Dúvida:** o PDF lista `approved` e `rejected` como tipos de `pull_request`, que não existem.
- **Por que importa:** sem correção o workflow não dispara para aprovação/reprovação.
- **Opções:** (a) `pull_request_review` com estados `approved` e `changes_requested`; (b) interpretar "rejeitado" como "fechado sem merge"; (c) ambos.
- **Impacto:** (a) reflete o processo de revisão; (b) não exige segundo gatilho mas perde aprovação; (c) mais completo, mais mensagens.
- **Recomendação / padrão adotado:** (c). Aprovado = review `approved`; alterações solicitadas = review `changes_requested`; fechado sem merge = `closed`. Confirmar a expectativa de "rejeitado".

### D-02 – Onde fica o `action.yml`

> **Decidido (a):** Action na raiz; workflow em `.github/workflows/notify-slack.yml`.

- **Dúvida:** o PDF manda criá-lo em `.github/workflows`.
- **Por que importa:** ali ele seria lido como workflow, não como Action reutilizável (Nível 3).
- **Opções:** (a) Action na raiz + workflow em `.github/workflows/notify-slack.yml`; (b) só workflow, sem Action.
- **Recomendação / padrão adotado:** (a). O workflow mantém o nome do PDF ("Notify Slack Channel on Pull Request Updates").

### D-03 – Empacotamento (`npm install` + `node notify.js` × JavaScript action)

> **Decidido:** JavaScript action (`node24`) com `dist/` commitado.

- **Por que importa:** o formato do PDF não funciona em outros repositórios.
- **Opções:** JavaScript action com `dist/` (A); composite (C); Docker (D) (ver 3.2).
- **Recomendação / padrão adotado:** JavaScript action com `dist/` commitado. O arquivo `notify.js` do PDF corresponde aos módulos em `src/`.

### D-04 – Quais eventos notificar

> **Decidido (b):** aberto, reaberto, pronto para revisão, merge, fechado sem merge, aprovado e alterações solicitadas; drafts e reviews só com comentário desligados por padrão.

- **Dúvida:** o PDF cita aberto, fechado, aprovado e rejeitado. Não cita reabertura, draft, pronto para revisão, comentários de review nem novos commits.
- **Opções:** (a) só os quatro do PDF; (b) os quatro + `reopened` + `ready_for_review`, drafts ignorados, comentários desligados; (c) tudo.
- **Impacto:** (a) perde casos óbvios (draft que ficou pronto); (c) gera ruído.
- **Recomendação / padrão adotado:** (b), ajustável por `notify-on` e `include-drafts`.

### D-05 – Disparo manual

> **Decidido (a):** `workflow_dispatch` com `pr_number`.

- **Dúvida:** `gh workflow run notify-slack` não diz qual PR nem existe `workflow_dispatch` no YAML.
- **Opções:** (a) `workflow_dispatch` com `pr_number`; (b) notificar todos os PRs abertos; (c) remover o requisito.
- **Recomendação / padrão adotado:** (a). Comando: `gh workflow run notify-slack.yml -f pr_number=<n>`.

### D-06 – Origem dos dados do PR e significado de "ID"

> **Decidido (a):** dados vêm do evento; "ID" = número do PR (#N). O `id` interno não aparece mais na mensagem (fica só no log).

- **Dúvida:** o PDF pede `GITHUB_PR_ID/TITLE/AUTHOR` como variáveis do repositório e não define "ID".
- **Opções:** (a) ler do payload do evento; (b) variáveis fixas (incorreto).
- **Recomendação / padrão adotado:** (a). A mensagem mostra **número** (#42, usado pelas pessoas) **e** o `id` numérico, cobrindo as duas leituras. Confirmar se o `id` interno é desejado.

### D-07 – Autenticação no Slack

> **Decidido (a):** Bot Token `xoxb-` com `chat.postMessage`. Webhook fica como evolução sob demanda.

- **Dúvida:** "token do canal" não existe.
- **Opções:** (a) Bot Token `xoxb-` + `chat.postMessage` (citado no PDF); (b) Incoming Webhook; (c) suportar os dois.
- **Impacto:** (a) permite threads e múltiplos canais; (b) mais simples, sem `ts`; (c) mais código e testes.
- **Recomendação / padrão adotado:** (a) no MVP; (c) como evolução se houver demanda.

### D-08 – "Própria instância git"

> **Decidido (a + b):** GitHub.com e GitHub Enterprise Server (`github-api-url`). Outros provedores fora de escopo.

- **Dúvida:** significa repositório próprio, GitHub Enterprise Server, ou outros provedores (GitLab, Bitbucket)?
- **Por que importa:** GitHub Actions só roda no GitHub (cloud ou GHES). Suportar GitLab exigiria outro produto (GitLab CI).
- **Opções:** (a) qualquer repositório no GitHub.com; (b) + GHES via `github-api-url`; (c) outros provedores.
- **Recomendação / padrão adotado:** (b). (c) fica fora de escopo, a menos que seja requisito real.

### D-09 – PRs vindos de fork

> **Decidido (a):** PRs de fork geram só aviso no log, sem mensagem no Slack.

- **Por que importa:** sem secret, o envio falha; usar `pull_request_target` abre risco de segurança.
- **Opções:** (a) aviso e sem Slack; (b) `pull_request_target` sem checkout do código do PR; (c) workflow em duas etapas (`workflow_run`).
- **Impacto:** (a) seguro, mas contribuições externas não são anunciadas; (b) funciona, exige revisão de segurança cuidadosa; (c) seguro e completo, mais complexo.
- **Recomendação / padrão adotado:** (a) no MVP. Se anunciar PRs externos for importante, (c).

### D-10 – Uma mensagem por evento × thread / atualização

> **Decidido (b):** thread por PR. Implementado sem banco: metadados do Slack + `conversations.history` (F11). Exige o escopo `channels:history`.

- **Por que importa:** volume de mensagens no canal.
- **Opções:** (a) nova mensagem por evento; (b) primeira mensagem + respostas em thread; (c) editar a mensagem original.
- **Impacto:** (b)/(c) exigem guardar o `ts` por PR: comentário oculto no PR, label, artefato, ou busca no histórico do canal (`conversations.history`, escopo extra). Nenhuma delas exige banco.
- **Recomendação / padrão adotado:** (a) no MVP; (b) com `ts` salvo em comentário oculto no PR como evolução.

### D-11 – Formato, idioma e menções

> **Decidido:** layout fixo em pt-BR com `title` configurável. Template e menções ficam como evolução.

- **Dúvida:** o PDF lista os campos, mas não o layout, o idioma ou se deve mencionar pessoas.
- **Opções:** layout fixo pt-BR (atual); template configurável; mapeamento GitHub → Slack para menções.
- **Recomendação / padrão adotado:** layout fixo pt-BR com `title` configurável; template e menções como evolução.

### D-12 – Distribuição e versionamento

> **Decidido (a):** HUB dedicado a esta Action, publicável no GitHub Marketplace com o nome "Slack PR Notify" (livre na verificação feita).

- **Dúvida:** a Action será pública no Marketplace? O repositório `HUB` conterá só esta Action ou vários projetos?
- **Por que importa:** o Marketplace exige `action.yml` na raiz e um repositório por Action; o nome "HUB" sugere repositório agregador.
- **Opções:** (a) `HUB` dedicado à Action, publicável; (b) `HUB` como monorepo de portfólio com a Action em subpasta (`uses: MarcosRBjunior/HUB/slack-pr-notify@v1`), sem Marketplace.
- **Recomendação / padrão adotado:** (a). Migrar para (b) é só mover arquivos e ajustar o `uses`.

### D-13 – Canal único × roteamento

> **Decidido:** canal único por chamada da Action.

- **Opções:** um canal por workflow (atual); canais por status ou branch.
- **Recomendação:** canal único; quem precisar de roteamento pode chamar a Action duas vezes com filtros diferentes.

### D-14 – Política de falha

> **Decidido:** `fail-on-error: true` por padrão; o workflow de notificação não deve ser check obrigatório.

- **Dúvida:** falha no Slack deve bloquear o PR (check vermelho)?
- **Opções:** falhar (atual, `fail-on-error: true`); só avisar.
- **Recomendação:** manter falha por padrão para que problemas de configuração apareçam; o workflow de notificação não deve ser check obrigatório de branch protection.

### D-15 – Licença

> **Decidido:** MIT.

- **Dúvida:** o PDF não define.
- **Padrão adotado:** MIT (comum para Actions públicas). Confirmar.

---

## 16. Especificação final consolidada

**Produto:** GitHub Action JavaScript (`node24`) que, a cada evento relevante de pull request, registra os dados do PR no log/summary e publica no Slack uma mensagem com ID, título, autor, status e link, configurável por inputs para qualquer repositório e workspace.

**Escopo do MVP (implementado):**

- Eventos: aberto, reaberto, pronto para revisão, merge, fechado sem merge, aprovado, alterações solicitadas, disparo manual.
- Nível 1: log agrupado + Job Summary + `dry-run`.
- Nível 2: `chat.postMessage` com Block Kit, escape, retry e erros traduzidos; eventos de cada PR agrupados numa thread.
- Nível 3: inputs `slack-token`, `slack-channel-id`, `github-token`, `github-api-url`, `title`, `notify-on`, `include-drafts`, `thread`, `pr-number`, `dry-run`, `fail-on-error`; outputs `status`, `message-ts`, `channel-id`, `thread-ts`.
- Disparo manual por `workflow_dispatch` com `pr_number`.
- v1.2.0: aviso de revisão solicitada, status atual na mensagem principal e lembrete diário de PRs parados (`mode: stale-reminder`).
- PRs de fork tratados com aviso.
- CI com lint, testes (cobertura > 90%), build, verificação do `dist/` e self-test; CodeQL; release automático a partir de tags com notas do CHANGELOG.

**Fora do MVP:** edição da mensagem principal, templates, menções, roteamento de canais, webhook, provedores fora do GitHub. A Action está publicada no GitHub Marketplace como "Slack PR Notify" (v1.1.0).

**Arquitetura:** sem servidor, sem banco, sem frontend. Runner do GitHub Actions → Action → Slack Web API (+ GitHub REST no disparo manual).

**Segurança:** token em secret e mascarado; permissões mínimas; sem `pull_request_target`; escape de conteúdo do usuário; dependências mínimas e monitoradas.

**Decisões tomadas:** D-01 (c), D-02 (a), D-03 (JavaScript action), D-04 (b), D-05 (a), D-06 (a), D-07 (a), D-08 (a + b), D-09 (a), D-10 (b), D-11 (layout fixo pt-BR), D-12 (a), D-13 (canal único), D-14 (falhar por padrão), D-15 (MIT).

**Pendências abertas:** nenhuma. Resta apenas o teste de aprovação de ponta a ponta, que depende de uma segunda conta no GitHub.
