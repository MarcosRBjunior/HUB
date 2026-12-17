/**
 * Monta a mensagem do Slack (texto de fallback + Block Kit).
 */

const STATUS_EMOJI = Object.freeze({
  opened: ':large_green_circle:',
  reopened: ':arrows_counterclockwise:',
  ready_for_review: ':eyes:',
  closed: ':red_circle:',
  merged: ':purple_heart:',
  approved: ':white_check_mark:',
  changes_requested: ':warning:',
  commented: ':speech_balloon:',
  manual: ':bell:',
});

/** Escapa caracteres de controle do mrkdwn do Slack. */
export function escapeSlack(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function link(url, label) {
  return url ? `<${url}|${escapeSlack(label)}>` : escapeSlack(label);
}

/**
 * @param {ReturnType<import('./pull-request.js').toNotification>} n
 * @param {{ title: string }} options
 */
export function buildMessage(n, { title }) {
  const emoji = STATUS_EMOJI[n.status] || ':bell:';
  const prRef = `${n.repository}#${n.number}`;

  const text = escapeSlack(`${title}: ${prRef} "${n.title}" de ${n.author} - ${n.statusLabel} (${n.url})`);

  const fields = [
    { type: 'mrkdwn', text: `*Status:*\n${emoji} ${escapeSlack(n.statusLabel)}` },
    { type: 'mrkdwn', text: `*Autor:*\n${link(n.authorUrl, n.author)}` },
    { type: 'mrkdwn', text: `*PR:*\n${link(n.url, `#${n.number}`)}` },
    { type: 'mrkdwn', text: `*Branches:*\n\`${escapeSlack(n.headRef)}\` → \`${escapeSlack(n.baseRef)}\`` },
  ];

  if (n.reviewer) {
    fields.push({ type: 'mrkdwn', text: `*Revisor:*\n${link(n.reviewUrl, n.reviewer)}` });
  }

  const blocks = [
    { type: 'header', text: { type: 'plain_text', text: title.slice(0, 150), emoji: true } },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: `*${link(n.url, n.title)}*` },
    },
    { type: 'section', fields },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Abrir pull request' },
          url: n.url,
        },
      ],
    },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `${escapeSlack(n.repository)} • evento \`${escapeSlack(n.eventName)}\`${
            n.actor ? ` • por ${escapeSlack(n.actor)}` : ''
          }${n.draft ? ' • rascunho' : ''}`,
        },
      ],
    },
  ];

  return { text, blocks };
}

/**
 * Resposta compacta publicada dentro da thread do PR.
 * @param {ReturnType<import('./pull-request.js').toNotification>} n
 */
export function buildReply(n) {
  const emoji = STATUS_EMOJI[n.status] || ':bell:';
  const by = n.reviewer
    ? ` por ${link(n.reviewUrl, n.reviewer)}`
    : n.actor
      ? ` por ${escapeSlack(n.actor)}`
      : '';

  return {
    text: escapeSlack(`${n.statusLabel}: ${n.repository}#${n.number} "${n.title}"`),
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `${emoji} *${escapeSlack(n.statusLabel)}*${by}` } },
      {
        type: 'context',
        elements: [{ type: 'mrkdwn', text: `${link(n.url, `#${n.number}`)} • evento \`${escapeSlack(n.eventName)}\`` }],
      },
    ],
  };
}
