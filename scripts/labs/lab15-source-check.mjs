import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import { validCredentials, validResult } from '../../src/lib/validation.ts';

const sourceBytes = fs.readFileSync(new URL('../../src/lib/validation.ts', import.meta.url));
const sourceBlob = createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${sourceBytes.length}\0`), sourceBytes])).digest('hex');
assert.equal(sourceBlob, '1207218a6312bb844cad8c1284c89608381b52a5', 'Source changed; review cases and provenance before rerunning.');

const startedAt = new Date().toISOString();
const cases = [
  ['synthetic_registration_valid', () => validCredentials('lab15-synthetic@example.invalid', 'SyntheticOnly42!'), true],
  ['registration_bad_email_rejected', () => validCredentials('not-an-email', 'SyntheticOnly42!'), false],
  ['registration_short_password_rejected', () => validCredentials('lab15-synthetic@example.invalid', 'short'), false],
  ['registration_password_over_72_bytes_rejected', () => validCredentials('lab15-synthetic@example.invalid', 'ә'.repeat(37)), false],
  ['diagnostic_result_4_of_13_accepted', () => validResult({score: 4, total: 13, level: 'A2'}), true],
  ['diagnostic_result_9_of_13_accepted', () => validResult({score: 9, total: 13, level: 'A2'}), true],
  ['diagnostic_score_above_total_rejected', () => validResult({score: 14, total: 13, level: 'A2'}), false],
  ['diagnostic_infinite_subscore_rejected', () => validResult({score: 9, total: 13, level: 'A2', grammarScore: Infinity}), false]
];
const results = cases.map(([id, run, expected]) => {
  const actual = run();
  return {id, expected, actual, passed: actual === expected};
});
const report = {
  kind: 'Executed exact source-level validation functions; not application end-to-end evidence',
  source_commit: '88100dac1f87883940a6b4d2bde04865acf2015e',
  source_path: 'src/lib/validation.ts',
  source_blob_sha: sourceBlob,
  runtime: process.version,
  started_at_utc: startedAt,
  finished_at_utc: new Date().toISOString(),
  external_requests: 0,
  database_writes: 0,
  original_source_modified: false,
  results,
  passed: results.filter(x => x.passed).length,
  total: results.length,
  limitations: ['No Next.js server, HTTP API, PostgreSQL, browser journey, deployment, or human UAT was executed.']
};
const out = process.argv[2] || 'lab15-source-check-results.json';
fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
assert.equal(report.passed, report.total);
