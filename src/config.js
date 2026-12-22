/**
 * Leitura e validação das entradas (inputs) da Action.
 * Mantido sem dependência direta de @actions/core para facilitar testes:
 * recebe uma função `getInput(nome)` que devolve string.
 */

export const SUPPORTED_EVENTS = Object.freeze([
  'opened',
  'reopened',
  'ready_for_review',
  'review_requested',
  'closed',
  'merged',
  'approved',
  'changes_requested',
  'commented',
  'manual',
]);

export const DEFAULT_NOTIFY_ON = Object.freeze([
  'opened',
  'reopened',
  'ready_for_review',
  'review_requested',
  'closed',
  'merged',
  'approved',
  'changes_requested',
  'manual',
]);

export const MODES = Object.freeze(['notify', 'stale-reminder']);

const SLACK_CHANNEL_ID = /^[CGD][A-Z0-9]{6,}$/;

export class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

function parseBoolean(value, name, fallback) {
  if (value === undefined || value === null || value.trim() === '') return fallback;
  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'sim'].includes(normalized)) return true;
  if (['false', '0', 'no', 'nao', 'não'].includes(normalized)) return false;
  throw new ConfigError(`Input "${name}" deve ser true ou false (recebido: "${value}").`);
}

function parseList(value) {
  return (value || '')
    .split(/[\s,]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

function parseNonNegativeInt(value, name, fallback) {
  if (!value || value.trim() === '') return fallback;
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ConfigError(`Input "${name}" deve ser um inteiro maior ou igual a zero (recebido: "${value}").`);
  }
  return parsed;
}

function parsePrNumber(value) {
  if (!value || value.trim() === '') return undefined;
  const parsed = Number(value.trim());
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ConfigError(`Input "pr-number" deve ser um inteiro positivo (recebido: "${value}").`);
  }
  return parsed;
}

/**
 * @param {(name: string) => string} getInput
 */
export function readConfig(getInput) {
  const mode = (getInput('mode') || '').trim().toLowerCase() || 'notify';
  if (!MODES.includes(mode)) {
    throw new ConfigError(`Input "mode" deve ser ${MODES.join(' ou ')} (recebido: "${mode}").`);
  }
  const dryRun = parseBoolean(getInput('dry-run'), 'dry-run', false);
  const slackToken = (getInput('slack-token') || '').trim();
  const slackChannelId = (getInput('slack-channel-id') || '').trim();

  const notifyOnRaw = parseList(getInput('notify-on'));
  const notifyOn = notifyOnRaw.length > 0 ? notifyOnRaw : [...DEFAULT_NOTIFY_ON];
  const invalid = notifyOn.filter((event) => !SUPPORTED_EVENTS.includes(event));
  if (invalid.length > 0) {
    throw new ConfigError(
      `Input "notify-on" contém valores inválidos: ${invalid.join(', ')}. ` +
        `Valores aceitos: ${SUPPORTED_EVENTS.join(', ')}.`,
    );
  }

  if (!dryRun) {
    if (!slackChannelId) {
      throw new ConfigError('Input "slack-channel-id" é obrigatório quando dry-run=false.');
    }
    if (!SLACK_CHANNEL_ID.test(slackChannelId)) {
      throw new ConfigError(
        `Input "slack-channel-id" parece inválido ("${slackChannelId}"). ` +
          'Use o ID do canal (ex.: C0123456789), não o nome (#canal).',
      );
    }
    if (slackToken && !slackToken.startsWith('xoxb-')) {
      throw new ConfigError('Input "slack-token" deve ser um Bot User OAuth Token (prefixo "xoxb-").');
    }
  }

  return {
    mode,
    slackToken,
    slackChannelId,
    githubToken: (getInput('github-token') || '').trim(),
    githubApiUrl: (getInput('github-api-url') || '').trim() || undefined,
    title: (getInput('title') || '').trim() || 'Atualização de Pull Request',
    notifyOn,
    includeDrafts: parseBoolean(getInput('include-drafts'), 'include-drafts', false),
    thread: parseBoolean(getInput('thread'), 'thread', true),
    updateParent: parseBoolean(getInput('update-parent'), 'update-parent', true),
    staleDays: parseNonNegativeInt(getInput('stale-days'), 'stale-days', 2),
    reminderWhenEmpty: parseBoolean(getInput('reminder-when-empty'), 'reminder-when-empty', false),
    prNumber: parsePrNumber(getInput('pr-number')),
    dryRun,
    failOnError: parseBoolean(getInput('fail-on-error'), 'fail-on-error', true),
  };
}
