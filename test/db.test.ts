import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { getWeeklyReport, searchRepos } from '../src/lib/db.ts';

type Value = string | number;
function memoryDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE trending_snapshots (id TEXT, date TEXT, repo_count INTEGER);
    CREATE TABLE trending_repos (snapshot_id TEXT, full_name TEXT, description TEXT, language TEXT, stars INTEGER, ai_summary TEXT, repo_meta TEXT, created_at TEXT)`);
  const statement = (sql: string, params: Value[] = []) => ({
    bind: (...p: Value[]) => statement(sql, p),
    first: async () => db.prepare(sql).get(...params) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...params) }),
  });
  const day = (date: string, repos: Array<[name: string, language: string]>) => {
    db.prepare('INSERT INTO trending_snapshots VALUES (?, ?, ?)').run(date, date, repos.length);
    for (const [name, language] of repos) {
      db.prepare('INSERT INTO trending_repos VALUES (?, ?, ?, ?, 1, NULL, NULL, ?)').run(date, name, `seen ${date}`, language, date);
    }
  };
  return { d1: { prepare: statement } as never, day };
}
const many = (prefix: string, count: number, language: string) =>
  Array.from({ length: count }, (_, i): [string, string] => [`${prefix}/${i}`, language]);

test('the weekly totals count every project and language of the listed days, not the 15 shown', async () => {
  const { d1, day } = memoryDb();
  day('2020-01-01', many('old', 5, 'Perl'));
  for (let d = 2; d <= 7; d++) day(`2020-01-0${d}`, many('daily', 20, 'Go'));
  day('2020-01-08', [...many('daily', 20, 'Go'), ['one/rust', 'Rust'], ['no/language', '']]);

  const report = await getWeeklyReport(d1);
  assert.equal(report.snapshots.length, 7);
  assert.equal(report.topRepos.length, 15);
  assert.equal(report.repoCount, 22);
  assert.deepEqual(report.languages.map((l) => [l.language, l.count]), [['Go', 140], ['Rust', 1]]);
});

test('an empty database gives an empty week', async () => {
  const report = await getWeeklyReport(memoryDb().d1);
  assert.deepEqual(report, { snapshots: [], topRepos: [], repoCount: 0, languages: [] });
});

test('search lists a project once, with its newest row, and counts all matches', async () => {
  const { d1, day } = memoryDb();
  day('2020-01-01', many('repo', 4, 'Go'));
  day('2020-01-02', [['repo/0', 'Go']]);

  const { repos, total } = await searchRepos(d1, 'repo', 3);
  assert.equal(total, 4);
  assert.equal(new Set(repos.map((r) => r.full_name)).size, 3);
  assert.equal(repos[0].description, 'seen 2020-01-02');
  assert.deepEqual(await searchRepos(d1, 'nothing', 3), { repos: [], total: 0 });
});
