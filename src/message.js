/**
 * Monta a mensagem do Slack (texto de fallback + Block Kit).
 */

const STATUS_EMOJI = Object.freeze({
  opened: ':large_green_circle:',
  reopened: ':arrows_counterclockwise:',
  ready_for_review: ':eyes:',
  review_requested: ':mag:',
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

  if (n.requestedReviewer) {
    fields.push({ type: 'mrkdwn', text: `*Revisão solicitada a:*\n${escapeSlack(n.requestedReviewer)}` });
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
  const target = n.requestedReviewer ? ` a ${escapeSlack(n.requestedReviewer)}` : '';
  const by = n.reviewer
    ? ` por ${link(n.reviewUrl, n.reviewer)}`
    : n.actor
      ? ` por ${escapeSlack(n.actor)}`
      : '';

  return {
    text: escapeSlack(`${n.statusLabel}: ${n.repository}#${n.number} "${n.title}"`),
    blocks: [
      { type: 'section', text: { type: 'mrkdwn', text: `${emoji} *${escapeSlack(n.statusLabel)}*${target}${by}` } },
      {
        type: 'context',
        elements: [{ type: 'mrkdwn', text: `${link(n.url, `#${n.number}`)} • evento \`${escapeSlack(n.eventName)}\`` }],
      },
    ],
  };
}

function ageInDays(createdAt, now) {
  return Math.floor((now - Date.parse(createdAt)) / 86_400_000);
}

/**
 * Lembrete com a lista de PRs abertos sem revisão.
 * @param {{ number: number, title: string, html_url: string, user?: { login: string }, created_at: string }[]} pulls
 * @param {{ repository: string, staleDays: number, now: number, limit?: number }} options
 */
export function buildReminder(pulls, { repository, staleDays, now, limit = 20 }) {
  if (pulls.length === 0) {
    return {
      text: escapeSlack(`Nenhum PR aguardando revisão em ${repository}.`),
      blocks: [
        { type: 'section', text: { type: 'mrkdwn', text: `:tada: Nenhum PR aguardando revisão em *${escapeSlack(repository)}*.` } },
      ],
    };
  }

  const plural = pulls.length === 1 ? 'PR aguardando' : 'PRs aguardando';
  const header = `${pulls.length} ${plural} revisão há ${staleDays} dia(s) ou mais em ${repository}`;
  const lines = pulls.slice(0, limit).map((pr) => {
    const days = ageInDays(pr.created_at, now);
    const title = pr.title.length > 80 ? `${pr.title.slice(0, 79)}…` : pr.title;
    return `• ${link(pr.html_url, `#${pr.number} ${title}`)} de ${escapeSlack(pr.user?.login)}, aberto há ${days} dia(s)`;
  });
  if (pulls.length > limit) lines.push(`…e mais ${pulls.length - limit}.`);

  return {
    text: escapeSlack(header),
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: 'PRs aguardando revisão', emoji: true } },
      { type: 'section', text: { type: 'mrkdwn', text: `:hourglass_flowing_sand: *${escapeSlack(header)}*` } },
      { type: 'section', text: { type: 'mrkdwn', text: lines.join('\n') } },
    ],
  };
}
