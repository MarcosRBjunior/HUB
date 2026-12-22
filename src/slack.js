import { WebClient } from '@slack/web-api';

export const METADATA_EVENT_TYPE = 'pr_notification';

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
  constructor(code, cause, message) {
    super(message || FRIENDLY_ERRORS[code] || `Falha na chamada ao Slack (${code}).`);
    this.name = 'SlackError';
    this.code = code;
    this.cause = cause;
  }
}

function errorCode(error) {
  return error?.data?.error || error?.code || 'unknown_error';
}

export function createSlackClient(token) {
  return new WebClient(token, { retryConfig: { retries: 3 } });
}

/**
 * Metadados gravados na mensagem principal para reencontrá-la depois.
 */
export function threadMetadata(repository, number) {
  return {
    event_type: METADATA_EVENT_TYPE,
    event_payload: { repository, pr_number: number },
  };
}

/**
 * Procura no histórico do canal a mensagem principal (thread) do PR.
 * Percorre só as mensagens desde `oldest` (criação do PR).
 * Retorna o `ts` da mensagem mais antiga encontrada ou `undefined`.
 */
export async function findThreadTs({ client, channel, repository, number, oldest, maxPages = 10 }) {
  let cursor;
  let found;
  for (let page = 0; page < maxPages; page += 1) {
    let response;
    try {
      response = await client.conversations.history({
        channel,
        oldest,
        cursor,
        limit: 200,
        include_all_metadata: true,
      });
    } catch (error) {
      const code = errorCode(error);
      const message =
        code === 'missing_scope'
          ? 'O app do Slack não tem o escopo "channels:history" (ou "groups:history" para canal privado), necessário para responder na thread do PR.'
          : undefined;
      throw new SlackError(code, error, message);
    }

    for (const msg of response.messages || []) {
      const meta = msg.metadata;
      const isParent = !msg.thread_ts || msg.thread_ts === msg.ts;
      if (
        isParent &&
        meta?.event_type === METADATA_EVENT_TYPE &&
        meta.event_payload?.repository === repository &&
        Number(meta.event_payload?.pr_number) === number
      ) {
        found = msg.ts; // histórico vem do mais novo para o mais antigo: fica o mais antigo
      }
    }

    cursor = response.response_metadata?.next_cursor;
    if (!cursor) break;
  }
  return found;
}

/**
 * Reescreve uma mensagem existente (usado para manter o status atual na mensagem principal).
 */
export async function updateMessage({ client, channel, ts, message, metadata }) {
  try {
    await client.chat.update({
      channel,
      ts,
      text: message.text,
      blocks: message.blocks,
      ...(metadata ? { metadata } : {}),
    });
  } catch (error) {
    throw new SlackError(errorCode(error), error);
  }
}

/**
 * @param {{ client: object, channel: string, message: { text: string, blocks: object[] }, threadTs?: string, metadata?: object }} params
 */
export async function postMessage({ client, channel, message, threadTs, metadata }) {
  try {
    const result = await client.chat.postMessage({
      channel,
      text: message.text,
      blocks: message.blocks,
      unfurl_links: false,
      ...(threadTs ? { thread_ts: threadTs } : {}),
      ...(metadata ? { metadata } : {}),
    });
    return { ts: result.ts, channel: result.channel };
  } catch (error) {
    throw new SlackError(errorCode(error), error);
  }
}
