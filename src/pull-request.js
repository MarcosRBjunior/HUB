/**
 * Normaliza o payload do evento do GitHub em um modelo único de notificação.
 */

export const STATUS_LABELS = Object.freeze({
  opened: 'Aberto',
  reopened: 'Reaberto',
  ready_for_review: 'Pronto para revisão',
  review_requested: 'Revisão solicitada',
  closed: 'Fechado sem merge',
  merged: 'Merge realizado',
  approved: 'Aprovado',
  changes_requested: 'Alterações solicitadas',
  commented: 'Revisão com comentários',
  manual: 'Notificação manual',
});

/**
 * Resolve o status de negócio a partir do nome do evento e da ação.
 * Retorna `undefined` quando a combinação não é relevante.
 *
 * @param {string} eventName  ex.: pull_request, pull_request_review, workflow_dispatch
 * @param {object} payload    payload do evento
 */
export function resolveStatus(eventName, payload) {
  const action = payload?.action;

  if (eventName === 'pull_request' || eventName === 'pull_request_target') {
    if (action === 'closed') return payload.pull_request?.merged ? 'merged' : 'closed';
    if (['opened', 'reopened', 'ready_for_review', 'review_requested'].includes(action)) return action;
    return undefined;
  }

  if (eventName === 'pull_request_review') {
    if (action !== 'submitted') return undefined;
    const state = String(payload.review?.state || '').toLowerCase();
    if (['approved', 'changes_requested', 'commented'].includes(state)) return state;
    return undefined;
  }

  if (eventName === 'workflow_dispatch') return 'manual';

  return undefined;
}

/**
 * @param {object} pr       objeto pull_request do payload ou da API REST
 * @param {object} extras   { status, eventName, actor, repository, review, requestedReviewer }
 */
export function toNotification(pr, { status, eventName, actor, repository, review, requestedReviewer }) {
  if (!pr) throw new Error('Pull request ausente no contexto do evento.');

  return {
    status,
    statusLabel: STATUS_LABELS[status] || status,
    eventName,
    actor: actor || undefined,
    repository: repository || pr.base?.repo?.full_name,
    number: pr.number,
    id: pr.id,
    title: pr.title,
    url: pr.html_url,
    author: pr.user?.login,
    authorUrl: pr.user?.html_url,
    draft: Boolean(pr.draft),
    createdAt: pr.created_at,
    baseRef: pr.base?.ref,
    headRef: pr.head?.ref,
    isFork: Boolean(pr.head?.repo && pr.base?.repo && pr.head.repo.full_name !== pr.base.repo.full_name),
    reviewer: review?.user?.login,
    reviewUrl: review?.html_url,
    requestedReviewer: requestedReviewer?.login || requestedReviewer?.name || undefined,
  };
}
