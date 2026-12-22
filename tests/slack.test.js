import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findThreadTs, postMessage, SlackError, threadMetadata, updateMessage, METADATA_EVENT_TYPE } from '../src/slack.js';
import { fakeSlack, slackApiError } from './helpers.js';

const message = { text: 't', blocks: [] };
const parent = (ts, repository = 'octo-org/octo-repo', pr_number = 42, extra = {}) => ({
  ts,
  metadata: { event_type: METADATA_EVENT_TYPE, event_payload: { repository, pr_number } },
  ...extra,
});

test('postMessage envia canal, texto, blocos e metadados', async () => {
  const { client, calls } = fakeSlack();
  const result = await postMessage({ client, channel: 'C1', message, metadata: threadMetadata('o/r', 1) });
  assert.equal(result.channel, 'C1');
  assert.equal(calls.posts[0].unfurl_links, false);
  assert.deepEqual(calls.posts[0].metadata, { event_type: METADATA_EVENT_TYPE, event_payload: { repository: 'o/r', pr_number: 1 } });
  assert.equal('thread_ts' in calls.posts[0], false);
});

test('postMessage responde em thread quando recebe threadTs', async () => {
  const { client, calls } = fakeSlack();
  await postMessage({ client, channel: 'C1', message, threadTs: '123.456' });
  assert.equal(calls.posts[0].thread_ts, '123.456');
});

test('postMessage traduz códigos de erro do Slack', async () => {
  const { client } = fakeSlack({ postError: slackApiError('channel_not_found') });
  await assert.rejects(postMessage({ client, channel: 'C1', message }), (error) => {
    assert.ok(error instanceof SlackError);
    assert.equal(error.code, 'channel_not_found');
    assert.match(error.message, /Canal não encontrado/);
    return true;
  });
});

test('findThreadTs encontra a mensagem principal do PR pelos metadados', async () => {
  const { client, calls } = fakeSlack({
    history: [
      { ts: '5', text: 'outra coisa' },
      parent('4', 'octo-org/outro-repo'),
      parent('3', 'octo-org/octo-repo', 7),
      parent('2'),
    ],
  });
  const ts = await findThreadTs({ client, channel: 'C1', repository: 'octo-org/octo-repo', number: 42, oldest: '100' });
  assert.equal(ts, '2');
  assert.equal(calls.history[0].include_all_metadata, true);
  assert.equal(calls.history[0].oldest, '100');
});

test('findThreadTs fica com a mensagem mais antiga e ignora respostas de thread', async () => {
  const { client } = fakeSlack({
    history: [parent('9', undefined, undefined, { thread_ts: '1' }), parent('6'), parent('3')],
  });
  assert.equal(await findThreadTs({ client, channel: 'C1', repository: 'octo-org/octo-repo', number: 42 }), '3');
});

test('findThreadTs percorre páginas', async () => {
  const { client, calls } = fakeSlack({
    pages: [
      { messages: [{ ts: '9' }], response_metadata: { next_cursor: 'abc' } },
      { messages: [parent('1')], response_metadata: { next_cursor: '' } },
    ],
  });
  assert.equal(await findThreadTs({ client, channel: 'C1', repository: 'octo-org/octo-repo', number: 42 }), '1');
  assert.equal(calls.history[1].cursor, 'abc');
});

test('findThreadTs devolve undefined quando não há thread', async () => {
  const { client } = fakeSlack({ history: [] });
  assert.equal(await findThreadTs({ client, channel: 'C1', repository: 'o/r', number: 1 }), undefined);
});

test('findThreadTs explica escopo faltante', async () => {
  const { client } = fakeSlack({ historyError: slackApiError('missing_scope') });
  await assert.rejects(findThreadTs({ client, channel: 'C1', repository: 'o/r', number: 1 }), /channels:history/);
});

test('updateMessage reescreve a mensagem e traduz erros', async () => {
  const { client, calls } = fakeSlack();
  await updateMessage({ client, channel: 'C1', ts: '1.2', message, metadata: threadMetadata('o/r', 1) });
  assert.equal(calls.updates[0].ts, '1.2');
  assert.equal(calls.updates[0].metadata.event_payload.pr_number, 1);

  const failing = fakeSlack({ updateError: slackApiError('message_not_found') });
  await assert.rejects(updateMessage({ client: failing.client, channel: 'C1', ts: '1.2', message }), SlackError);
});
