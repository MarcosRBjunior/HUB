import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/run.js';
import { SlackError } from '../src/slack.js';
import { context, fakeCore, loadFixture } from './helpers.js';

const inputs = { 'slack-token': 'xoxb-secret', 'slack-channel-id': 'C0123456789' };
const okPost = async () => ({ ts: '1700000000.0001', channel: 'C0123456789' });
const noFetch = async () => { throw new Error('não deveria buscar'); };

test('PR aberto: registra, envia e expõe outputs', async () => {
  const core = fakeCore(inputs);
  let sent;
  const result = await run({
    core,
    context: context('pull_request', loadFixture('pull_request.opened.json')),
    fetchPullRequest: noFetch,
    post: async (args) => { sent = args; return okPost(); },
  });
  assert.equal(result.outcome, 'sent');
  assert.equal(sent.channel, 'C0123456789');
  assert.equal(core.state.outputs['message-ts'], '1700000000.0001');
  assert.equal(core.state.outputs.status, 'opened');
  assert.ok(core.state.secrets.includes('xoxb-secret'));
  assert.ok(core.state.info.some((line) => line === 'author: octocat'));
  assert.equal(core.state.failed, undefined);
});

test('aprovação via pull_request_review inclui revisor', async () => {
  const core = fakeCore(inputs);
  let sent;
  await run({
    core,
    context: context('pull_request_review', loadFixture('pull_request_review.approved.json')),
    fetchPullRequest: noFetch,
    post: async (args) => { sent = args; return okPost(); },
  });
  assert.match(sent.message.text, /Aprovado/);
  assert.match(JSON.stringify(sent.message.blocks), /revisora/);
});

test('status fora de notify-on não envia', async () => {
  const core = fakeCore({ ...inputs, 'notify-on': 'merged' });
  const result = await run({
    core,
    context: context('pull_request', loadFixture('pull_request.opened.json')),
    fetchPullRequest: noFetch,
    post: () => assert.fail('não deveria enviar'),
  });
  assert.equal(result.outcome, 'filtered');
});

test('dry-run só registra', async () => {
  const core = fakeCore({ 'dry-run': 'true' });
  const result = await run({
    core,
    context: context('pull_request', loadFixture('pull_request.opened.json')),
    fetchPullRequest: noFetch,
    post: () => assert.fail('não deveria enviar'),
  });
  assert.equal(result.outcome, 'dry-run');
  assert.equal(core.state.failed, undefined);
});

test('rascunho é ignorado por padrão', async () => {
  const payload = loadFixture('pull_request.opened.json');
  payload.pull_request.draft = true;
  const core = fakeCore(inputs);
  const result = await run({ core, context: context('pull_request', payload), fetchPullRequest: noFetch, post: okPost });
  assert.equal(result.outcome, 'draft-skipped');
});

test('workflow_dispatch busca o PR pelo número', async () => {
  const core = fakeCore({ ...inputs, 'pr-number': '42', 'github-token': 'ghs_x' });
  let asked;
  const pr = loadFixture('pull_request.opened.json').pull_request;
  const result = await run({
    core,
    context: context('workflow_dispatch', {}),
    fetchPullRequest: async (args) => { asked = args; return pr; },
    post: okPost,
  });
  assert.equal(asked.number, 42);
  assert.equal(asked.owner, 'octo-org');
  assert.equal(result.outcome, 'sent');
});

test('workflow_dispatch sem pr-number falha com mensagem clara', async () => {
  const core = fakeCore(inputs);
  await run({ core, context: context('workflow_dispatch', {}), fetchPullRequest: noFetch, post: okPost });
  assert.match(core.state.failed, /pr-number/);
});

test('PR de fork sem token gera aviso e não falha', async () => {
  const payload = loadFixture('pull_request.opened.json');
  payload.pull_request.head.repo.full_name = 'terceiro/octo-repo';
  const core = fakeCore({ 'slack-channel-id': 'C0123456789' });
  const result = await run({ core, context: context('pull_request', payload), fetchPullRequest: noFetch, post: okPost });
  assert.equal(result.outcome, 'skipped-no-token');
  assert.equal(core.state.failed, undefined);
  assert.equal(core.state.warnings.length, 1);
});

test('erro do Slack falha o job por padrão e vira aviso com fail-on-error=false', async () => {
  const failing = async () => { throw new SlackError('not_in_channel'); };
  const payload = loadFixture('pull_request.opened.json');

  const strict = fakeCore(inputs);
  await run({ core: strict, context: context('pull_request', payload), fetchPullRequest: noFetch, post: failing });
  assert.match(strict.state.failed, /não é membro do canal/);

  const lenient = fakeCore({ ...inputs, 'fail-on-error': 'false' });
  await run({ core: lenient, context: context('pull_request', payload), fetchPullRequest: noFetch, post: failing });
  assert.equal(lenient.state.failed, undefined);
  assert.equal(lenient.state.warnings.length, 1);
});

test('configuração inválida falha antes de qualquer envio', async () => {
  const core = fakeCore({ ...inputs, 'slack-channel-id': '#geral' });
  const result = await run({ core, context: context('pull_request', {}), fetchPullRequest: noFetch, post: okPost });
  assert.equal(result.outcome, 'invalid-config');
});
