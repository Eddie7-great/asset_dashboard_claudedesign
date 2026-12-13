// 세금 화면 '공제 안에서 이익 실현 후보'(2026-12-13 시안 2 채택) — 손실 상계 후보의 거울.
// 해외 일반계좌 평가이익 종목을 사람마다 남은 공제(cbTaxOwnerDeductionRows 의 room — 자녀1 은 부양가족 기준) 안에서 팔 수 있는 주수로.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readSource } from './_source.mjs';

const src = readSource('cobalt.js');
const grab = (n) => { const m = src.match(new RegExp(`function ${n}\\([\\s\\S]*?\\n\\}`)); assert.ok(m, n); return m[0]; };
const ctx = vm.createContext({
  OWNERS: ['본인', '아내', '자녀1', '아버지'],
  cbCls: (i) => i.cls, cbRate: (c) => (c === 'USD' ? 1000 : 1),
  cbEsc: (s) => String(s), cbKrw: (v) => '₩' + Math.round(v).toLocaleString('en-US'),
  cbOwnerTag: (o) => `<span class="cb-owner-tag">${o}</span>`, cbFlagCell: () => '',
});
vm.runInContext(['cbTaxGainUnitKRW', 'cbTaxGainRows', 'cbTaxGainCardHtml', 'cbTaxOwnerDeductionRows'].map(grab).join('\n')
  + "\nconst CB_TAX_DEPENDENT_OWNERS=['자녀1'];\nthis.T={cbTaxGainRows,cbTaxGainCardHtml,cbTaxOwnerDeductionRows,cbTaxGainUnitKRW};", ctx);
const T = ctx.T;
const J = (x) => JSON.parse(JSON.stringify(x));

const S = (o) => ({ grp: '주식', cls: 'us', cur: 'USD', acc: '일반', ...o });
const items = [
  S({ owner: '본인', name: 'NVIDIA', qty: 30, avgP: 95, curP: 180 }),   // 주당 85,000
  S({ owner: '본인', name: 'Apple', qty: 20, avgP: 205, curP: 240 }),   // 주당 35,000
  S({ owner: '본인', name: 'Tesla', qty: 10, avgP: 420, curP: 350 }),   // 손실 — 제외
  S({ owner: '본인', name: 'ISA 종목', acc: 'ISA', qty: 10, avgP: 10, curP: 20 }),   // ISA — 제외
  S({ owner: '본인', name: '삼성전자', cls: 'kr', cur: 'KRW', qty: 10, avgP: 1, curP: 2 }),   // 국내 — 제외
  S({ owner: '본인', name: '취득가 미상', costUnknown: true, qty: 5, avgP: 0, curP: 100 }),   // 원가 모름 — 제외
  S({ owner: '아내', name: 'QQQ', qty: 10, avgP: 480, curP: 520 }),    // 주당 40,000 → 전량 400,000
  S({ owner: '자녀1', name: 'VOO', qty: 5, avgP: 500, curP: 560 }),    // 주당 60,000
  S({ owner: '아버지', name: 'MSFT', qty: 2, avgP: 100, curP: 200, avgFx: 1200 }),   // 매수 환율 1200 → 주당 200*1000-100*1200=80,000
];
// 남은 공제: 본인 실현 1,700,000(공제 2,500,000) → 800,000 · 아내 0 → 2,500,000 · 자녀1 실현 200,000 → 부양가족 기준 1,000,000 까지 800,000 · 아버지 2,450,000(→ room 50,000)
const buckets = [{ label: '본인', genFgn: 1700000 }, { label: '아내', genFgn: 0 }, { label: '자녀1', genFgn: 200000 }, { label: '아버지', genFgn: 2450000 }];
const ded = T.cbTaxOwnerDeductionRows(buckets, ['본인', '아내', '자녀1', '아버지'], 2500000, 1000000, 0.22);
const g = J(T.cbTaxGainRows(ded, items, '전체'));
assert.deepEqual(g.map((x) => x.owner), ['본인', '아내', '자녀1', '아버지'], '소유주 순서');
const me = g[0];
assert.equal(me.room, 800000);
assert.deepEqual(me.rows.map((r) => r.i.name), ['NVIDIA', 'Apple'], '손실·ISA·국내·원가 미상은 빠지고 이익 큰 순');
assert.deepEqual(me.rows.map((r) => [r.sellQty, r.all, r.sellGain]), [[9, false, 765000], [20, true, 700000]], '남은 공제 안 최대 주수(일부·전량)');
assert.equal(g[1].rows[0].all, true, '아내: 전량');
assert.equal(g[2].dependent, true, '자녀1 은 부양가족 기준');
assert.equal(g[2].room, 800000);
assert.equal(g[2].rows[0].sellQty, 5, '자녀1: 800,000 안에 5주(300,000)');
assert.equal(T.cbTaxGainUnitKRW(items[8]), 80000, '매수 환율이 있으면 그 환율로 원가');
assert.equal(g[3].rows[0].sellQty, 0, '한 주 이익이 남은 공제보다 크면 0주');
assert.equal(g[3].rows[0].fxKnown, true);
// 소유주 탭
assert.deepEqual(J(T.cbTaxGainRows(ded.filter((r) => r.owner === '아내'), items, '아내')).map((x) => x.owner), ['아내']);
// 화면 — 사람별 남은 공제 줄, 일부 매도는 '이익', 0주는 '—', 오늘 환율 안내
const html = T.cbTaxGainCardHtml(g, '가구 전체');
assert.match(html, /공제 안에서 이익 실현 후보/);
assert.match(html, /본인 · 남은 공제 <b class="cb-num">₩800,000<\/b>/);
assert.match(html, /9주 · 이익 ₩765,000/);
assert.match(html, /전량 20주/);
assert.match(html, /부양가족 기준/);
assert.match(html, /cb-tax-hv-zero/);
assert.match(html, /매수 환율을 적지 않은 종목은 오늘 환율로 계산/);
assert.match(T.cbTaxGainCardHtml([], '본인'), /지금 평가이익인 해외 일반계좌 종목이 없습니다/);
// 배선 — 올해 화면에서만, 손실 상계 줄 위
const body = grab('cbRenderTax');
assert.match(body, /\$\{year===nowY\?`<div class="cb-tax-sell-row cb-tax-gain-row">\$\{cbTaxGainCardHtml\(cbTaxGainRows\(ownerDedRows, pfolioData, _cbTaxOwner\)/);
assert.ok(body.indexOf('cbTaxGainCardHtml(') < body.indexOf('cbTaxSellRowHtml(harvestRows'), '손실 상계·매도 순서 줄 위');
// 실현손익 내역의 국내/해외 글자색 = 그래프 범례 색(시안 3-b)
assert.match(body, /<span class="cb-tax-mkt"><i style="background:\$\{t\.category==='domestic'\?CB_CLS\.kr\.color:CB_CLS\.us\.color\}"/);
console.log('PASS 공제 안에서 이익 실현 후보');
