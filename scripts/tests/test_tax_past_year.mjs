// 세금 화면 지난 연도 — 손실 상계 후보·줄일 세금·매도 순서는 오늘 보유로 만드는 '지금 팔면' 이야기라 올해에만 보인다(2026-12-13 점검).
// 예전에는 2025년을 골라도 오늘 평가손실로 '줄일 세금'이 나왔다.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readSource } from './_source.mjs';

const src = readSource('cobalt.js');
const grab = (n) => src.match(new RegExp(`function ${n}\\([\\s\\S]*?\\n\\}`))[0];
const ctx = vm.createContext({ cbCls: (i) => i.cls, cbGainKRW: (i) => i.gain });
vm.runInContext(grab('cbTaxHarvestCandidates'), ctx);
const items = [
  { grp: '주식', qty: 1, cls: 'us', acc: '일반', owner: '본인', gain: -100 },
  { grp: '주식', qty: 1, cls: 'us', acc: '일반', owner: '아내', gain: -300 },
  { grp: '주식', qty: 1, cls: 'us', acc: 'ISA', owner: '본인', gain: -50 },
  { grp: '주식', qty: 1, cls: 'kr', acc: '일반', owner: '본인', gain: -70 },
  { grp: '주식', qty: 1, cls: 'us', acc: '일반', owner: '본인', gain: 40 },
];
assert.deepEqual(Array.from(ctx.cbTaxHarvestCandidates(items, '전체', true), (x) => x.loss), [-300, -100], '올해: 해외 일반계좌 평가손실, 큰 손실부터');
assert.deepEqual(Array.from(ctx.cbTaxHarvestCandidates(items, '본인', true), (x) => x.loss), [-100], '소유주 탭');
assert.equal(ctx.cbTaxHarvestCandidates(items, '전체', false).length, 0, '지난 연도는 후보가 없다');

// 화면 배선 — 지난 연도는 평가손실·줄일 세금 줄, 부양가족 '실현하면' 안내, 손실 상계·매도 순서 줄이 빠진다
const body = grab('cbRenderTax');
assert.match(body, /const isCurYear = year===nowY;/);
assert.match(body, /cbTaxHarvestCandidates\(pfolioData, _cbTaxOwner, isCurYear\)/);
assert.match(body, /sub:isCurYear\?'사용률 · 손실 상계 여력':'사용률'/);
assert.match(body, /\.\.\.\(isCurYear\?\[\[`<span data-tip="해외 일반계좌 종목의 지금 평가손실/);
assert.match(body, /isCurYear\?depRoomNote:''/);
assert.match(body, /\$\{isCurYear\?cbTaxSellRowHtml\(/);
console.log('PASS 세금 화면 지난 연도');
