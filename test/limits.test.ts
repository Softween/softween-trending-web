import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { networkOf, take } from '../src/lib/limits.ts';

function memoryDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE rate_limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, expires_at TEXT NOT NULL)');
  return { prepare: (sql: string) => ({ bind: (...p: (string | number)[]) => ({ first: async () => db.prepare(sql).get(...p) ?? null }) }) } as never;
}
const from = (ip: string) => new Request('https://trends.softween.com', { headers: { 'cf-connecting-ip': ip } });

test('gives exactly the limit, also when requests run at once, and starts again in the next window', async () => {
  const db = memoryDb();
  const now = Date.UTC(2026, 11, 30, 12);
  const answers = await Promise.all(Array.from({ length: 8 }, () => take(db, 'sub:total', 3, 86400, now)));
  assert.equal(answers.filter(Boolean).length, 3);
  assert.equal(await take(db, 'sub:total', 3, 86400, now + 86_400_000), true);
});

test('refuses when the counter cannot be read', async () => {
  const broken = { prepare: () => { throw new Error('D1 down'); } } as never;
  assert.equal(await take(broken, 'k', 3, 60), false);
});

test('counts an IPv6 /64 as one network', () => {
  assert.equal(networkOf(from('2001:db8:0:12::1')), networkOf(from('2001:0db8:0000:0012:aaaa:bbbb:cccc:dddd')));
  assert.notEqual(networkOf(from('2001:db8:0:13::1')), networkOf(from('2001:db8:0:12::1')));
  assert.equal(networkOf(from('203.0.113.7')), '203.0.113.7');
});
