import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isStale, runReminder } from '../src/reminder.js';
import { readConfig } from '../src/config.js';
import { context, fakeCore, fakeSlack, slackApiError } from './helpers.js';

const now = Date.parse('2026-12-20T12:00:00Z');
const day = 86_400_000;
const pr = (number, daysOld, extra = {}) => ({
  number,
  title: `PR ${number}`,
  html_url: `https://github.com/octo-org/octo-repo/pull/${number}`,
  user: { login: 'autor' },
  draft: false,
  created_at: new Date(now - daysOld * day).toISOString(),
  ...extra,
});
const baseInputs = { mode: 'stale-reminder', 'slack-token': 'xoxb-1', 'slack-channel-id': 'C0123456789' };

function exec({ inputs = baseInputs, pulls = [], reviews = {}, slack = fakeSlack(), listOpenPulls } = {}) {
  const core = fakeCore(inputs);
  const config = readConfig((name) => core.getInput(name));
  return runReminder({
    core,
    config,
    context: context('schedule', {}),
    listOpenPulls: listOpenPulls || (async () => pulls),
    listReviews: async ({ number }) => reviews[number] || [],
    createClient: () => slack.client,
    now,
  }).then((result) => ({ result, core, slack }));
}

test('isStale considera idade, rascunho e revisões de outras pessoas', () => {
  const opts = { staleDays: 2, includeDrafts: false, now };
  assert.equal(isStale(pr(1, 3), [], opts), true);
  assert.equal(isStale(pr(1, 1), [], opts), false);
  assert.equal(isStale(pr(1, 3, { draft: true }), [], opts), false);
  assert.equal(isStale(pr(1, 3, { draft: true }), [], { ...opts, includeDrafts: true }), true);
  assert.equal(isStale(pr(1, 3), [{ user: { login: 'autor' } }], opts), true);
  assert.equal(isStale(pr(1, 3), [{ user: { login: 'revisora' } }], opts), false);
});

test('envia lembrete só com PRs parados, do mais antigo para o mais novo', async () => {
  const { result, core, slack } = await exec({
    pulls: [pr(1, 3), pr(2, 10), pr(3, 0), pr(4, 5)],
    reviews: { 4: [{ user: { login: 'revisora' } }] },
  });
  assert.equal(result.outcome, 'sent');
  assert.equal(core.state.outputs['stale-count'], '2');
  const listing = slack.calls.posts[0].blocks[2].text.text;
  assert.ok(listing.indexOf('#2') < listing.indexOf('#1'));
  assert.doesNotMatch(listing, /#3|#4/);
});

test('sem PRs parados não envia nada por padrão', async () => {
  const { result, slack } = await exec({ pulls: [pr(1, 0)] });
  assert.equal(result.outcome, 'nothing-stale');
  assert.equal(slack.calls.posts.length, 0);
});

test('reminder-when-empty=true envia aviso de fila vazia', async () => {
  const { result, slack } = await exec({ inputs: { ...baseInputs, 'reminder-when-empty': 'true' } });
  assert.equal(result.outcome, 'sent');
  assert.match(slack.calls.posts[0].text, /Nenhum PR/);
});

test('dry-run monta o lembrete sem enviar', async () => {
  const { result, slack } = await exec({ inputs: { mode: 'stale-reminder', 'dry-run': 'true' }, pulls: [pr(1, 3)] });
  assert.equal(result.outcome, 'dry-run');
  assert.equal(slack.calls.posts.length, 0);
});

test('erro na API do GitHub falha com mensagem clara', async () => {
  const { result, core } = await exec({ listOpenPulls: async () => { throw new Error('Bad credentials'); } });
  assert.equal(result.outcome, 'github-error');
  assert.match(core.state.failed, /Bad credentials/);
});

test('erro do Slack respeita fail-on-error', async () => {
  const strict = await exec({ pulls: [pr(1, 3)], slack: fakeSlack({ postError: slackApiError('not_in_channel') }) });
  assert.match(strict.core.state.failed, /não é membro do canal/);
  const lenient = await exec({
    inputs: { ...baseInputs, 'fail-on-error': 'false' },
    pulls: [pr(1, 3)],
    slack: fakeSlack({ postError: slackApiError('not_in_channel') }),
  });
  assert.equal(lenient.core.state.failed, undefined);
});

test('sem token falha', async () => {
  const { result } = await exec({ inputs: { mode: 'stale-reminder', 'slack-channel-id': 'C0123456789' }, pulls: [pr(1, 3)] });
  assert.equal(result.outcome, 'missing-token');
});
