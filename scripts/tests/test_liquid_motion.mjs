// 물 움직임(2026-12-13 사용자 결정 — '꾸물꾸물' 시안 C 빼고 전부, 같은 모양 그림은 다른 화면도 같게) — pages/liquid.js.
// 들어올 때 한 번만 물처럼 차오르고 2.5초 안에 멈춘다(2026-12-14 '전혀 안 보인다' → 더 길게 → 같은 날 '움직임 PR' 박자 정리: 카드가 드러나는 중 0.4초에 이어서 시작·짧게). 화면 들어가기는 카드마다 물이 차오른다(B안). 물 끝은 실제 값을 넘지 않고, 멈춘 모양은 원래 그림 그대로(clip-path 를 걷는다).
// 움직임 줄이기면 아무것도 하지 않고, 할 일이 없으면 rAF 시계를 멈춘다(유리판 위 계속 움직임은 비싸다).
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { readSource } from './_source.mjs'

const read = f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8')
const liq = read('pages/liquid.js'), cobalt = readSource('cobalt.js'), script = readSource('script.js')
const ws = read('workspace-ui.css'), style = read('style.css'), html = read('index.html')

// ── 가짜 브라우저: rAF 는 손으로 돌린다 ──
function makeCtx({ reduce = false } = {}) {
  let raf = [], now = 0, mos = 0
  const listeners = {}, bodyKids = []
  const ctx = vm.createContext({
    Math, Number, Object, Set, WeakMap, Map, parseFloat, innerHeight: 900,
    matchMedia: q => ({ matches: reduce && /reduce/.test(q) }),
    requestAnimationFrame: fn => { raf.push(fn); return raf.length },
    setTimeout: () => 1, clearTimeout: () => {},
    MutationObserver: class { constructor(fn) { this.fn = fn; mos++ } observe() {} disconnect() {} },
    document: {
      addEventListener: (k, fn) => { listeners[k] = fn },
      createElementNS: (ns, tag) => fakeSvg(tag),
      getElementById: () => null,
      body: { appendChild(c) { c.isConnected = true; bodyKids.push(c) } },
    },
  })
  vm.runInContext(liq.replace(/^const /gm, 'var ').replace(/^let /gm, 'var '), ctx)
  ctx.__tick = (ms = 1000 / 60) => { now += ms; const q = raf; raf = []; q.forEach(f => f(now)) }
  ctx.__pending = () => raf.length
  ctx.__mos = () => mos
  ctx.__listeners = listeners
  ctx.__body = bodyKids
  return ctx
}
function fakeSvg(tag) {
  const attrs = {}
  return { tag, attrs, id: '', children: [], style: {}, setAttribute(k, v) { attrs[k] = String(v) }, removeAttribute(k) { delete attrs[k] },
    getAttribute(k) { return attrs[k] }, appendChild(c) { this.children.push(c) }, append(...cs) { this.children.push(...cs) },
    remove() { this.removed = true; this.isConnected = false } }
}
function fakeEl(o = {}) {
  const cls = new Set(o.cls || [])
  return { tagName: o.tag || 'I', style: {}, isConnected: true, offsetLeft: o.left || 0, offsetWidth: o.w || 0, offsetHeight: o.h || 0, offsetTop: o.top || 0,
    clientHeight: o.ch || 0, children: o.children || [], _p: o.p,
    classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) }, cls,
    matches: sel => (o.matches || []).includes(sel) }
}
const polyXs = cp => [...cp.matchAll(/(-?[\d.]+)px (-?[\d.]+)px/g)].map(m => +m[1])
const polyYs = cp => [...cp.matchAll(/% (-?[\d.]+)px/g)].map(m => +m[1])

