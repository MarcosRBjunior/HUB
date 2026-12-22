# Changelog

Todas as mudanças relevantes deste projeto ficam registradas aqui.
O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa [Versionamento Semântico](https://semver.org/lang/pt-BR/).

## [1.2.0] - 2026-12-21

### Adicionado
- Status `review_requested`: avisa quando alguém é marcado como revisor, informando a pessoa ou o time solicitado.
- A mensagem principal da thread passa a ser atualizada com o status atual do PR (input `update-parent`, padrão `true`).
- Modo `stale-reminder`: lembrete com a lista de PRs abertos sem revisão há `stale-days` dias ou mais (inputs `mode`, `stale-days`, `reminder-when-empty`; output `stale-count`).
- Workflow agendado de lembrete em dias úteis.
- Análise de segurança com CodeQL.
- Release automático ao criar uma tag `vX.Y.Z`, com notas tiradas deste arquivo e atualização da tag principal (`v1`).
- README em inglês, selos e este CHANGELOG.

## [1.1.0] - 2026-12-17

### Adicionado
- Thread por PR: a primeira notificação vira a mensagem principal e os eventos seguintes entram como respostas (input `thread`, output `thread-ts`).

### Alterado
- A mensagem mostra só o número do PR, sem o ID interno.

## [1.0.0] - 2026-12-10

### Adicionado
- Registro das informações do PR no log e no resumo do job.
- Mensagem no Slack com número, título, autor, status e link do PR.
- Status: aberto, reaberto, pronto para revisão, merge, fechado sem merge, aprovado, alterações solicitadas e notificação manual.
- Inputs de configuração para outros projetos, incluindo GitHub Enterprise Server.
- Disparo manual por `workflow_dispatch`.
- Tratamento de PRs de fork.

[1.2.0]: https://github.com/MarcosRBjunior/HUB/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/MarcosRBjunior/HUB/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/MarcosRBjunior/HUB/releases/tag/v1.0.0
