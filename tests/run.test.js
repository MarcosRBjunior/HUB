import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/run.js';
import { METADATA_EVENT_TYPE } from '../src/slack.js';
import { context, fakeCore, fakeSlack, loadFixture, slackApiError } from './helpers.js';

const inputs = { 'slack-token': 'xoxb-secret', 'slack-channel-id': 'C0123456789' };
const noFetch = async () => { throw new Error('não deveria buscar'); };
const noSlack = () => assert.fail('não deveria criar cliente do Slack');
const parentOf42 = {
  ts: '1699999999.0001',
  metadata: { event_type: METADATA_EVENT_TYPE, event_payload: { repository: 'octo-org/octo-repo', pr_number: 42 } },
};

function exec({ coreInputs = inputs, eventName = 'pull_request', payload, slack = fakeSlack(), fetchPullRequest = noFetch } = {}) {
  const core = fakeCore(coreInputs);
  const promise = run({
    core,
    context: context(eventName, payload ?? loadFixture('pull_request.opened.json')),
    fetchPullRequest,
    createClient: (token) => { slack.token = token; return slack.client; },
  });
  return promise.then((result) => ({ result, core, slack }));
}

test('primeira notificação do PR vira mensagem principal com metadados', async () => {
  const { result, core, slack } = await exec();
  assert.equal(result.outcome, 'sent');
  assert.equal(slack.token, 'xoxb-secret');
  const post = slack.calls.posts[0];
  assert.equal(post.channel, 'C0123456789');
  assert.equal(post.thread_ts, undefined);
  assert.deepEqual(post.metadata.event_payload, { repository: 'octo-org/octo-repo', pr_number: 42 });
  assert.equal(slack.calls.history[0].oldest, String(Date.parse('2026-12-10T12:00:00Z') / 1000 - 60));
  assert.equal(core.state.outputs['message-ts'], '1700000000.0001');
  assert.equal(core.state.outputs['thread-ts'], '1700000000.0001');
  assert.equal(core.state.outputs.status, 'opened');
  assert.ok(core.state.secrets.includes('xoxb-secret'));
  assert.ok(core.state.info.some((line) => line === 'author: octocat'));
  assert.equal(core.state.failed, undefined);
});

test('evento seguinte do mesmo PR responde na thread com mensagem compacta', async () => {
  const slack = fakeSlack({ history: [parentOf42] });
  const { core } = await exec({
    eventName: 'pull_request_review',
    payload: loadFixture('pull_request_review.approved.json'),
    slack,
  });
  const post = slack.calls.posts[0];
  assert.equal(post.thread_ts, '1699999999.0001');
  assert.equal(post.metadata, undefined);
  assert.match(post.text, /Aprovado/);
  assert.match(JSON.stringify(post.blocks), /revisora/);
  assert.equal(core.state.outputs['thread-ts'], '1699999999.0001');
});

test('thread=false não consulta histórico nem grava metadados', async () => {
  const slack = fakeSlack({ history: [parentOf42] });
  await exec({ coreInputs: { ...inputs, thread: 'false' }, slack });
  assert.equal(slack.calls.history.length, 0);
  assert.equal(slack.calls.posts[0].thread_ts, undefined);
  assert.equal(slack.calls.posts[0].metadata, undefined);
});

test('sem escopo de histórico: avisa e envia mensagem avulsa', async () => {
  const slack = fakeSlack({ historyError: slackApiError('missing_scope') });
  const { result, core } = await exec({ slack });
  assert.equal(result.outcome, 'sent');
  assert.equal(core.state.failed, undefined);
  assert.match(core.state.warnings[0], /channels:history/);
  assert.equal(slack.calls.posts[0].thread_ts, undefined);
});

test('notify-on filtra antes de qualquer chamada ao Slack', async () => {
  const core = fakeCore({ ...inputs, 'notify-on': 'merged' });
  const result = await run({ core, context: context('pull_request', loadFixture('pull_request.opened.json')), fetchPullRequest: noFetch, createClient: noSlack });
  assert.equal(result.outcome, 'filtered');
});

test('dry-run só registra', async () => {
  const core = fakeCore({ 'dry-run': 'true' });
  const result = await run({ core, context: context('pull_request', loadFixture('pull_request.opened.json')), fetchPullRequest: noFetch, createClient: noSlack });
  assert.equal(result.outcome, 'dry-run');
  assert.equal(core.state.failed, undefined);
});

test('rascunho é ignorado por padrão', async () => {
  const payload = loadFixture('pull_request.opened.json');
  payload.pull_request.draft = true;
  const core = fakeCore(inputs);
  const result = await run({ core, context: context('pull_request', payload), fetchPullRequest: noFetch, createClient: noSlack });
  assert.equal(result.outcome, 'draft-skipped');
});