// ── ① 유리관 물 끝: 앞면 안쪽으로만 출렁인다 ──
{
  const c = makeCtx()
  assert.equal(c.liqTubeClip(16, 0, 0, 120, 6, 0, 0), 'inset(0 100% 0 0)', '앞면이 오기 전엔 비어 있다')
  assert.equal(c.liqTubeClip(16, 120, 0, 120, 0, 3, 0), '', '다 차고 출렁임이 없으면 잘라 내지 않는다(원래 막대 그대로)')
  assert.equal(c.liqTubeClip(16, 200, 0, 60, 4, 1, 0), '', '물이 다 지나간 조각은 잘라 내지 않는다')
  for (let k = 0; k < 400; k++) {
    const front = Math.random() * 140, x0 = Math.random() * 40, w = 20 + Math.random() * 100, A = Math.random() * 6.5, t = Math.random() * 5
    const cp = c.liqTubeClip(16, front, x0, w, A, t, k)
    if (!cp.startsWith('polygon')) continue
    for (const x of polyXs(cp)) assert.ok(x <= Math.min(front - x0, w + 1) + .006, `물 끝이 앞면(${front - x0})을 넘었다: ${x}`)
  }
}

// ── ② 유리관 한 줄: 처음엔 비고 → 차오르며 실제 길이를 넘지 않고 → 3초 안에 원래 막대(잘라 냄 없음) + 시계 멈춤 ──
{
  const c = makeCtx()
  const fill = fakeEl({ w: 120, h: 16 }), tube = fakeEl({ tag: 'DIV', ch: 16, children: [fill] })
  c.liqTube(tube, 0, false)
  assert.equal(fill.style.clipPath, 'inset(0 100% 0 0)', '그려지기 전 첫 장은 빈 관')
  let frames = 0, maxX = 0
  while (c.__pending() && frames < 600) { c.__tick(); frames++; if (fill.style.clipPath.startsWith('polygon')) maxX = Math.max(maxX, ...polyXs(fill.style.clipPath)) }
  assert.ok(maxX <= 120 + 1e-9, `물 끝이 막대 길이(120)를 넘었다: ${maxX}`)
  assert.ok(maxX > 100, '물이 끝까지 차오른다')
  assert.equal(fill.style.clipPath, '', '멈춘 모양은 원래 막대 그대로')
  assert.ok(frames / 60 > c.LIQ_T.start + c.LIQ_T.tubeFill, '카드가 드러나는 중에 이어서 시작해 찬다')
  assert.ok(frames / 60 < 2.5, `2.5초 안에 멈춘다(${(frames / 60).toFixed(2)}초)`)
  assert.equal(c.__pending(), 0, '할 일이 없으면 시계를 멈춘다')
  // 증여처럼 조각이 여럿(이미 한 몫 0~60 + 계획 몫 60~100): 물 앞면 하나가 이어서 지나간다
  const used = fakeEl({ w: 60, h: 16 }), plan = fakeEl({ left: 60, w: 40, h: 16 }), limit = fakeEl({ tag: 'SPAN', cls: ['is-limit'], left: 90, w: 2, h: 16 })
  const gift = fakeEl({ tag: 'DIV', ch: 16, children: [used, plan, limit] })
  c.liqTube(gift, 0, false)
  assert.equal(limit.style.clipPath, undefined, '한도 세로선은 물이 아니다')
  let sawPlanPartial = false
  while (c.__pending()) { c.__tick(); if (used.style.clipPath === '' && plan.style.clipPath.startsWith('polygon')) sawPlanPartial = true }
  assert.ok(sawPlanPartial, '앞 조각을 다 지나간 뒤 다음 조각으로')
  assert.equal(used.style.clipPath, ''); assert.equal(plan.style.clipPath, '')
  // 줄에 마우스: 이미 찬 관의 끝 면만 다시 출렁이고(채우기 없음) 멈춘다
  c.liqTube(tube, 0, true)
  assert.ok(fill.style.clipPath.startsWith('polygon') && Math.min(...polyXs(fill.style.clipPath).filter(x => x > 0)) > 100, '다시 비우지 않고 끝 면만')
  while (c.__pending()) c.__tick()
  assert.equal(fill.style.clipPath, '')
}

