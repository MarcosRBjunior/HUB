import { readFileSync } from 'node:fs';

export function loadFixture(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));
}

/** Implementação falsa de @actions/core que grava tudo em memória. */
export function fakeCore(inputs = {}) {
  const state = { outputs: {}, info: [], warnings: [], failed: undefined, secrets: [], summary: [] };
  const summary = {
    addHeading(text) { state.summary.push(text); return summary; },
    addTable(rows) { state.summary.push(rows); return summary; },
    async write() { return summary; },
  };
  return {
    state,
    summary,
    getInput: (name) => inputs[name] ?? '',
    setOutput: (name, value) => { state.outputs[name] = value; },
    setSecret: (value) => { state.secrets.push(value); },
    setFailed: (message) => { state.failed = message; },
    info: (message) => { state.info.push(message); },
    warning: (message) => { state.warnings.push(message); },
    startGroup: () => {},
    endGroup: () => {},
  };
}

export function context(eventName, payload) {
  return {
    eventName,
    payload,
    actor: payload?.sender?.login || 'octocat',
    repo: { owner: 'octo-org', repo: 'octo-repo' },
  };
}

/** Cliente do Slack falso: registra chamadas e devolve respostas configuráveis. */
export function fakeSlack({ history = [], historyError, postError, updateError, pages } = {}) {
  const calls = { posts: [], history: [], updates: [] };
  const client = {
    chat: {
      postMessage: async (args) => {
        calls.posts.push(args);
        if (postError) throw postError;
        return { ok: true, ts: `1700000000.000${calls.posts.length}`, channel: args.channel };
      },
      update: async (args) => {
        calls.updates.push(args);
        if (updateError) throw updateError;
        return { ok: true, ts: args.ts, channel: args.channel };
      },
    },
    conversations: {
      history: async (args) => {
        calls.history.push(args);
        if (historyError) throw historyError;
        if (pages) return pages[calls.history.length - 1];
        return { messages: history, response_metadata: {} };
      },
    },
  };
  return { calls, client };
}

export function slackApiError(code) {
  const error = new Error(code);
  error.data = { error: code };
  return error;
}
