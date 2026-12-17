import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage, buildReply, escapeSlack } from '../src/message.js';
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
