import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postMessage, SlackError } from '../src/slack.js';

const message = { text: 't', blocks: [] };

test('chama chat.postMessage com canal, texto e blocos', async () => {
  let args;
  const client = { chat: { postMessage: async (a) => { args = a; return { ok: true, ts: '1.2', channel: 'C1' }; } } };
  const result = await postMessage({ token: 'xoxb', channel: 'C1', message, client });
  assert.deepEqual(result, { ts: '1.2', channel: 'C1' });
  assert.equal(args.channel, 'C1');
  assert.equal(args.unfurl_links, false);
});

test('traduz códigos de erro do Slack', async () => {
  const client = { chat: { postMessage: async () => { const e = new Error('x'); e.data = { error: 'channel_not_found' }; throw e; } } };
  await assert.rejects(postMessage({ token: 'xoxb', channel: 'C1', message, client }), (error) => {
    assert.ok(error instanceof SlackError);
    assert.equal(error.code, 'channel_not_found');
    assert.match(error.message, /Canal não encontrado/);
    return true;
  });
});
