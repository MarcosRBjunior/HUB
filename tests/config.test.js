import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, ConfigError, DEFAULT_NOTIFY_ON } from '../src/config.js';

const base = { 'slack-token': 'xoxb-123', 'slack-channel-id': 'C0123456789' };
const from = (inputs) => (name) => inputs[name] ?? '';

test('usa valores padrão quando inputs opcionais estão vazios', () => {
  const cfg = readConfig(from(base));
  assert.deepEqual(cfg.notifyOn, [...DEFAULT_NOTIFY_ON]);
  assert.equal(cfg.dryRun, false);
  assert.equal(cfg.failOnError, true);
  assert.equal(cfg.includeDrafts, false);
  assert.equal(cfg.title, 'Atualização de Pull Request');
});

test('aceita notify-on separado por vírgula ou espaço', () => {
  const cfg = readConfig(from({ ...base, 'notify-on': 'opened, merged approved' }));
  assert.deepEqual(cfg.notifyOn, ['opened', 'merged', 'approved']);
});

test('rejeita valor desconhecido em notify-on', () => {
  assert.throws(() => readConfig(from({ ...base, 'notify-on': 'opened,rejected' })), ConfigError);
});

test('exige channel id válido fora do dry-run', () => {
  assert.throws(() => readConfig(from({ ...base, 'slack-channel-id': '' })), /obrigatório/);
  assert.throws(() => readConfig(from({ ...base, 'slack-channel-id': '#geral' })), /inválido/);
});

test('rejeita token que não é bot token', () => {
  assert.throws(() => readConfig(from({ ...base, 'slack-token': 'xoxp-abc' })), /xoxb-/);
});

test('dry-run dispensa token e canal', () => {
  const cfg = readConfig(from({ 'dry-run': 'true' }));
  assert.equal(cfg.dryRun, true);
});

test('valida booleanos e pr-number', () => {
  assert.throws(() => readConfig(from({ ...base, 'dry-run': 'talvez' })), /true ou false/);
  assert.throws(() => readConfig(from({ ...base, 'pr-number': '-3' })), /inteiro positivo/);
  assert.equal(readConfig(from({ ...base, 'pr-number': '7' })).prNumber, 7);
});

test('thread ligado por padrão e pode ser desligado', () => {
  assert.equal(readConfig(from(base)).thread, true);
  assert.equal(readConfig(from({ ...base, thread: 'false' })).thread, false);
});

test('modo, update-parent, stale-days e reminder-when-empty', () => {
  const cfg = readConfig(from(base));
  assert.equal(cfg.mode, 'notify');
  assert.equal(cfg.updateParent, true);
  assert.equal(cfg.staleDays, 2);
  assert.equal(cfg.reminderWhenEmpty, false);
  assert.equal(readConfig(from({ ...base, mode: 'stale-reminder', 'stale-days': '0' })).staleDays, 0);
  assert.throws(() => readConfig(from({ ...base, mode: 'outro' })), /mode/);
  assert.throws(() => readConfig(from({ ...base, 'stale-days': '-1' })), /stale-days/);
});

test('review_requested faz parte do padrão de notify-on', () => {
  assert.ok(readConfig(from(base)).notifyOn.includes('review_requested'));
});
