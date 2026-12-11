import { WebClient } from '@slack/web-api';

const FRIENDLY_ERRORS = Object.freeze({
  invalid_auth: 'Token do Slack inválido. Verifique o secret informado em "slack-token".',
  not_authed: 'Nenhum token do Slack foi enviado.',
  token_revoked: 'O token do Slack foi revogado. Gere um novo token para o app.',
  channel_not_found: 'Canal não encontrado. Confira o "slack-channel-id" e se o app tem acesso a ele.',
  not_in_channel: 'O app do Slack não é membro do canal. Convide-o com /invite @nome-do-app.',
  missing_scope: 'O app do Slack não tem o escopo "chat:write".',
  ratelimited: 'Limite de requisições do Slack atingido.',
});

export class SlackError extends Error {
  constructor(code, cause) {
    super(FRIENDLY_ERRORS[code] || `Falha ao enviar mensagem ao Slack (${code}).`);
    this.name = 'SlackError';
    this.code = code;
    this.cause = cause;
  }
}

/**
 * @param {{ token: string, channel: string, message: { text: string, blocks: object[] }, client?: object }} params
 */
export async function postMessage({ token, channel, message, client }) {
  const slack = client || new WebClient(token, { retryConfig: { retries: 3 } });
  try {
    const result = await slack.chat.postMessage({
      channel,
      text: message.text,
      blocks: message.blocks,
      unfurl_links: false,
    });
    return { ts: result.ts, channel: result.channel };
  } catch (error) {
    const code = error?.data?.error || error?.code || 'unknown_error';
    throw new SlackError(code, error);
  }
}
