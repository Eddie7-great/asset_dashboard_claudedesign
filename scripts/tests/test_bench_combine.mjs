// '가구 전체' 성과 선(benchCombineOwners) — 소유주 선의 평가액 가중 평균.
// 2026-12-13 점검: 시세를 못 받은 소유주(빈 배열)·그날 값이 없는 소유주의 가중치가 분모에 남아 선이 0 쪽으로 눌렸다.
// 리스크의 '고점 대비 하락'·'실제 변동성'이 이 선을 쓴다.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readSource } from './_source.mjs';

const src = readSource('script.js');
const fn = src.match(/function benchCombineOwners\(tfData, ownerValueMap\)\{[\s\S]*?\n\}/);
assert.ok(fn, 'benchCombineOwners 가 있다');
const ctx = vm.createContext({});
vm.runInContext(fn[0], ctx);
const C = (tf, w) => { const r = ctx.benchCombineOwners(tf, w); return r && Array.from(r); };

// 시세를 못 받은 소유주(빈 배열)는 가중치에서 빠진다 — 예전 식이면 10·20 이 절반(5·10)으로 눌렸다
assert.deepEqual(C({ labels: ['a', 'b'], data: { 본인: [10, 20], 아내: [] } }, { 본인: 100, 아내: 100 }), [10, 20]);
// 모두 값이 있으면 평가액 가중 평균
assert.deepEqual(C({ labels: ['a', 'b'], data: { 본인: [10, 20], 아내: [0, 5] } }, { 본인: 300, 아내: 100 }), [7.5, 16.25]);
// 첫 값이 나오기 전 날은 그 소유주를 뺀다
assert.deepEqual(C({ labels: ['a', 'b', 'c'], data: { 본인: [10, 20, 30], 아내: [null, 4, 8] } }, { 본인: 100, 아내: 100 }), [10, 12, 19]);
// 첫 값이 나온 뒤 빈 날(한쪽 시장 휴일)은 직전 값을 이어 쓴다 — 빼고 나누면 그날만 아내 수익률(5)로 튀었다
assert.deepEqual(C({ labels: ['a', 'b', 'c'], data: { 본인: [10, null, 30], 아내: [0, 5, 10] } }, { 본인: 100, 아내: 100 }), [5, 7.5, 20]);
// 아무도 값이 없는 날은 0 이 아니라 null(그리지 않는다)
assert.deepEqual(C({ labels: ['a', 'b'], data: { 본인: [null, 20] } }, { 본인: 100 }), [null, 20]);
// 평가액 0 인 소유주·쓸 선이 없으면 '전체'를 건드리지 않는다(null)
assert.equal(C({ labels: ['a'], data: { 본인: [null], 아내: [] } }, { 본인: 100, 아내: 100 }), null);
assert.deepEqual(C({ labels: ['a'], data: { 본인: [10], 아내: [50] } }, { 본인: 100, 아내: 0 }), [10]);

// 연결: fetchBenchmarkData 가 이 함수로 '전체'를 채운다
assert.match(src, /const combined = benchCombineOwners\(benchData\[tf\], ownerValueMap\);\s*if \(combined\) benchData\[tf\]\.data\['전체'\] = combined;/);
console.log('PASS 가구 전체 성과 선');
