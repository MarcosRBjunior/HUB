# Slack PR Notify

[![CI](https://github.com/MarcosRBjunior/HUB/actions/workflows/ci.yml/badge.svg)](https://github.com/MarcosRBjunior/HUB/actions/workflows/ci.yml)
[![CodeQL](https://github.com/MarcosRBjunior/HUB/actions/workflows/codeql.yml/badge.svg)](https://github.com/MarcosRBjunior/HUB/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/MarcosRBjunior/HUB)](https://github.com/MarcosRBjunior/HUB/releases)
[![Marketplace](https://img.shields.io/badge/Marketplace-Slack%20PR%20Notify-2ea44f?logo=github)](https://github.com/marketplace/actions/slack-pr-notify)
[![License: MIT](https://img.shields.io/github/license/MarcosRBjunior/HUB)](LICENSE)

[Português](README.md) | **English**

A configurable GitHub Action that logs pull request details and notifies a Slack channel whenever a PR is opened, gets a review request, is approved, gets changes requested, is merged or is closed.

- **Logging:** PR details go to the job log and the job summary.
- **Slack message:** number, title, author, status and a link to the PR. Later events of the same PR are posted as replies in that message's thread, and the parent message always shows the current status.
- **Reusable:** inputs let any project use it with its own Slack workspace and GitHub (including GitHub Enterprise Server).
- **Stale PR reminder:** a scheduled message lists open PRs that are still waiting for a review.

> Messages are written in Brazilian Portuguese.

## Quick start

### 1. Set up Slack

1. Create an app at <https://api.slack.com/apps> (**Create New App → Paste a manifest**) with this manifest:

   ```yaml
   display_information:
     name: PR Notify
     description: Pull request notifications from GitHub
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

   `chat:write` posts messages. `channels:history` / `groups:history` let the action find the PR thread in public / private channels; without them it still works but posts standalone messages.
2. Install the app to your workspace and copy the **Bot User OAuth Token** (`xoxb-...`).
3. In the target channel, run `/invite @PR Notify`. Then click the channel name, scroll to the bottom and copy the **Channel ID** (starts with `C`).

### 2. Configure the repository

In *Settings → Secrets and variables → Actions*:

| Type | Name | Value |
| --- | --- | --- |
| Secret | `SLACK_BOT_TOKEN` | `xoxb-...` |
| Variable | `SLACK_CHANNEL_ID` | `C0123456789` |

### 3. Add the workflow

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
        description: 'Pull request number'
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

Manually notify a specific PR:

```bash
gh workflow run notify-slack.yml -f pr_number=42
```

### Stale PR reminder (optional)

```yaml
name: Stale PR reminder

on:
  schedule:
    - cron: '0 12 * * 1-5' # weekdays at 12:00 UTC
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

A PR is listed when it has been open for at least `stale-days` days and nobody other than its author has submitted a review. Drafts are skipped unless `include-drafts: true`.

## Inputs

| Input | Default | Description |
| --- | --- | --- |
| `mode` | `notify` | `notify` handles the PR event; `stale-reminder` posts the stale PR list. |
| `slack-token` | – | Bot token (`xoxb-`). Always pass it as a secret. |
| `slack-channel-id` | – | Channel ID (not the channel name). |
| `github-token` | `github.token` | Used to read PRs from the API (manual runs and reminders). |
| `github-api-url` | `github.api_url` | API URL, for GitHub Enterprise Server. |
| `title` | `Atualização de Pull Request` | Message header. |
| `notify-on` | all but `commented` | `opened, reopened, ready_for_review, review_requested, closed, merged, approved, changes_requested, commented, manual` |
| `include-drafts` | `false` | Also notify draft PRs. |
| `thread` | `true` | Group each PR's events in a Slack thread. |
| `update-parent` | `true` | Keep the thread's parent message showing the current status. |
| `stale-days` | `2` | `stale-reminder`: minimum age, in days, of an unreviewed PR. |
| `reminder-when-empty` | `false` | `stale-reminder`: post even when no PR is stale. |
| `pr-number` | – | Required for `workflow_dispatch`. |
| `dry-run` | `false` | Log only, do not post to Slack. |
| `fail-on-error` | `true` | Fail the job if Slack rejects the message. |

## Outputs

| Output | Description |
| --- | --- |
| `status` | Resolved status (`opened`, `merged`, `approved`…). Empty when the event is ignored. |
| `message-ts` | Slack message ID. |
| `channel-id` | Channel where the message was posted. |
| `thread-ts` | ID of the PR's parent (thread) message. |
| `stale-count` | `stale-reminder`: number of stale PRs found. |

## Statuses

| Event | Status |
| --- | --- |
| PR opened / reopened / ready for review | `opened` / `reopened` / `ready_for_review` |
| Reviewer requested (user or team) | `review_requested` |
| PR closed and merged | `merged` |
| PR closed without merge | `closed` |
| Approving review | `approved` |
| Review requesting changes | `changes_requested` |
| `workflow_dispatch` | `manual` |

PRs from **forks** do not get secrets on `pull_request` events. In that case the action logs the PR, emits a warning and does not fail.

## Common errors

| Message (in Portuguese) | Cause | Fix |
| --- | --- | --- |
| *O app do Slack não é membro do canal* | App not in the channel | `/invite @PR Notify` in the channel |
| *Canal não encontrado* | Wrong ID, or private channel without the app | Check the ID and invite the app |
| *Token do Slack inválido* | Wrong or revoked secret | Generate a new token and update the secret |
| *`slack-channel-id` parece inválido* | `#name` used instead of the ID | Use the `C...` ID |
| Warning asking for `channels:history` | App lacks the history scope | Add the scope under *OAuth & Permissions* and reinstall |

## Development

Requires Node.js 22+ (the runner uses Node 24).

```bash
npm ci
npm run check          # lint + tests + build
npm run test:coverage  # tests with coverage
npm run local          # runs dist/ with a sample payload (dry-run by default)
```

The runner executes `dist/index.mjs`. After changing `src/`, run `npm run build` and commit `dist/`; CI fails if the bundle is out of date.

Releases: add a section to [CHANGELOG.md](CHANGELOG.md), bump `package.json`, merge to `main` and push a `vX.Y.Z` tag. The `release.yml` workflow creates the GitHub release and moves the `v1` tag.

The full technical specification (in Portuguese) is in [`docs/ESPECIFICACAO_TECNICA.md`](docs/ESPECIFICACAO_TECNICA.md).

## License

[MIT](LICENSE)
