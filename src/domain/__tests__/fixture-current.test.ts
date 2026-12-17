/** The golden fixture must match what the prototype produces today. Re-run the harness after a design change. */
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';

test('fixtures/prototype.json is up to date with the prototype', () => {
  const root = path.resolve(__dirname, '../../..');
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'proto-')), 'prototype.json');
  execFileSync(process.execPath, [path.join(root, 'scripts/prototype-harness.cjs'), out]);
  expect(readFileSync(out, 'utf8')).toBe(readFileSync(path.join(__dirname, 'fixtures/prototype.json'), 'utf8'));
});