// ── ③ 물기둥: 처음엔 비고 → 아래부터 차오르고 → 원래 막대 그대로. 원래 솟는 움직임(cbGrowUp)은 .lq-on 으로 끈다 ──
{
  const c = makeCtx()
  const bar = fakeEl({ top: 34, h: 96 })
  c.liqColumn(bar, 0)
  assert.ok(bar.cls.has('lq-on'), '원래 등장 움직임은 끈다')
  assert.ok(polyYs(bar.style.clipPath).every(y => y >= 96 - 1e-9), '첫 장은 빈 기둥')
  let half = false
  while (c.__pending()) { c.__tick(); const ys = polyYs(bar.style.clipPath || '').slice(0, 11); if (ys.length && Math.max(...ys) < 60 && Math.min(...ys) > 10) half = true }
  assert.ok(half, '아래부터 차오른다')
  assert.equal(bar.style.clipPath, '', '다 차면 잘라 낸 것을 걷는다')
  assert.ok(bar.cls.has('lq-on'), '.lq-on 은 떼지 않는다(떼면 .is-entering 동안 원래 움직임이 또 돈다)')
}
// 배당 막대 위 금액은 자기 막대가 거의 찼을 때 나타난다(2026-12-14 박자 정리 — 빈 막대 위에 '9.9만'만 떠 있었다)
{
  const c = makeCtx()
  const emCls = new Set(), em = { textContent: '9.9만', style: {}, classList: { add: c => emCls.add(c) } }, parent = { querySelector: sel => sel === 'em' ? em : null }
  const bar = Object.assign(fakeEl({ top: 34, h: 96, matches: ['.cb-divm-bar>i'] }), { parentElement: parent })
  c.liqColumn(bar, 0)
  const seen = []
  while (c.__pending()) { c.__tick(); const ys = polyYs(bar.style.clipPath || '').slice(0, 11); if (ys.length) seen.push({ fill: (96 - Math.max(...ys)) / 96, op: Number(em.style.opacity) }) }
  assert.ok(emCls.has('lq-on'), '글자의 원래 나타남(cbFade, fill both)은 끈다 — 켜 두면 움직임이 인라인 opacity 를 덮어 빈 막대 위에 금액이 보인다')
  assert.ok(seen.some(x => x.op === 0), '처음엔 금액 글자를 숨긴다')
  assert.ok(seen.filter(x => x.fill < .5).length > 5 && seen.filter(x => x.fill < .5).every(x => x.op === 0), '막대가 반도 안 찼을 땐 금액이 없다')
  assert.ok(seen.some(x => x.op === 1), '막대가 차면 금액이 다 보인다')
  assert.equal(em.style.opacity, '', '다 차면 원래대로(글자 그대로)')
}

// ── ④ 선택 표시 물방울: 넘침 없이 앞쪽이 먼저, 0.42초 뒤 정확히 새 자리 ──
{
  const c = makeCtx()
  const ind = fakeEl({ cls: ['seg-ind', 'is-moving'] })
  const from = { x: 3, y: 1, w: 48, h: 24 }, to = { x: 103, y: 1, w: 48, h: 24 }
  assert.equal(c.liqSegMove(ind, from, to), true)
  assert.equal(ind._p, to, '바로 새 자리를 기억한다(다시 그려도 같은 자리면 건드리지 않게)')
  assert.equal(ind.style.transition, 'none', '움직이는 동안 CSS 미끄러지기는 끈다')
  let frames = 0, led = false
  while (c.__pending()) {
    c.__tick(); frames++
    const m = /translate\(([-\d.]+)px,([-\d.]+)px\)(?: scaleY\(([\d.]+)\))?/.exec(ind.style.transform), L = +m[1], W = parseFloat(ind.style.width)
    assert.ok(L >= 3 - 1e-6 && L + W <= 151 + 1e-6, `넘침 없음: ${L}~${L + W}`)
    if (m[3]) assert.ok(+m[3] >= .8 - 1e-9 && +m[3] <= 1, '가운데는 최대 20% 얇아진다')
    if (L < 10 && L + W > 100) led = true
  }
  assert.ok(led, '앞쪽 끝이 먼저 새 자리에 닿고 뒤쪽이 따라붙는다')
  assert.ok(Math.abs(frames / 60 - .42) < .05, `0.42초(${(frames / 60).toFixed(2)}초)`)
  assert.equal(ind.style.transform, 'translate(103px,1px)'); assert.equal(ind.style.width, '48px'); assert.equal(ind.style.transition, '')
  assert.equal(makeCtx({ reduce: true }).liqSegMove(ind, from, to), false, '움직임 줄이기면 부른 쪽이 바로 놓는다')
}

