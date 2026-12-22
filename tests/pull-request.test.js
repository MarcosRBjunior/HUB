import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveStatus, toNotification } from '../src/pull-request.js';
import { loadFixture } from './helpers.js';

test('resolve status dos eventos pull_request', () => {
  assert.equal(resolveStatus('pull_request', { action: 'opened' }), 'opened');
  assert.equal(resolveStatus('pull_request', { action: 'reopened' }), 'reopened');
  assert.equal(resolveStatus('pull_request', { action: 'ready_for_review' }), 'ready_for_review');
  assert.equal(resolveStatus('pull_request', { action: 'closed', pull_request: { merged: true } }), 'merged');
  assert.equal(resolveStatus('pull_request', { action: 'closed', pull_request: { merged: false } }), 'closed');
  assert.equal(resolveStatus('pull_request', { action: 'synchronize' }), undefined);
});

test('resolve status de revisões (aprovado / alterações solicitadas)', () => {
  const review = (state) => ({ action: 'submitted', review: { state } });
  assert.equal(resolveStatus('pull_request_review', review('APPROVED')), 'approved');
  assert.equal(resolveStatus('pull_request_review', review('changes_requested')), 'changes_requested');
  assert.equal(resolveStatus('pull_request_review', review('commented')), 'commented');
  assert.equal(resolveStatus('pull_request_review', { action: 'dismissed', review: { state: 'approved' } }), undefined);
});

test('workflow_dispatch vira notificação manual e eventos alheios são ignorados', () => {
  assert.equal(resolveStatus('workflow_dispatch', {}), 'manual');
  assert.equal(resolveStatus('push', {}), undefined);
});

test('normaliza o PR com ID, título, autor e status', () => {
  const payload = loadFixture('pull_request.opened.json');
  const n = toNotification(payload.pull_request, {
    status: 'opened',
    eventName: 'pull_request',
    actor: 'octocat',
    repository: 'octo-org/octo-repo',
  });
  assert.equal(n.number, 42);
  assert.equal(n.id, 1234567890);
  assert.equal(n.author, 'octocat');
  assert.equal(n.statusLabel, 'Aberto');
  assert.equal(n.isFork, false);
});

test('detecta PR vindo de fork', () => {
  const pr = loadFixture('pull_request.opened.json').pull_request;
  pr.head.repo.full_name = 'terceiro/octo-repo';
  assert.equal(toNotification(pr, { status: 'opened' }).isFork, true);
});

test('falha quando não há PR', () => {
  assert.throws(() => toNotification(undefined, { status: 'opened' }), /ausente/);
});

test('revisão solicitada vira status próprio com o revisor pedido', () => {
  const payload = loadFixture('pull_request.review_requested.json');
  assert.equal(resolveStatus('pull_request', payload), 'review_requested');
  const n = toNotification(payload.pull_request, { status: 'review_requested', requestedReviewer: payload.requested_reviewer });
  assert.equal(n.requestedReviewer, 'revisora');
  assert.equal(n.statusLabel, 'Revisão solicitada');
});

test('revisão solicitada a um time usa o nome do time', () => {
  const pr = loadFixture('pull_request.opened.json').pull_request;
  assert.equal(toNotification(pr, { status: 'review_requested', requestedReviewer: { name: 'backend' } }).requestedReviewer, 'backend');
});
