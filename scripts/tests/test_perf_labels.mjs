// 성과 기간별 표 머리글은 다른 화면과 같은 말 '최대 낙폭'(2026-12-13 점검 — 예전 'MDD' 영문 약어가 이 표에만 있었다).
// 영문 이름은 말풍선에만 둔다. 재무 화면 지표 이름도 같은 말.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readSource } from './_source.mjs';

const perf = readSource('cobalt.js');
assert.ok(!/>\s*MDD\s*</.test(perf), '성과 표 머리글에 MDD 약어가 보이지 않는다');
assert.ok(/data-tip="Max Drawdown\(MDD\)[^"]*">최대 낙폭</.test(perf), '머리글은 최대 낙폭, 영문은 말풍선');
const fin = readFileSync(new URL('../../finance.js', import.meta.url), 'utf8');
assert.ok(!/최대 낙폭\(MDD\)/.test(fin), '재무 화면도 같은 말');
console.log('test_perf_labels: ok');
