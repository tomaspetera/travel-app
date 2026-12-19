// Číselné proměnné prostředí (server/config.js num): chybějící, prázdná, nečíselná nebo záporná hodnota → výchozí.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const { num } = await import('../server/config.js');

test('num: platné číslo (i 0 = vypnuto) se vezme, cokoli jiného → výchozí', () => {
  assert.equal(num('12', 40), 12);
  assert.equal(num(' 12 ', 40), 12);
  assert.equal(num('0', 40), 0, '0 = bez limitu je záměr');
  assert.equal(num('1.5', 40), 1.5);
  for (const bad of [undefined, null, '', ' ', '\t', 'abc', 'Infinity', '-1', '-0.5']) assert.equal(num(bad, 40), 40, JSON.stringify(bad));
});

test('SEARCH_RATE_LIMIT z mezer nebo záporný: limit hledání zůstane výchozí (ne 0 = bez limitu, ne -1 = vše 429)', () => {
  const url = new URL('../server/config.js', import.meta.url).href;
  const code = `const { config } = await import(${JSON.stringify(url)}); console.log(JSON.stringify([config.searchesPer10Min, config.rechecksPer10Min, config.maxOrigins, config.port]));`;
  for (const [limit, origins, port] of [[' ', '  ', ' '], ['-1', '-3', '-80']]) {
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], {
      cwd: fileURLToPath(new URL('..', import.meta.url)),
      env: { ...process.env, SEARCH_RATE_LIMIT: limit, MAX_ORIGINS: origins, PORT: port },
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout), [40, 120, 8, 8080], JSON.stringify(limit));
  }
});