test('workflow_dispatch busca o PR pelo número', async () => {
  let asked;
  const pr = loadFixture('pull_request.opened.json').pull_request;
  const { result } = await exec({
    coreInputs: { ...inputs, 'pr-number': '42', 'github-token': 'ghs_x' },
    eventName: 'workflow_dispatch',
    payload: {},
    fetchPullRequest: async (args) => { asked = args; return pr; },
  });
  assert.equal(asked.number, 42);
  assert.equal(asked.owner, 'octo-org');
  assert.equal(result.outcome, 'sent');
});

test('workflow_dispatch sem pr-number falha com mensagem clara', async () => {
  const core = fakeCore(inputs);
  await run({ core, context: context('workflow_dispatch', {}), fetchPullRequest: noFetch, createClient: noSlack });
  assert.match(core.state.failed, /pr-number/);
});

test('PR de fork sem token gera aviso e não falha', async () => {
  const payload = loadFixture('pull_request.opened.json');
  payload.pull_request.head.repo.full_name = 'terceiro/octo-repo';
  const core = fakeCore({ 'slack-channel-id': 'C0123456789' });
  const result = await run({ core, context: context('pull_request', payload), fetchPullRequest: noFetch, createClient: noSlack });
  assert.equal(result.outcome, 'skipped-no-token');
  assert.equal(core.state.failed, undefined);
  assert.equal(core.state.warnings.length, 1);
});

test('erro do Slack falha o job por padrão e vira aviso com fail-on-error=false', async () => {
  const strict = await exec({ slack: fakeSlack({ postError: slackApiError('not_in_channel') }) });
  assert.match(strict.core.state.failed, /não é membro do canal/);

  const lenient = await exec({
    coreInputs: { ...inputs, 'fail-on-error': 'false' },
    slack: fakeSlack({ postError: slackApiError('not_in_channel') }),
  });
  assert.equal(lenient.core.state.failed, undefined);
  assert.equal(lenient.core.state.warnings.length, 1);
});

test('configuração inválida falha antes de qualquer envio', async () => {
  const core = fakeCore({ ...inputs, 'slack-channel-id': '#geral' });
  const result = await run({ core, context: context('pull_request', {}), fetchPullRequest: noFetch, createClient: noSlack });
  assert.equal(result.outcome, 'invalid-config');
});

test('evento seguinte atualiza a mensagem principal com o status atual', async () => {
  const slack = fakeSlack({ history: [parentOf42] });
  const payload = loadFixture('pull_request.opened.json');
  payload.action = 'closed';
  payload.pull_request.merged = true;
  await exec({ payload, slack });
  assert.equal(slack.calls.updates.length, 1);
  const update = slack.calls.updates[0];
  assert.equal(update.ts, '1699999999.0001');
  assert.match(update.text, /Merge realizado/);
  assert.deepEqual(update.metadata.event_payload, { repository: 'octo-org/octo-repo', pr_number: 42 });
});

test('update-parent=false e disparo manual não alteram a mensagem principal', async () => {
  const off = fakeSlack({ history: [parentOf42] });
  await exec({ coreInputs: { ...inputs, 'update-parent': 'false' }, slack: off });
  assert.equal(off.calls.updates.length, 0);

  const manual = fakeSlack({ history: [parentOf42] });
  await exec({
    coreInputs: { ...inputs, 'pr-number': '42', 'github-token': 'ghs_x' },
    eventName: 'workflow_dispatch',
    payload: {},
    fetchPullRequest: async () => loadFixture('pull_request.opened.json').pull_request,
    slack: manual,
  });
  assert.equal(manual.calls.posts[0].thread_ts, '1699999999.0001');
  assert.equal(manual.calls.updates.length, 0);
});

test('falha ao atualizar a mensagem principal vira aviso', async () => {
  const slack = fakeSlack({ history: [parentOf42], updateError: slackApiError('cant_update_message') });
  const { result, core } = await exec({ slack });
  assert.equal(result.outcome, 'sent');
  assert.equal(core.state.failed, undefined);
  assert.match(core.state.warnings[0], /mensagem principal/);
});

test('revisão solicitada responde na thread citando o revisor', async () => {
  const slack = fakeSlack({ history: [parentOf42] });
  await exec({ payload: loadFixture('pull_request.review_requested.json'), slack });
  assert.match(JSON.stringify(slack.calls.posts[0].blocks), /Revisão solicitada\* a revisora/);
});
