import { buildReminder } from './message.js';
import { postMessage } from './slack.js';

/**
 * PR "parado": aberto há pelo menos `staleDays` dias e sem nenhuma revisão
 * enviada por outra pessoa além do autor.
 */
export function isStale(pr, reviews, { staleDays, includeDrafts, now }) {
  if (pr.draft && !includeDrafts) return false;
  const ageMs = now - Date.parse(pr.created_at);
  if (ageMs < staleDays * 86_400_000) return false;
  const author = pr.user?.login;
  return !reviews.some((review) => review.user?.login && review.user.login !== author);
}

/**
 * Modo "stale-reminder": publica no canal a lista de PRs abertos sem revisão.
 *
 * @param {object} deps
 * @param {object} deps.core
 * @param {object} deps.config            resultado de readConfig
 * @param {object} deps.context           contexto do GitHub
 * @param {(cfg: object) => Promise<object[]>} deps.listOpenPulls
 * @param {(cfg: object) => Promise<object[]>} deps.listReviews
 * @param {(token: string) => object} deps.createClient
 * @param {number} [deps.now]
 */
export async function runReminder({ core, config, context, listOpenPulls, listReviews, createClient, now = Date.now() }) {
  const { owner, repo } = context.repo;
  const repository = `${owner}/${repo}`;
  const api = { ...config, owner, repo };

  let pulls;
  try {
    const open = await listOpenPulls(api);
    pulls = [];
    for (const pr of open) {
      const candidate = isStale(pr, [], { ...config, now });
      if (!candidate) continue;
      const reviews = await listReviews({ ...api, number: pr.number });
      if (isStale(pr, reviews, { ...config, now })) pulls.push(pr);
    }
  } catch (error) {
    core.setFailed(`Não foi possível listar os PRs abertos: ${error.message}`);
    return { outcome: 'github-error' };
  }

  pulls.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  core.setOutput('stale-count', String(pulls.length));
  core.info(`${pulls.length} PR(s) sem revisão há ${config.staleDays} dia(s) ou mais.`);
  for (const pr of pulls) core.info(`#${pr.number} ${pr.title} (${pr.user?.login}, criado em ${pr.created_at})`);

  if (pulls.length === 0 && !config.reminderWhenEmpty) {
    core.info('Nenhum PR parado e reminder-when-empty=false. Nada enviado.');
    return { outcome: 'nothing-stale' };
  }

  const message = buildReminder(pulls, { repository, staleDays: config.staleDays, now });

  if (config.dryRun) {
    core.info('dry-run=true: lembrete montado mas não enviado.');
    core.info(JSON.stringify(message, null, 2));
    return { outcome: 'dry-run', message };
  }

  if (!config.slackToken) {
    core.setFailed('Lembrete não enviado: input "slack-token" está vazio.');
    return { outcome: 'missing-token' };
  }

  try {
    const result = await postMessage({ client: createClient(config.slackToken), channel: config.slackChannelId, message });
    core.setOutput('message-ts', result.ts);
    core.setOutput('channel-id', result.channel);
    core.info(`Lembrete enviado ao canal ${result.channel} (ts ${result.ts}).`);
    return { outcome: 'sent', result };
  } catch (error) {
    const text = `Falha no envio do lembrete ao Slack: ${error.message}`;
    if (config.failOnError) core.setFailed(text);
    else core.warning(text);
    return { outcome: 'slack-error', error };
  }
}
