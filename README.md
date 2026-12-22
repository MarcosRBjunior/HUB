# Slack PR Notify

[![CI](https://github.com/MarcosRBjunior/HUB/actions/workflows/ci.yml/badge.svg)](https://github.com/MarcosRBjunior/HUB/actions/workflows/ci.yml)
[![CodeQL](https://github.com/MarcosRBjunior/HUB/actions/workflows/codeql.yml/badge.svg)](https://github.com/MarcosRBjunior/HUB/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/MarcosRBjunior/HUB)](https://github.com/MarcosRBjunior/HUB/releases)
[![Marketplace](https://img.shields.io/badge/Marketplace-Slack%20PR%20Notify-2ea44f?logo=github)](https://github.com/marketplace/actions/slack-pr-notify)
[![License: MIT](https://img.shields.io/github/license/MarcosRBjunior/HUB)](LICENSE)

**Português** | [English](README.en.md)

GitHub Action customizável que registra informações de pull requests e envia uma notificação para um canal do Slack sempre que um PR é aberto, recebe pedido de revisão, é aprovado, recebe pedido de alterações, entra (merge) ou é fechado.

- **Nível 1:** registra os dados do PR no log e no resumo do job.
- **Nível 2:** publica uma mensagem no Slack com link para o PR (número, título, autor e status). Os eventos seguintes do mesmo PR entram como respostas na thread dessa mensagem.
- **Nível 3:** inputs de configuração para qualquer projeto usar com seu próprio Slack e GitHub (inclusive GitHub Enterprise Server).
- **Extras:** a mensagem principal sempre mostra o status atual do PR, e um lembrete diário lista os PRs parados sem revisão.

A especificação técnica completa (requisitos, arquitetura, fluxos, backlog, riscos e decisões) está em [`docs/ESPECIFICACAO_TECNICA.md`](docs/ESPECIFICACAO_TECNICA.md).

## Uso rápido

### 1. Prepare o Slack

1. Crie um app em <https://api.slack.com/apps> (**Create New App → Paste a manifest**) com este manifest:

   ```yaml
   display_information:
     name: PR Notify
     description: Notifica pull requests do GitHub
   features:
     bot_user:
       display_name: PR Notify
       always_online: false
   oauth_config:
     scopes:
       bot:
         - chat:write
         - channels:history
         - groups:history
   settings:
     org_deploy_enabled: false
     socket_mode_enabled: false
     token_rotation_enabled: false
   ```

   `chat:write` envia mensagens; `channels:history` / `groups:history` permitem achar a thread do PR em canais públicos / privados. Sem eles a Action continua funcionando, mas envia mensagens avulsas.
2. Instale o app no workspace e copie o **Bot User OAuth Token** (`xoxb-...`).
3. No canal desejado, rode `/invite @nome-do-app` e copie o **ID do canal** (detalhes do canal → `C0123456789`).

> **Onde fica o ID do canal:** no Slack, clique no nome do canal no topo da conversa, role a janela até o final e copie o código que começa com `C`. O ID não muda se o canal for renomeado.

### 2. Configure o repositório

Em *Settings → Secrets and variables → Actions*:

| Tipo | Nome | Valor |
| --- | --- | --- |
| Secret | `SLACK_BOT_TOKEN` | `xoxb-...` |
| Variable | `SLACK_CHANNEL_ID` | `C0123456789` |

### 3. Adicione o workflow

`.github/workflows/notify-slack.yml`:

```yaml
name: Notify Slack Channel on Pull Request Updates

on:
  pull_request:
    types: [opened, reopened, ready_for_review, review_requested, closed]
  pull_request_review:
    types: [submitted]
  workflow_dispatch:
    inputs:
      pr_number:
        description: 'Número do pull request a notificar'
        required: true
        type: number

permissions:
  contents: read
  pull-requests: read

jobs:
  notify-slack:
    runs-on: ubuntu-latest
    steps:
      - uses: MarcosRBjunior/HUB@v1
        with:
          slack-token: ${{ secrets.SLACK_BOT_TOKEN }}
          slack-channel-id: ${{ vars.SLACK_CHANNEL_ID }}
          pr-number: ${{ inputs.pr_number }}
```

Disparo manual de um PR específico:

```bash
gh workflow run notify-slack.yml -f pr_number=42
```

## Inputs

| Input | Padrão | Descrição |
| --- | --- | --- |
| `mode` | `notify` | `notify` notifica o evento do PR; `stale-reminder` envia o lembrete de PRs parados. |
| `slack-token` | – | Bot token (`xoxb-`). Sempre via secret. |
| `slack-channel-id` | – | ID do canal (não o nome). |
| `github-token` | `github.token` | Usado para buscar o PR no disparo manual. |
| `github-api-url` | `github.api_url` | URL da API (GitHub Enterprise Server). |
| `title` | `Atualização de Pull Request` | Cabeçalho da mensagem. |
| `notify-on` | todos exceto `commented` | `opened, reopened, ready_for_review, review_requested, closed, merged, approved, changes_requested, commented, manual` |
| `include-drafts` | `false` | Notificar PRs em rascunho. |
| `thread` | `true` | Agrupar os eventos de cada PR numa thread do Slack. |
| `update-parent` | `true` | Atualizar a mensagem principal com o status atual do PR. |
| `stale-days` | `2` | `stale-reminder`: idade mínima, em dias, de um PR sem revisão. |
| `reminder-when-empty` | `false` | `stale-reminder`: enviar mensagem mesmo sem PR parado. |
| `pr-number` | – | Obrigatório em `workflow_dispatch`. |
| `dry-run` | `false` | Só registra no log, sem enviar. |
| `fail-on-error` | `true` | Falhar o job se o Slack recusar o envio. |

## Outputs

| Output | Descrição |
| --- | --- |
| `status` | Status resolvido (`opened`, `merged`, `approved`…). Vazio se o evento foi ignorado. |
| `message-ts` | ID da mensagem no Slack. |
| `channel-id` | Canal onde a mensagem foi publicada. |
| `thread-ts` | ID da mensagem principal (thread) do PR. |
| `stale-count` | `stale-reminder`: quantidade de PRs parados. |

## Status

| Evento | Status |
| --- | --- |
| PR aberto / reaberto / pronto para revisão | `opened` / `reopened` / `ready_for_review` |
| Revisor solicitado (pessoa ou time) | `review_requested` |
| PR fechado com merge | `merged` |
| PR fechado sem merge | `closed` |
| Review aprovando | `approved` |
| Review pedindo alterações | `changes_requested` |
| `workflow_dispatch` | `manual` |

## Threads

A primeira notificação de um PR vira a mensagem principal no canal. Aprovações, pedidos de alteração e o merge entram como respostas na thread dessa mensagem, então o canal fica com uma mensagem por PR.

A cada novo evento, a mensagem principal também é atualizada com o status atual (ex.: passa de "Aberto" para "Merge realizado"), então dá para acompanhar os PRs sem abrir as threads. Desligue com `update-parent: false`.

A mensagem principal leva metadados (`repository` e `pr_number`) e é reencontrada pelo histórico do canal, sem banco de dados. Use `thread: false` para enviar sempre mensagens avulsas.

## Lembrete de PRs parados

Com `mode: stale-reminder`, a Action lista no canal os PRs abertos há `stale-days` dias ou mais que ainda não receberam nenhuma revisão de outra pessoa. Rascunhos ficam de fora (a menos que `include-drafts: true`).

```yaml
name: Lembrete de PRs aguardando revisão

on:
  schedule:
    - cron: '0 12 * * 1-5' # dias úteis, 09:00 em Brasília
  workflow_dispatch:

permissions:
  contents: read
  pull-requests: read

jobs:
  reminder:
    runs-on: ubuntu-latest
    steps:
      - uses: MarcosRBjunior/HUB@v1
        with:
          mode: stale-reminder
          slack-token: ${{ secrets.SLACK_BOT_TOKEN }}
          slack-channel-id: ${{ vars.SLACK_CHANNEL_ID }}
          stale-days: 2
```

PRs vindos de **fork** não recebem secrets no evento `pull_request`; nesse caso a Action registra as informações, emite um aviso e não falha.

## Erros comuns

| Mensagem | Causa | Solução |
| --- | --- | --- |
| O app do Slack não é membro do canal | App não convidado | `/invite @nome-do-app` no canal |
| Canal não encontrado | ID errado ou canal privado sem o app | Confira o ID e convide o app |
| Token do Slack inválido | Secret errado ou revogado | Gere novo token e atualize o secret |
| `slack-channel-id` parece inválido | Foi usado `#nome` | Use o ID `C...` |
| Aviso pedindo `channels:history` | App sem escopo de histórico | Adicione o escopo em *OAuth & Permissions* e reinstale o app |

## Desenvolvimento

Requisitos: Node.js 22+ (o runner usa Node 24).

```bash
npm ci
npm run check          # lint + testes + build
npm run test:coverage  # testes com cobertura
cp .env.example .env   # opcional
npm run local          # executa dist/ com um payload de exemplo (dry-run por padrão)
```

O runner executa `dist/index.mjs`. Depois de alterar `src/`, rode `npm run build` e faça commit do `dist/`; o CI falha se o bundle estiver desatualizado.

### Estrutura

```
action.yml            metadados da Action
src/                  código-fonte (config, pull-request, message, slack, run, reminder, index)
dist/                 bundle executado pelo GitHub
tests/                testes e fixtures de eventos
scripts/              build e execução local
examples/             workflow para outros projetos
docs/                 especificação técnica
.github/workflows/    notificação, lembrete, CI, CodeQL e release
```

### Publicar uma versão

1. Registre as mudanças numa nova seção do [CHANGELOG](CHANGELOG.md), por exemplo `## [1.3.0] - AAAA-MM-DD`.
2. Atualize `version` no `package.json`, faça o merge na `main` e crie a tag:

   ```bash
   git tag -a v1.3.0 -m "v1.3.0"
   git push origin v1.3.0
   ```

O workflow `release.yml` cria o release com as notas do CHANGELOG e move a tag `v1`. Para a versão aparecer na página do Marketplace, edite o release e marque *Publish this Action to the GitHub Marketplace*.

## Licença

[MIT](LICENSE)
