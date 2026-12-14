#!/usr/bin/env node
// 성과 '내 돈 수익률'·'같은 돈 비교'(2026-12-14 사용자 결정 '이대로 만들기').
// 손으로 만든 기록·지수로 돈가중 수익률(IRR)과 같은 날 같은 돈을 지수에 넣었을 때의 값을 확인한다.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import fs from 'node:fs'
import { readSource } from './_source.mjs'

const cobalt = readSource('cobalt.js')
const src = cobalt + '\n' + readSource('workspace-pages.js') + '\n' + readSource('script.js')
const css = fs.readFileSync(new URL('../../workspace-ui.css', import.meta.url), 'utf8')
const py = fs.readFileSync(new URL('../../api/dashboard.py', import.meta.url), 'utf8')
const fnSrc = name => { const s = src.indexOf(`function ${name}(`); assert.ok(s >= 0, name); let d = 0, i = src.indexOf('{', src.indexOf(')', s)); for (let j = i; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) return src.slice(s, j + 1) } }
const plain = x => JSON.parse(JSON.stringify(x))
const ctx = vm.createContext({
  cbEsc: v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),
  cbGainStyle: (v, unk) => unk ? 'color:var(--lab)' : v > 0 ? 'color:var(--up)' : v < 0 ? 'color:var(--dn)' : '',
  window: {},
})
for (const f of ['shortWon', 'reportPrevYm', 'cbDaySpan', 'cbBenchByDate', 'cbBenchMonthEnds', 'cbPerfIrr', 'cbPerfSameMoney', 'cbPerfWon', 'cbPerfIga', 'cbPerfKeyLab', 'cbProMd', 'cbPerfMoneySumHtml'])
  vm.runInContext(fnSrc(f), ctx)
const near = (a, b, eps, msg) => assert.ok(Math.abs(a - b) < eps, `${msg}: ${a} ≈ ${b}`)