// ── ⑤ 들어올 때만: .is-entering 이 있을 때만 훑고, 움직임 줄이기면 아무것도 하지 않는다 ──
{
  const seen = []
  const view = on => { const cls = new Set(on ? ['is-entering'] : []); return { cls, classList: { contains: c => cls.has(c), add: c => cls.add(c), remove: c => cls.delete(c) }, querySelectorAll: s => { seen.push(s); return [] } } }
  const c = makeCtx()
  const v1 = view(true)
  c.liqEnter(v1); c.__tick()
  assert.deepEqual(seen, [c.LIQ_PAGE_SEL, c.LIQ_TUBE_SEL, c.LIQ_COL_SEL, c.LIQ_AREA_SEL, c.LIQ_FLOW_SEL], '카드 + 네 가족을 훑는다')
  assert.ok(v1.cls.has('lq-page'), '물이 카드를 드러내는 동안 카드 흐림은 뺀다(CSS .lq-page)')
  seen.length = 0; c.liqEnter(view(false)); c.__tick()
  assert.equal(seen.length, 0, '.is-entering 이 없으면(시세 갱신·필터 재렌더) 돌지 않는다')
  const r = makeCtx({ reduce: true }), rv = view(true); r.liqEnter(rv); r.__tick()
  assert.equal(r.__mos(), 0, '움직임 줄이기면 감시도 하지 않는다')
  assert.ok(!rv.cls.has('lq-page'), '움직임 줄이기면 카드 흐림 빼기도 하지 않는다(CSS 가 움직임을 다 끈다)')
  assert.ok(typeof r.__listeners.pointerover === 'function', '줄 마우스 출렁임은 문서에 하나')
}

// ── ⑤-2 화면 들어가기(사용자 결정 2026-12-14 B안): 카드마다 아래부터 물이 차오르고, 위 카드부터 차례로, 0.9초 안에 걷는다 ──
{
  const c = makeCtx()
  const rect = (x, y, w, h) => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h })
  const view = { classList: { contains: () => true }, getBoundingClientRect: () => rect(240, 76, 1180, 809) }
  const parent = { children: [] }
  const card = (y, h) => { const el = fakeEl({ w: 1174, h }); el.offsetWidth = 1174; el.parentElement = parent; el.getBoundingClientRect = () => rect(240, y, 1174, h); parent.children.push(el); return el }
  const a = card(86, 148), b = card(246, 340), off = card(1200, 300)
  c.liqPageCard(view, a); c.liqPageCard(view, b); c.liqPageCard(view, off)
  assert.equal(c.__body.length, 1, '수면 선은 본문 위 겹 하나에')
  assert.equal(a.style.clipPath, 'inset(100% 0 0 0)', '첫 장은 빈 카드(그려지기 전에)')
  assert.equal(off.style.clipPath, undefined, '화면 밖 카드는 물 없이 자리만 떠오른다')
  let frames = 0, aDoneFirst = false, sawRise = false
  while (c.__pending() && frames < 200) {
    c.__tick(); frames++
    if (a.style.clipPath === '' && b.style.clipPath !== '') aDoneFirst = true
    const ys = (b.style.clipPath || '').startsWith('polygon') ? [...b.style.clipPath.matchAll(/px (-?[\d.]+)px/g)].map(m => +m[1]).slice(0, 25) : []
    if (ys.length && Math.max(...ys) < 300 && Math.min(...ys) > 40) sawRise = true
  }
  assert.ok(aDoneFirst, '위 카드가 먼저 다 차오른다(--stagger-page 순서)')
  assert.ok(sawRise, '아래부터 물결진 수면이 올라간다')
  assert.equal(a.style.clipPath, ''); assert.equal(b.style.clipPath, '', '다 차면 잘라 낸 것을 걷는다(원래 카드 그대로)')
  assert.ok(c.__body[0].removed, '겹도 걷는다(남는 그림 없음)')
  assert.ok(frames / 60 <= 1, `1초(CB_ENTER_MS) 안에 끝난다(${(frames / 60).toFixed(2)}초)`)
  // 다른 화면으로 옮기면 앞 화면 카드 물을 바로 걷는다(숨은 카드에 선이 남지 않게)
  const d = card(86, 148); c.liqPageCard(view, d); c.__tick()
  assert.ok(String(d.style.clipPath).length > 0)
  c.liqEnter(null)
  assert.equal(d.style.clipPath, '', '옮기면 바로 원래 카드')
}

