import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage, buildReminder, buildReply, escapeSlack } from '../src/message.js';
import { toNotification } from '../src/pull-request.js';
import { loadFixture } from './helpers.js';

const notification = () =>
  toNotification(loadFixture('pull_request.opened.json').pull_request, {
    status: 'opened',
    eventName: 'pull_request',
    actor: 'octocat',
    repository: 'octo-org/octo-repo',
  });

test('escapa caracteres especiais do Slack', () => {
  assert.equal(escapeSlack('a <b> & c'), 'a &lt;b&gt; &amp; c');
});

test('mensagem contém número, título, autor, status e link do PR', () => {
  const { text, blocks } = buildMessage(notification(), { title: 'Novo PR' });
  const all = JSON.stringify(blocks);
  assert.match(text, /#42/);
  assert.match(text, /octocat/);
  assert.match(text, /Aberto/);
  assert.match(text, /https:\/\/github.com\/octo-org\/octo-repo\/pull\/42/);
  assert.doesNotMatch(all, /1234567890/);
  assert.match(all, /&lt;validação&gt; &amp; testes/);
  assert.equal(blocks[0].text.text, 'Novo PR');
  assert.equal(blocks.find((b) => b.type === 'actions').elements[0].url, 'https://github.com/octo-org/octo-repo/pull/42');
});

test('inclui revisor quando presente', () => {
  const n = { ...notification(), reviewer: 'revisora', reviewUrl: 'https://x/review' };
  assert.match(JSON.stringify(buildMessage(n, { title: 't' }).blocks), /revisora/);
});

test('resposta de thread é compacta e mostra status e revisor', () => {
  const n = { ...notification(), status: 'approved', statusLabel: 'Aprovado', reviewer: 'revisora', reviewUrl: 'https://x/r' };
  const { text, blocks } = buildReply(n);
  assert.match(text, /Aprovado/);
  assert.match(blocks[0].text.text, /:white_check_mark: \*Aprovado\* por <https:\/\/x\/r\|revisora>/);
  assert.equal(blocks.length, 2);
});

test('resposta de thread usa o ator quando não há revisor', () => {
  const { blocks } = buildReply({ ...notification(), status: 'merged', statusLabel: 'Merge realizado' });
  assert.match(blocks[0].text.text, /por octocat/);
});

test('mensagem e resposta mostram a quem a revisão foi solicitada', () => {
  const n = { ...notification(), status: 'review_requested', statusLabel: 'Revisão solicitada', requestedReviewer: 'revisora' };
  assert.match(JSON.stringify(buildMessage(n, { title: 't' }).blocks), /Revisão solicitada a:\*\\nrevisora/);
  assert.match(buildReply(n).blocks[0].text.text, /\*Revisão solicitada\* a revisora por octocat/);
});

test('lembrete lista PRs com idade, autor e link', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const pulls = [
    { number: 7, title: 'Corrige <bug>', html_url: 'https://x/7', user: { login: 'ana' }, created_at: '2026-12-15T12:00:00Z' },
  ];
  const { text, blocks } = buildReminder(pulls, { repository: 'o/r', staleDays: 2, now });
  assert.match(text, /1 PR aguardando revisão há 2 dia\(s\) ou mais em o\/r/);
  assert.match(blocks[2].text.text, /<https:\/\/x\/7\|#7 Corrige &lt;bug&gt;> de ana, aberto há 5 dia\(s\)/);
});

test('lembrete corta a lista e avisa quantos ficaram de fora', () => {
  const now = Date.now();
  const pulls = Array.from({ length: 3 }, (_, i) => ({ number: i, title: 't', html_url: 'u', user: { login: 'a' }, created_at: new Date(now).toISOString() }));
  assert.match(buildReminder(pulls, { repository: 'o/r', staleDays: 0, now, limit: 2 }).blocks[2].text.text, /e mais 1/);
});

test('lembrete vazio informa que não há PRs', () => {
  assert.match(buildReminder([], { repository: 'o/r', staleDays: 2, now: Date.now() }).text, /Nenhum PR/);
});
