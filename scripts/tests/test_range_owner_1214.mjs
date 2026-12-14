#!/usr/bin/env node
// 2026-12-14 Eddie '1~5번까지 하자' — 드래그로 구간 보기(성과 실제 기록·홈 투자자산 추이·종목 상세·리스크 고점 대비 하락·성과 지금 보유 가정)와
// 소유주 탭 물 움직임 B안(카드마다 차오르기, 메뉴 누를 때와 같음)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { readSource } from './_source.mjs'

const src = readSource('cobalt.js')
const ws = fs.readFileSync(new URL('../../workspace-ui.css', import.meta.url), 'utf8')
const block = (text, name) => { const s = text.indexOf(`function ${name}(`); assert.ok(s >= 0, name); let d = 0; for (let j = text.indexOf('{', text.indexOf(')', s)); j < text.length; j++) { if (text[j] === '{') d++; else if (text[j] === '}' && --d === 0) return text.slice(s, j + 1) } }
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} ≠ ${b}`)

// ── 1. 성과 실제 기록: 구간 수익률 = (1+c_b)/(1+c_a)−1, 지수도 같은 식, 차이는 %p, 낙폭은 구간 첫날을 고점으로 다시 잡는다 ──
{
  const ctx = vm.createContext({})
  vm.runInContext(block(src, 'cbPerfRangeStats'), ctx)
  const pts = [
    { key: '2026-12-01', c: 0.10, b: { 'S&P 500': 0.00, KOSPI: 0.05 } },
    { key: '2026-12-02', c: 0.21, b: { 'S&P 500': 0.02, KOSPI: null } },
    { key: '2026-12-03', c: 0.10, b: { 'S&P 500': 0.04, KOSPI: 0.05 } },
    { key: '2026-12-04', c: 0.155, b: { 'S&P 500': 0.06, KOSPI: 0.05 } },
  ]
  const r = ctx.cbPerfRangeStats(pts, 0, 3)
  near(r.ret, 1.155 / 1.10 - 1, '구간 수익률')
  near(r.sp, 1.06 - 1, 'S&P 500 같은 구간')
  near(r.gapSp, (1.155 / 1.10 - 1) - 0.06, 'S&P 500 대비 %p')
  near(r.ks, 0, 'KOSPI 같은 구간')
  near(r.dd, 1.10 / 1.21 - 1, '구간 안 가장 깊은 낙폭(12/2 고점 → 12/3)')
  const r2 = ctx.cbPerfRangeStats(pts, 1, 2)
  assert.equal(r2.ks, null, '한쪽 끝 지수 값이 없으면 지어내지 않는다')
  assert.equal(r2.gapKs, null)
  assert.equal(ctx.cbPerfRangeStats(pts, 2, 3).dd, 0, '오르기만 한 구간은 낙폭 0')
}

// ── 5. 성과 '지금 보유 가정': 선마다 누적 % → 구간 등락(소수) ──
{
  const ctx = vm.createContext({})
  vm.runInContext(block(src, 'cbPerfHoldRange'), ctx)
  const out = ctx.cbPerfHoldRange({ A: [0, 10, 21], B: [null, 5, -5] }, ['A', 'B', 'C'], 1, 2)
  near(out[0].r, 1.21 / 1.10 - 1, 'A 구간')
  near(out[1].r, 0.95 / 1.05 - 1, 'B 구간')
  assert.equal(out[2].r, null, '없는 선은 —')
  assert.equal(ctx.cbPerfHoldRange({ B: [null, 5] }, ['B'], 0, 1)[0].r, null, '시작 값이 없으면 —')
}

// ── 2. 홈 투자자산 추이: 금액 변화 = 넣은 돈 + 값 변동, 넣은 돈은 구간의 모든 하루치를 알 때만 ──
{
  const ctx = vm.createContext({})
  vm.runInContext(block(src, 'cbDaySpan'), ctx)
  vm.runInContext(block(src, 'cbHomeRangeStats'), ctx)
  const pts = [{ date: '2026-12-01', v: 100 }, { date: '2026-12-02', v: 130 }, { date: '2026-12-05', v: 125 }, { date: '2026-12-06', v: 160 }]
  const flows = { '2026-12-02': { prev: '2026-12-01', flow: 20 }, '2026-12-05': { prev: '2026-12-02', flow: 0 }, '2026-12-06': { prev: '2026-12-05', flow: 30 } }
  const r = ctx.cbHomeRangeStats(pts, 0, 3, flows)
  assert.equal(r.change, 60); assert.equal(r.flow, 50); assert.equal(r.move, 10)
  assert.equal(r.days, 5, '달력 날짜')
  const gap = { ...flows }; delete gap['2026-12-05']
  const r2 = ctx.cbHomeRangeStats(pts, 0, 3, gap)
  assert.equal(r2.change, 60, '금액 변화는 그대로')
  assert.equal(r2.flow, null, '한 날이라도 넣은 돈을 모르면 나누지 않는다')
  assert.equal(r2.move, null)
  assert.equal(ctx.cbHomeRangeStats(pts, 0, 3, { ...flows, '2026-12-05': { prev: '2026-11-30', flow: 0 } }).flow, null, '앞 기록이 이어지지 않는 하루치는 쓰지 않는다')
  assert.equal(ctx.cbHomeRangeStats(pts, 0, 1, null).flow, null, '넣은 돈 표가 없으면 금액 변화만')
  assert.match(src, /cbDashTrendSvg\(tr\.pts,0,\{sig:\[ownerF\|\|'전체',_cdashTf,/, '소유주·기간이 바뀌면 구간을 지운다')
  assert.match(src, /tmp\.innerHTML=cbDashTrendSvg\(c\.src,w,c\.opts\)/, '칸 폭에 맞춰 다시 그려도 구간·넣은 돈 표가 그대로')
}

// ── 4. 리스크 고점 대비 하락: 구간 안 가장 깊은 하락과 그 고점을 되찾은 거래일 ──
{
  const ctx = vm.createContext({})
  vm.runInContext(block(src, 'cbDrawdownRange'), ctx)
  const cum = [0, 10, -1, 4.5, 12, 20, 8]   // 지수 1, 1.1, 0.99, 1.045, 1.12, 1.2, 1.08
  const r = ctx.cbDrawdownRange(cum, 0, 3)
  near(r.max, (0.99 / 1.1 - 1) * 100, '구간 최대 하락')
  assert.equal(r.peak, 1); assert.equal(r.at, 2)
  assert.equal(r.recoverDays, 2, '구간 뒤 기록까지 보고 고점(1.1)을 넘은 날까지 거래일')
  const r2 = ctx.cbDrawdownRange(cum, 4, 6)
  assert.equal(r2.recoverDays, null, '아직 회복 전')
  assert.equal(ctx.cbDrawdownRange(cum, 3, 5).max, 0, '오르기만 한 구간')
  assert.match(src, /data-chart="riskdd" data-range="riskdd" onmousemove="cbProHover\(event,'riskdd'\)"/, '리스크 하락 그래프에 마우스 설명 상자(예전엔 없었다)')
}

// ── 공통: 구간 상자는 그래프 칸의 % 위치, sig 가 바뀌면 버린다, 끌지 않고 누르면 지운다, 터치는 버튼을 켰을 때만 ──
{
  const ctx = vm.createContext({ window: { _cbProCharts: {} } })
  vm.runInContext(src.match(/let _cbRange=null[^\n]*\n/)[0].replace('let ', 'var '), ctx)
  vm.runInContext(src.match(/const _cbRangeTouch=\{\};/)[0].replace('const ', 'var '), ctx)
  ;['cbRangeLive', 'cbRangeHtml', 'cbRangeCls'].forEach(n => vm.runInContext(block(src, n), ctx))
  ctx.window._cbProCharts.t = { W: 200, H: 100, x1: 0, x2: 200, y1: 10, y2: 90, sig: 'A', pts: [{ x: 20 }, { x: 100 }, { x: 180 }], range: (a, b) => `구간 ${a}-${b}` }
  assert.match(ctx.cbRangeHtml('t'), /^<div class="pro-range" hidden><\/div>$/, '구간이 없으면 숨김')
  vm.runInContext("_cbRange={key:'t',sig:'A',a:2,b:0}", ctx)
  const h = ctx.cbRangeHtml('t')
  assert.match(h, /left:10\.00%;width:80\.00%;top:10\.00%;height:80\.00%/, '거꾸로 끌어도 왼쪽 → 오른쪽')
  assert.match(h, /구간 0-2/)
  ctx.window._cbProCharts.t.sig = 'B'
  assert.match(ctx.cbRangeHtml('t'), /hidden/, '기간·소유주가 바뀌면 지운다')
  assert.equal(vm.runInContext('_cbRange', ctx), null)
  vm.runInContext("_cbRange={key:'t',sig:'B',a:1,b:1}", ctx)
  assert.match(ctx.cbRangeHtml('t'), /hidden/, '한 점은 상자가 아니다')
  assert.equal(ctx.cbRangeCls('t'), '')
  ctx._cbRangeTouch.t = true
  assert.equal(ctx.cbRangeCls('t'), ' is-measuring')
  const bind = block(src, 'cbRangeBind')
  assert.match(bind, /if\(e\.pointerType!=='mouse'&&!_cbRangeTouch\[key\]\) return;/, '터치는 구간 재기 버튼을 켰을 때만(끌기가 화면 밀기라)')
  assert.match(bind, /if\(e\.buttons===0\)\{ end\(\); return; \}/, '창 밖에서 놓아도 끄기가 끝난다')
  assert.match(bind, /if\(_cbRange&&_cbRange\.a===_cbRange\.b\)\{ const k=_cbRange\.key; _cbRange=null; cbRangeDraw\(k\); \}/, '끌지 않고 누르면 지운다')
  assert.doesNotMatch(bind, /localStorage|setKV/, '저장하지 않는다')
  assert.match(block(src, 'cbProHover'), /_cbRangeDrag\)\{ hide\(\); return; \}/, '끄는 동안 십자선 상자를 닫는다')
  ;['perf', 'home', 'riskdd', 'perfhold'].forEach(k => {
    assert.ok(src.includes(`data-range="${k}"`), `${k} 그래프 칸에 구간 보기`)
    assert.ok(src.includes(`cbRangeBtn('${k}')`), `${k} 마우스 없는 기기용 구간 재기 버튼`)
    assert.ok(src.includes(`cbRangeHtml('${k}')`), `${k} 다시 그려도 상자가 남는다`)
  })
  assert.match(ws, /@media \(hover:hover\) and \(pointer:fine\)\{\.pro-range-bar\{display:none\}\}/, '마우스가 있으면 구간 재기 버튼을 숨긴다')
  assert.match(ws, /\[data-range\]\.is-measuring,\[data-range\]\.is-measuring \[data-chart-hit\]\{touch-action:none !important\}/, '버튼을 켜면 끌기가 화면을 밀지 않는다')
  assert.match(ws, /\.pro-range\{position:absolute;z-index:2;pointer-events:none;/, '상자는 마우스를 가로채지 않는다(십자선이 계속 돈다)')
}

{
  const ctx = vm.createContext({})
  ;['cbProMd', 'cbRangeWhen'].forEach(n => vm.runInContext(block(src, n), ctx))
  assert.equal(ctx.cbRangeWhen('2026-10', '2026-12', '2개월'), '10월 → 12월 · 2개월')
  assert.equal(ctx.cbRangeWhen('2025-11', '2026-03', ''), '2025년 11월 → 2026년 3월', '해가 바뀌면 해를 붙인다')
  assert.equal(ctx.cbRangeWhen('2025-12-30', '2026-01-02', '3일'), '2025.12/30 → 2026.1/2 · 3일')
}

// ── 3. 종목 상세(추세추종 차트): 차트 공부와 같은 구간 재기 ──
{
  const mnv = block(src, 'mnvChartSvg')
  assert.match(mnv, /view\.X = X; view\.Yp = Yp; view\.priceBox = \{y:P\.price\.y, h:P\.price\.h\};/)
  assert.match(mnv, /<g id="\$\{pre\}-measure" class="chs-measure"><\/g>/)
  const trend = block(src, 'cbRenderTrend')
  assert.match(trend, /chsMeasureBtn\('trd'\)/)
  assert.match(trend, /chsMeasureBind\(\); chsMeasureDraw\('trd'\);/)
  const ctx = vm.createContext({})
  vm.runInContext('var _trdTkr="NVDA", _mnvRange="1Y", _chsTkr="AAPL", _chsTf="1D", _chsRange="1Y", _chsLog=false;', ctx)
  vm.runInContext(block(src, 'chsMeasureKey'), ctx)
  assert.equal(ctx.chsMeasureKey('trd'), 'trd|NVDA|1Y', '종목·기간이 바뀌면 지운다')
}

// ── 소유주 탭 물 움직임 B안: 사람이 손으로 소유주를 바꿀 때만 메뉴와 같은 들어오기(카드 물 + 숫자 올리기) ──
{
  const calls = []
  const listeners = { cap: [], bub: [] }
  const mkHost = (id, ownerHost) => {
    const host = { id, btns: [], matches: () => ownerHost, querySelector: sel => sel === '.owner-btn.active' ? host.btns.find(b => b.active) || null : null }
    return host
  }
  const mkBtn = (host, owner, active) => {
    const b = { owner, active, parentElement: host, getAttribute: n => n === 'data-owner' ? owner : null, textContent: owner }
    b.closest = sel => sel === '.owner-btn' ? b : null
    host.btns.push(b); return b
  }
  const head = mkHost('', true), basis = mkHost('', false)
  const all = mkBtn(head, '전체', true), me = mkBtn(head, '본인', false)
  const pre = mkBtn(basis, '세전', true), post = mkBtn(basis, '세후', false)
  const doc = {
    addEventListener: (t, fn, capture) => { if (t === 'click') (capture ? listeners.cap : listeners.bub).push(fn) },
    querySelector: sel => sel === '.view-section.active' ? { id: 'view-divm' } : sel.startsWith('#page-head') ? head : null,
  }
  const ctx = vm.createContext({ document: doc, cbMarkEntering: id => calls.push(['enter', id]), cbCountUp: id => calls.push(['count', id]) })
  const start = src.indexOf("const CB_OWNER_TAB_SEL="), end = src.indexOf('})();', src.indexOf('(function cbOwnerTabWatch(')) + 5
  vm.runInContext(src.slice(start, end).replace('const CB_OWNER_TAB_SEL', 'var CB_OWNER_TAB_SEL'), ctx)
  const click = (btn, change) => { listeners.cap.forEach(f => f({ target: btn })); change(); listeners.bub.forEach(f => f({ target: btn })) }
  click(me, () => { all.active = false; me.active = true })
  assert.deepEqual(calls, [['enter', 'divm'], ['count', 'divm']], '사람이 바뀌면 메뉴와 같은 들어오기')
  calls.length = 0
  click(me, () => {})
  assert.deepEqual(calls, [], '같은 사람을 다시 눌러 바뀌지 않으면 돌지 않는다')
  click(post, () => { pre.active = false; post.active = true })
  assert.deepEqual(calls, [], '세전/세후 같은 소유주 아닌 버튼은 돌지 않는다')
  listeners.bub.forEach(f => f({ target: {} }))
  assert.deepEqual(calls, [], '다시 그리기·새로고침(누르지 않음)엔 돌지 않는다')
  assert.match(src, /const CB_OWNER_TAB_SEL='#page-head \.owner-tabs:not\(\.cb-div-basis\),#cf-owner-bar,#bubble-owner-bar,#owner-tabs-container';/, '모든 소유주 탭 화면')
}

console.log('ok - 드래그 구간 보기 1~5번 · 소유주 탭 물 움직임 B안')