// ── ⑤-3 그래프 면: 차는 동안만 물 몸통·수면 선, 다 차면 잘라 낸 것과 함께 걷는다 ──
{
  const c = makeCtx()
  const svg = fakeSvg('svg'), after = []
  const area = Object.assign(fakeSvg('path'), { ownerSVGElement: svg, isConnected: true, cls: new Set(), getBBox: () => ({ x: 40, y: 20, width: 600, height: 200 }), after: g => after.push(g) })
  area.classList = { add: k => area.cls.add(k) }
  area.setAttribute('d', 'M40,120L640,20L640,220L40,220Z')
  c.liqArea(area)
  assert.ok(area.cls.has('lq-on'), '원래 나타남은 끈다')
  const g = after[0], [body, crest] = g.children
  assert.equal(body.attrs.class, 'lq-area-body'); assert.equal(crest.attrs.class, 'lq-area-crest')
  let frames = 0, sawWater = false, lastOp = 1
  while (c.__pending() && frames < 400) { c.__tick(); frames++; if ((body.attrs.d || '').length > 10 && Number(g.attrs.opacity) > .6) sawWater = true; if ((body.attrs.d || '').length > 10) lastOp = Number(g.attrs.opacity) }
  assert.ok(sawWater, '차는 동안 물 몸통이 보인다')
  assert.equal(area.attrs['clip-path'], undefined, '다 차면 원래 면 그대로')
  assert.ok(g.removed, '물 몸통·수면 선은 지운다')
  assert.ok(lastOp < .3, `몸통은 차오르는 동안 함께 옅어진다 — 다 찬 뒤 따로 0.5초 옅어지지 않게(${lastOp})`)
  assert.ok(frames / 60 > c.LIQ_T.start + c.LIQ_T.areaDur && frames / 60 < 2.5, `카드가 드러나는 중 시작해 2.5초 안에(${(frames / 60).toFixed(2)}초)`)
}

