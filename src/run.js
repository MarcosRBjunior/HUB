import { readConfig } from './config.js';
import { resolveStatus, toNotification } from './pull-request.js';
import { buildMessage, buildReply } from './message.js';
import { createSlackClient, findThreadTs, postMessage, threadMetadata, updateMessage } from './slack.js';

/**
 * Orquestra a execução. Todas as dependências externas são injetadas
 * para permitir testes sem rede.
 *
 * @param {object} deps
 * @param {object} deps.core       subconjunto de @actions/core
 * @param {object} deps.context    contexto do GitHub (eventName, payload, repo, actor)
 * @param {(cfg: object) => Promise<object>} deps.fetchPullRequest  busca PR via API
 * @param {(token: string) => object} [deps.createClient]  cria o cliente do Slack
 */
export async function run({ core, context, fetchPullRequest, createClient = createSlackClient }) {
  let config;
  try {
    config = readConfig((name) => core.getInput(name));
  } catch (error) {
    core.setFailed(error.message);
    return { outcome: 'invalid-config' };
  }

  if (config.slackToken) core.setSecret(config.slackToken);

  const { eventName, payload } = context;
  const status = resolveStatus(eventName, payload);
  core.setOutput('status', status || '');

  if (!status) {
    core.info(`Evento "${eventName}" com ação "${payload?.action}" não gera notificação. Nada a fazer.`);
    return { outcome: 'ignored' };
  }

  if (!config.notifyOn.includes(status)) {
    core.info(`Status "${status}" não está em notify-on (${config.notifyOn.join(', ')}). Notificação ignorada.`);
    return { outcome: 'filtered' };
  }

  let pr = payload.pull_request;
  if (!pr) {
    const number = config.prNumber;
    if (!number) {
      core.setFailed('Evento sem pull request no payload. Informe o input "pr-number" (ex.: em workflow_dispatch).');
      return { outcome: 'missing-pr' };
    }
    try {
      pr = await fetchPullRequest({ ...config, owner: context.repo.owner, repo: context.repo.repo, number });
    } catch (error) {
      core.setFailed(`Não foi possível obter o PR #${number}: ${error.message}`);
      return { outcome: 'github-error' };
    }
  }

  const notification = toNotification(pr, {
    status,
    eventName,
    actor: context.actor,
    repository: `${context.repo.owner}/${context.repo.repo}`,
    review: payload.review,
    requestedReviewer: payload.requested_reviewer || payload.requested_team,
  });

  if (notification.draft && !config.includeDrafts && status !== 'manual') {
    core.info(`PR #${notification.number} é rascunho e include-drafts=false. Notificação ignorada.`);
    return { outcome: 'draft-skipped' };
  }

  // Nível 1: registro das informações no log e no resumo do job.
  core.startGroup(`Pull request #${notification.number}`);
  for (const [key, value] of Object.entries(notification)) {
    if (value !== undefined) core.info(`${key}: ${value}`);
  }
  core.endGroup();

  const message = buildMessage(notification, { title: config.title });

  await core.summary
    .addHeading(`${config.title}: #${notification.number}`, 3)
    .addTable([
      [{ data: 'Campo', header: true }, { data: 'Valor', header: true }],
      ['Título', notification.title],
      ['Autor', notification.author],
      ['Status', notification.statusLabel],
      ['Link', notification.url],
    ])
    .write();

  if (config.dryRun) {
    core.info('dry-run=true: mensagem montada mas não enviada ao Slack.');
    core.info(JSON.stringify(message, null, 2));
    return { outcome: 'dry-run', message };
  }

  // Nível 2: envio ao Slack.
  if (!config.slackToken) {
    const reason = notification.isFork
      ? 'PRs vindos de fork não recebem secrets no evento pull_request.'
      : 'Input "slack-token" está vazio.';
    if (notification.isFork) {
      core.warning(`Notificação não enviada: ${reason}`);
      return { outcome: 'skipped-no-token' };
    }
    core.setFailed(`Notificação não enviada: ${reason}`);
    return { outcome: 'missing-token' };
  }

  const client = createClient(config.slackToken);
  const channel = config.slackChannelId;
  let threadTs;

  if (config.thread) {
    try {
      const createdAt = Date.parse(notification.createdAt);
      threadTs = await findThreadTs({
        client,
        channel,
        repository: notification.repository,
        number: notification.number,
        oldest: Number.isNaN(createdAt) ? undefined : String(Math.floor(createdAt / 1000) - 60),
      });
    } catch (error) {
      core.warning(`Não foi possível procurar a thread do PR: ${error.message} Enviando como nova mensagem.`);
    }
  }

  try {
    const result = threadTs
      ? await postMessage({ client, channel, message: buildReply(notification), threadTs })
      : await postMessage({
          client,
          channel,
          message,
          metadata: config.thread ? threadMetadata(notification.repository, notification.number) : undefined,
        });
    if (threadTs && config.updateParent && !['manual', 'commented'].includes(status)) {
      try {
        await updateMessage({
          client,
          channel,
          ts: threadTs,
          message,
          metadata: threadMetadata(notification.repository, notification.number),
        });
        core.info(`Mensagem principal ${threadTs} atualizada para o status "${notification.statusLabel}".`);
      } catch (error) {
        core.warning(`Não foi possível atualizar a mensagem principal: ${error.message}`);
      }
    }

    core.setOutput('message-ts', result.ts);
    core.setOutput('channel-id', result.channel);
    core.setOutput('thread-ts', threadTs || result.ts);
    core.info(
      threadTs
        ? `Resposta enviada na thread ${threadTs} do canal ${result.channel} (ts ${result.ts}).`
        : `Mensagem enviada ao canal ${result.channel} (ts ${result.ts}).`,
    );
    return { outcome: 'sent', result, threadTs };
  } catch (error) {
    const text = `Falha no envio ao Slack: ${error.message}`;
    if (config.failOnError) core.setFailed(text);
    else core.warning(text);
    return { outcome: 'slack-error', error };
  }
}
