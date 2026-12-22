import * as core from '@actions/core';
import * as github from '@actions/github';
import { readConfig } from './config.js';
import { runReminder } from './reminder.js';
import { run } from './run.js';
import { createSlackClient } from './slack.js';

function octokitFor({ githubToken, githubApiUrl }) {
  if (!githubToken) throw new Error('Input "github-token" é necessário para consultar a API do GitHub.');
  return github.getOctokit(githubToken, githubApiUrl ? { baseUrl: githubApiUrl } : {});
}

async function fetchPullRequest({ owner, repo, number, ...cfg }) {
  const { data } = await octokitFor(cfg).rest.pulls.get({ owner, repo, pull_number: number });
  return data;
}

async function listOpenPulls({ owner, repo, ...cfg }) {
  const octokit = octokitFor(cfg);
  return octokit.paginate(octokit.rest.pulls.list, { owner, repo, state: 'open', per_page: 100 });
}

async function listReviews({ owner, repo, number, ...cfg }) {
  const octokit = octokitFor(cfg);
  return octokit.paginate(octokit.rest.pulls.listReviews, { owner, repo, pull_number: number, per_page: 100 });
}

async function main() {
  let mode = 'notify';
  try {
    mode = readConfig((name) => core.getInput(name)).mode;
  } catch {
    // run() reporta o erro de configuração com a mensagem completa.
  }

  if (mode === 'stale-reminder') {
    const config = readConfig((name) => core.getInput(name));
    if (config.slackToken) core.setSecret(config.slackToken);
    return runReminder({ core, config, context: github.context, listOpenPulls, listReviews, createClient: createSlackClient });
  }

  return run({ core, context: github.context, fetchPullRequest });
}

main().catch((error) => {
  core.setFailed(`Erro inesperado: ${error?.message || error}`);
});