// ── ⑤-4 시간표: 카드 물은 1초 안, 그림 속 물은 카드가 드러나는 중에 이어서 시작해 모두 2.5초 안에 멈춘다(2026-12-14 '움직임 PR') ──
{
  const T = makeCtx().LIQ_T
  assert.equal(T.pageStagger * 1000, 70, '카드 차례 간격 = --stagger-page(70ms)')
  assert.match(style, /--stagger-page:70ms;/)
  assert.ok(T.pageStagger * 4 + T.pageDur <= 1, '카드 물은 CB_ENTER_MS(1초) 안에')
  // 첫 카드가 반쯤 드러난 뒤(카드 1장 0.62초의 절반 넘어서)·마지막 카드가 다 드러나기 전에 시작한다 — 사이에 멈춘 틈이 없게
  assert.ok(T.start >= T.pageDur / 2 && T.start <= T.pageStagger * 4 + T.pageDur, '그림 속 물은 카드가 드러나는 중에 이어서 시작')
  assert.ok(T.start + T.tubeStagger * 6 + T.tubeFill + T.tubeSettle <= 2.5, '유리관 2.5초 안')
  assert.ok(T.start + T.colStagger * 11 + T.colDur * 1.4 <= 2.5, '물기둥(12달) 2.5초 안')
  assert.ok(T.start + T.areaDur * 1.25 <= 2.5 && T.start + T.flowDur <= 2.5, '면·생키 2.5초 안')
}