// ── 돈가중 수익률 ──
{
  near(ctx.cbPerfIrr(100, [], 12, 121), 0.21, 1e-9, '넣은 돈이 없으면 그냥 기간 수익률')
  // 달 1% 로 불어난 돈: 처음 100 + 6달째 100 → 12달 뒤 = 100·1.01^12 + 100·1.01^6
  const end = 100 * 1.01 ** 12 + 100 * 1.01 ** 6
  near(ctx.cbPerfIrr(100, [{ t: 6, f: 100 }], 12, end), 1.01 ** 12 - 1, 1e-9, '중간에 넣은 돈은 남은 기간만 불어난다')
  near(ctx.cbPerfIrr(100, [{ t: 6, f: -50 }], 12, 100 * 1.01 ** 12 - 50 * 1.01 ** 6), 1.01 ** 12 - 1, 1e-9, '뺀 돈도 같은 식')
  near(ctx.cbPerfIrr(0, [{ t: 0.5, f: 100 }], 2, 110.25 / 1.05 ** 0.5 * 1), 1.05 ** 2 - 1, 1e-9, '처음에 돈이 없어도 넣은 돈만으로')
  assert.equal(ctx.cbPerfIrr(100, [], 0, 120), null, '기간이 없으면 없음')
  assert.equal(ctx.cbPerfIrr(0, [], 12, 0), null, '돈이 하나도 없으면 없음(0 으로 지어내지 않음)')
  // 일별(365일)도 넘치지 않는다
  near(ctx.cbPerfIrr(1e8, [{ t: 100, f: 1e7 }], 365, 1e8 * 1.0003 ** 365 + 1e7 * 1.0003 ** 265), 1.0003 ** 365 - 1, 1e-9, '날 단위 365')
}
// ── 같은 돈 비교: 월말 기록 ──
const bench = (sp, ks, fx) => ({ labels: ['06/30', '07/31', '08/31'], data: { 'S&P 500': sp, KOSPI: ks, ...(fx ? { 'USD/KRW': fx } : {}) } })
const months = [{ ym: '2026-07', start: 100, end: 110, flow: 0 }, { ym: '2026-08', start: 110, end: 130, flow: 10, live: true }]
const realM = { mode: 'monthly', pts: [{}, {}, {}], months }
{
  ctx.benchData = { '1Y': bench([0, 10, 20], [0, 5, 5], [0, 0, 10]) }
  const s = plain(ctx.cbPerfSameMoney(realM, '2026-08-31'))
  assert.equal(s.start, '2026-06')
  assert.equal(s.V0, 100)
  assert.deepEqual(s.pts.map(p => p.key), ['2026-06', '2026-07', '2026-08'])
  assert.deepEqual(s.pts.map(p => p.inv), [100, 100, 110], '넣은 돈 = 처음 가진 돈 + 그 뒤 넣은 돈')
  assert.deepEqual(s.pts.map(p => p.me), [100, 110, 130])
  // S&P 500 원화 = 지수 × 원/달러: 6월 1, 7월 1.1, 8월 1.2·1.1 = 1.32. 8월에 넣은 10 은 (1.1+1.32)/2 = 1.21 에 산다
  near(s.pts[1].sp, 110, 1e-9, '7월 S&P 원화')
  near(s.pts[2].sp, (100 + 10 / 1.21) * 1.32, 1e-9, '8월 S&P 원화 — 환율 오른 만큼 더')
  near(s.pts[2].ks, (100 + 10 / 1.05) * 1.05, 1e-9, 'KOSPI 는 원화 그대로')
  assert.equal(s.flows, 10)
  near(s.mwr, ctx.cbPerfIrr(100, [{ t: 1.5, f: 10 }], 2, 130), 1e-12, '내 돈 수익률 = 같은 흐름의 IRR(달 중간에 넣음)')
  assert.equal(s.noFx, false)
  assert.equal(s.pts[2].live, true, '이번 달(진행 중) 표시')
}
{
  ctx.benchData = { '1Y': bench([0, 10, 20], [0, 5, 5], null) }
  const s = plain(ctx.cbPerfSameMoney(realM, '2026-08-31'))
  assert.deepEqual(s.pts.map(p => p.sp), [null, null, null], '환율 기록이 없으면 S&P 500 선은 비운다(달러로 지어내지 않음)')
  assert.equal(s.noFx, true)
  assert.ok(s.pts[2].ks > 0, 'KOSPI 는 그대로')
  ctx.benchData = { '1Y': { labels: ['06/30', '07/31', '08/31'], data: { 'S&P 500': [0, 10, null], KOSPI: [0, 5, 5], 'USD/KRW': [0, 0, 0] } } }
  const cut = plain(ctx.cbPerfSameMoney(realM, '2026-08-31'))
  near(cut.pts[1].sp, 110, 1e-9, '7월까지는 그대로')
  assert.equal(cut.pts[2].sp, null, '지수가 끊긴 달부터 그 선은 멈춘다(위 S&P 500 칸 — 과 같다)')
}
{
  // 기록이 빠진 달 — 그 사이 바뀐 값 전부를 넣은 돈으로 본다(수익률이 그 달을 빼는 것과 같다)
  ctx.benchData = { '1Y': { labels: ['06/30', '07/31', '08/31', '09/30'], data: { 'S&P 500': [0, 0, 0, 0], KOSPI: [0, 0, 0, 0], 'USD/KRW': [0, 0, 0, 0] } } }
  const gap = [{ ym: '2026-07', start: 100, end: 110, flow: 0 }, { ym: '2026-09', start: 125, end: 130, flow: 0 }]
  const s = plain(ctx.cbPerfSameMoney({ mode: 'monthly', pts: [{}, {}, {}], months: gap }, '2026-09-30'))
  assert.deepEqual(s.pts.map(p => [p.key, p.flow, p.inv]), [['2026-06', 0, 100], ['2026-07', 0, 100], ['2026-08', 15, 115], ['2026-09', 0, 115]])
  assert.deepEqual(s.pts.map(p => p.sp), [100, 100, 115, 115], '지수가 그대로면 같은 돈 = 넣은 돈')
}
// ── 같은 돈 비교: 매일 기록 ──
{
  ctx.benchData = { '1Y': { labels: ['12/01', '12/02', '12/03', '12/04'], data: { 'S&P 500': [0, 1, 2, 3], KOSPI: [0, 0, 0, 0], 'USD/KRW': [0, 0, 0, 0] } } }
  const days = [
    { date: '2026-12-02', prev: '2026-12-01', pv: 100, v: 101, flow: 0 },
    { date: '2026-12-04', prev: '2026-12-03', pv: 150, v: 152, flow: 0 },   // 12-03 은 넣은 돈을 몰라 건너뛴 날
  ]
  const s = plain(ctx.cbPerfSameMoney({ mode: 'daily', pts: [{}, {}, {}], days }, '2026-12-04'))
  assert.deepEqual(s.pts.map(p => p.key), ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
  assert.equal(s.pts[2].flow, 49, '건너뛴 날의 바뀐 값(150 − 101)은 넣은 돈으로')
  assert.equal(s.n, 2, '기록 수는 수익률과 같은 날 수')
  near(s.mwr, ctx.cbPerfIrr(100, [{ t: 1.5, f: 49 }], 3, 152), 1e-12, '날 단위 — 두 기록 사이 중간에 넣음')
  near(s.pts[1].sp, 101, 1e-9)
}
assert.equal(ctx.cbPerfSameMoney({ mode: 'none' }, '2026-12-04'), null, '기록이 없으면 없음')
assert.equal(ctx.cbPerfSameMoney({ mode: 'monthly', pts: [{}] , months: [] }, '2026-12-04'), null)
// ── 아래 한 줄 ──
{
  assert.deepEqual(['가구', '본인', '아내', '자녀1', '아버지'].map(w => ctx.cbPerfIga(w)), ['가', '이', '가', '이', '가'])
  assert.equal(ctx.cbPerfWon(83670000), '₩8,367만')
  assert.equal(ctx.cbPerfWon(-5000000), '−₩500만')
  assert.equal(ctx.cbPerfWon(null), '—')
  const s = { start: '2026-06', V0: 59620000, flows: 13050000, noFx: true, pts: [{ me: 1, inv: 1, sp: 1, ks: 1 }, { me: 83670000, inv: 72670000, sp: null, ks: 73610000 }] }
  const h = ctx.cbPerfMoneySumHtml(s, '본인')
  assert.match(h, /6월 말 ₩5,962만 \+ 그 뒤 ₩1,305만/)
  assert.match(h, /본인 지금<\/small><b class="cb-num">₩8,367만/)
  assert.match(h, /넣은 돈보다 <b class="cb-num" style="color:var\(--up\)">\+₩1,100만/)
  assert.match(h, /S&amp;P 500에<\/small><b class="cb-num">—<\/b><em>환율 기록이 없어 비움<\/em>/, '못 받은 값은 — 와 까닭')
  assert.match(h, /본인이 <b class="cb-num" style="color:var\(--up\)">₩1,006만<\/b> 더 많음/, '지수 칸엔 차이만(같은 숫자 두 번 쓰지 않음)')
}
// ── 화면 연결·서버 ──
assert.match(cobalt, /cbProSeg\(\[\['real','실제 기록'\],\['money','같은 돈 비교'\],\['hold','지금 보유 가정'\]\]/, '그래프 보기 셋 — 실제 기록 | 같은 돈 비교 | 지금 보유 가정')
assert.match(cobalt, /function cbPerfMode\(m\)\{ _cbPerfMode=m==='hold'\?'hold':m==='money'\?'money':'real';/)
assert.match(cobalt, /const sm=cbPerfSameMoney\(real,todayKey\)/, '실제 기록과 같은 기간·같은 기록')
assert.match(cobalt, /return \{mode:'monthly', pts, st, months:ok,/, '월말 기록 원본을 넘겨 같은 돈 비교가 다시 계산하지 않는다')
assert.match(cobalt, /days\.push\(\{date:b\.date,prev:a\.date,r:\(b\.v-a\.v-flow\)\/base,flow,v:b\.v,pv:a\.v\}\)/)
assert.match(cobalt, /out=\{'S&P 500':\{\},'KOSPI':\{\},'USD\/KRW':\{\}\}/)
assert.match(css, /\.pro-money-sum\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/)
assert.match(src, /if \(Array\.isArray\(bd\.usdkrw\) && bd\.usdkrw\.length === bd\.labels\.length && bd\.usdkrw\.some\(Number\.isFinite\)\) benchData\[tf\]\.data\['USD\/KRW'\] = bd\.usdkrw;/, '원/달러는 길이가 맞을 때만')
assert.match(src, /fetchSafe\('KRW=X'\)/, '예비 경로(JS)도 원/달러')
assert.match(py, /all_symbols = \['\^GSPC', '\^KS11', FX_SYM\]/)
assert.match(py, /'usdkrw': fx_data/)
assert.match(py, /fx_data\.append\(round\(\(float\(v_fx\) \/ fx_base - 1\) \* 100, 3\) if pd\.notna\(v_fx\) and v_fx > 0 else None\)/, '못 받은 날은 None(0 으로 지어내지 않음)')
assert.match(py, /idx_syms = \['\^GSPC', '\^KS11'\]/, '원/달러는 행을 고르는 지수가 아니다')
console.log('test_perf_money: ok')
