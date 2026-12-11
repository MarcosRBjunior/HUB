/**
 * Executa a Action localmente simulando um evento.
 * Uso: node scripts/run-local.mjs tests/fixtures/pull_request.opened.json pull_request
 * Variáveis lidas de .env (opcional): SLACK_TOKEN, SLACK_CHANNEL_ID, DRY_RUN.
 */
import { existsSync, readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

if (existsSync('.env')) process.loadEnvFile('.env');

const [fixture = 'tests/fixtures/pull_request.opened.json', eventName = 'pull_request'] = process.argv.slice(2);
const payload = JSON.parse(readFileSync(fixture, 'utf8'));
const dir = mkdtempSync(join(tmpdir(), 'slack-pr-notify-'));
const summary = join(dir, 'summary.md');
writeFileSync(summary, '');

const env = {
  ...process.env,
  GITHUB_EVENT_NAME: eventName,
  GITHUB_EVENT_PATH: resolve(fixture),
  GITHUB_REPOSITORY: payload.repository?.full_name || 'octo-org/octo-repo',
  GITHUB_ACTOR: payload.sender?.login || 'local-user',
  GITHUB_STEP_SUMMARY: summary,
  'INPUT_SLACK-TOKEN': process.env.SLACK_TOKEN || '',
  'INPUT_SLACK-CHANNEL-ID': process.env.SLACK_CHANNEL_ID || '',
  'INPUT_DRY-RUN': process.env.DRY_RUN || 'true',
  INPUT_TITLE: process.env.TITLE || '',
};

const result = spawnSync(process.execPath, ['dist/index.mjs'], { env, stdio: 'inherit' });
console.log(`\nResumo do job:\n${readFileSync(summary, 'utf8')}`);
process.exit(result.status ?? 1);