// ── ⑥ 연결: 들어갈 때(cbMarkEntering)·선택 표시(cbSegPlace)·로딩(bootStart) ──
const mark = cobalt.match(/function cbMarkEntering\(id\)\{[\s\S]*?\n\}/)[0]
assert.match(mark, /v\.classList\.add\('is-entering'\);[^\n]*\n\s*if \(typeof liqEnter==='function'\) liqEnter\(v\);/, 'is-entering 을 붙인 뒤 물 움직임')
const place = cobalt.match(/function cbSegPlace\(ind, p\)\{[\s\S]*?\n\}/)[0]
assert.match(place, /if \(ind\.classList\.contains\('is-moving'\) && typeof liqSegMove === 'function' && liqSegMove\(ind, ind\._p, p\)\) return;/, '누른 묶음만 물방울')
assert.match(place, /ind\.style\.transform = `translate\(\$\{p\.x\}px,\$\{p\.y\}px\)`;/, '못 하면 바로 놓는다')
assert.match(script, /_bootPaint\(\);\n\s*if\(typeof liqBootStart==='function'\) liqBootStart\(\);/, '로딩 화면이 뜰 때 관에 물')
const at = k => html.indexOf(k)
assert.ok(at('src="pages/macro-tilt.js') < at('src="pages/liquid.js') && at('src="pages/liquid.js') < at('src="cobalt.js'), '코발트보다 먼저 로드')
// 각 가족의 그림이 실제로 그 이름으로 그려진다(이름을 바꾸면 물이 조용히 사라진다)
assert.match(read('finance.js'), /<div class="fin-goal-row-pct"><div class="fin-meter"><i /)
assert.match(read('finance.js'), /<span class="fin-mc-track"><i /)
assert.match(read('pages/tax.js'), /<div class="cb-tax-deduction-track"><span /)
assert.match(read('pages/tax.js'), /<div class="cb-tax-ts-bar"[^>]*><i /)
assert.match(read('pages/gift.js'), /<div class="cb-gift-sum-bar[^"]*"[^>]*><i class="is-used"[\s\S]*?<span class="is-limit"/)
assert.match(read('pages/dividend.js'), /<span class="cb-divm-bar">[\s\S]*?<i style="height:/)
assert.match(read('core/cashflow.js'), /<span class="cf-stack-bar">\$\{bars\}<\/span>/)
assert.match(read('core/cashflow.js'), /<svg class="cf-sankey-svg"[\s\S]*?<path class="cf-sk-link"/)
assert.match(cobalt, /<path class="pro-area" d="\$\{line\}/); assert.match(read('pages/performance.js'), /data-chart="perf"[\s\S]*?<path class="pro-area"/)
assert.match(read('finance.js'), /<path class="fin-nw-area"/); assert.match(read('simulator.js'), /<path class="sim-ret-area"/)
assert.equal(makeCtx().LIQ_TUBE_SEL, '.fin-goal-row-pct>.fin-meter,.fin-mc-track,.cb-tax-deduction-track,.cb-tax-ts-bar,.cb-gift-sum-bar')

// ── ⑦ CSS: 유리관 모양은 토큰만, 물이 맡은 그림의 원래 움직임은 끈다, 로딩 표식 ──
const start = ws.indexOf('/* ===== 물 움직임(2026-12-13'), glass = ws.indexOf('/* ===== 리퀴드 글래스(2026-11-24')
assert.ok(start > 0 && start < glass, '물 움직임 블록은 유리 블록(맨 끝) 앞')
const block = ws.slice(start, glass).replace(/\/\*[\s\S]*?\*\//g, '')
assert.match(block, /\.lq-on\{animation:none!important\}/)
assert.match(block, /@keyframes cbPageLift\{from\{transform:translateY\(var\(--rise-page\)\)\}to\{transform:none\}\}/, '물이 드러내는 동안 카드는 자리만 떠오른다(높이 토큰 그대로)')
assert.match(block, /\.lq-page\.is-entering \.cb-scroll>\*,\.lq-page\.is-entering #portfolio-tables>\*,\.view-section\.lq-page\.is-entering>:not\(\.cb-scroll\):not\(:has\(#portfolio-tables\)\)\{animation-name:cbPageLift\}/, '카드 묶음은 cbPageRise 와 같다')
assert.ok(ws.includes('.is-entering .cb-scroll>*,.is-entering #portfolio-tables>*,.view-section.is-entering>:not(.cb-scroll):not(:has(#portfolio-tables)){animation:cbPageRise'), 'cbPageRise 묶음이 바뀌면 LIQ_PAGE_SEL 도')
assert.equal(makeCtx().LIQ_PAGE_SEL, '.cb-scroll>*,#portfolio-tables>*,:scope>:not(.cb-scroll):not(:has(#portfolio-tables))')
assert.match(block, /\.lq-page-ov\{position:fixed;z-index:20;pointer-events:none;overflow:hidden\}/, '겹은 누름을 막지 않고 아래 탭(900)·창보다 아래')
assert.match(block, /\.lq-page-ov stop\{stop-color:var\(--acc\)\}/); assert.match(block, /\.lq-area-crest\{[^}]*vector-effect:non-scaling-stroke\}/)
assert.match(block, /\.fin-goal-row-pct>\.fin-meter,\.fin-mc-track,\.cb-tax-deduction-track,\.cb-tax-ts-bar,\.cb-gift-sum-bar\{position:relative;height:var\(--tube-h\);border-radius:calc\(var\(--tube-h\)\/2\);background:var\(--tube-bg\);box-shadow:inset 0 0 0 1px var\(--bd\);overflow:hidden\}/, '다섯 곳이 같은 유리관')
assert.match(block, /::after\{content:'';position:absolute;z-index:2;[^}]*background:var\(--glass-side\)/, '관 위 빛줄은 유리 토큰')
assert.match(block, /\.boot-mark\.is-liquid rect\[class\^="boot-bar"\]\{display:none\}/, '물이 붙으면 원래 막대를 숨긴다(움직임 줄이기면 안 붙는다)')
assert.doesNotMatch(block, /#[0-9a-f]{3,6}\b|rgba?\(|font-size:\s*\d|animation:cb/i, '색은 토큰만, 새 CSS 움직임 없음')
assert.match(style, /--tube-h:16px;--liq-sheen:rgba\(255,255,255,\.32\);/, '라이트 토큰')
assert.match(style, /\[data-theme="dark"\] \{[\s\S]*?--liq-sheen:rgba\(255,255,255,\.14\)\n\s*\}/, '다크 토큰')
assert.match(style, /:root, body \{\n[^\n]*\n\s*--tube-bg:color-mix\(in srgb,var\(--tx\) 5%,transparent\);/, '테마 따라 바뀌는 관 바탕은 body 에도')
console.log('PASS: 물 움직임(유리관 물 끝·기둥·화면 들어가기 카드 물·면·시간표·선택 표시 물방울·들어올 때만·움직임 줄이기·연결·CSS)')
