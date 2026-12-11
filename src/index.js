import * as core from '@actions/core';
import * as github from '@actions/github';
import { run } from './run.js';

async function fetchPullRequest({ githubToken, githubApiUrl, owner, repo, number }) {
  if (!githubToken) throw new Error('Input "github-token" é necessário para buscar o PR pela API.');
  const octokit = github.getOctokit(githubToken, githubApiUrl ? { baseUrl: githubApiUrl } : {});
  const { data } = await octokit.rest.pulls.get({ owner, repo, pull_number: number });
  return data;
}

run({ core, context: github.context, fetchPullRequest }).catch((error) => {
  core.setFailed(`Erro inesperado: ${error?.message || error}`);
});
