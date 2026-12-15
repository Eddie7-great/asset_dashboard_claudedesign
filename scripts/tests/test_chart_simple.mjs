#!/usr/bin/env node
// 차트 공부 '간단히 보기'·매물대(VAL·VAH)·자료 다시 받기(2026-12-15 Eddie '제안대로 해주고 시안 보여줘')
// — pages/chart-study.js 의 순수 함수를 꺼내 손으로 만든 봉으로 값과 그림(SVG 글자)을 검사한다.
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readSource } from './_source.mjs'

const src = readSource('cobalt.js'), minervini = readSource('pages/minervini.js')
const block = (s, name) => { const a = s.indexOf(`function ${name}(`); assert.ok(a >= 0, name); let d = 0; for (let j = s.indexOf('{', s.indexOf(')', a)); j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) return s.slice(a, j + 1) } }
// 한 줄 상수와 여러 줄 객체 상수(CHS_FRAMES) 둘 다
const constSrc = name => {
  const a = src.indexOf(`const ${name} = `); assert.ok(a >= 0, name)
  const open = src.indexOf('{', a), semi = src.indexOf(';', a)
  if (open < 0 || semi < open) return src.slice(a, semi + 1)
  let d = 0; for (let j = open; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}' && --d === 0) return src.slice(a, src.indexOf(';', j) + 1) }
}
const ctx = vm.createContext({})
for (const c of ['CHS_FRAMES', 'CHS_MA_N', 'CHS_MA_SIMPLE', 'CHS_MA_SUB50', 'CHS_GC', 'CHS_DIV', 'CHS_SR', 'CHS_SIG', 'CHS_OPT_RANGE', 'CHS_OPT_PADR', 'CHS_VP', 'CHS_TICK_PX',
  'CHS_SIMPLE_HIDE', 'CHS_SIMPLE_GAIN', 'CHS_FRESH_MS']) vm.runInContext(constSrc(c), ctx)
for (const f of ['chsSma', 'chsEma', 'chsRsi', 'chsMacd', 'chsLastCross', 'chsGaussFilter', 'chsGaussian', 'chsBollinger', 'chsPivots', 'chsDivergences', 'chsAtr', 'chsSmaNull',
  'chsZones', 'chsSignals', 'chsIndicators', 'chsReadings', 'chsMaList', 'chsNum', 'chsVolProfile', 'chsShowFor', 'chsStale', 'chsSameBars',
  'chsNiceStep', 'chsTicks', 'chsPriceTicks', 'chsLogTicksPx', 'chsTickDigits', 'chsDate', 'chsPath', 'chsPeriodKey', 'chsBarAt', 'chsXTicks', 'chsChartSvg']) vm.runInContext(block(src, f), ctx)
const plain = x => JSON.parse(JSON.stringify(x))

// 300 거래일 — 천천히 오르며 출렁이는 봉(거래량은 날마다 조금씩 다르게)
const bars = Array.from({ length: 300 }, (_, i) => {
  const c = 100 + i * 0.5 + Math.sin(i / 5) * 3, o = c - Math.cos(i / 3)
  return { t: Date.UTC(2025, 0, 1) / 1000 + i * 86400, o, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, c, v: 1000 + (i % 7) * 100 }
})
const ind = ctx.chsIndicators(bars)
assert.ok(Array.isArray(ind.ma[50]) && ind.ma[50][299] != null, '간단히 보기 50선도 함께 계산')
assert.ok(ind.ma[20][299] != null && ind.ma[200][299] != null)

// ── 이동평균 이름표 — 간단히 보기는 50·200 둘, 봉 단위를 따른다 ──
assert.deepEqual(plain(ctx.chsMaList('D', true)).map(m => [m.label, m.sub, m.cls]), [['50일선', '약 두 달 반', 'ma50'], ['200일선', '약 10개월', 'ma200']])
assert.deepEqual(plain(ctx.chsMaList('W', true)).map(m => m.label + ' ' + m.sub), ['50주선 약 1년', '200주선 약 4년'])
assert.deepEqual(plain(ctx.chsMaList('D')).map(m => m.n), [20, 60, 120, 200], '전부 보기는 예전 넷 그대로')

// ── 겹쳐 그리기 — 간단히 보기면 볼린저·다이버전스·신호만 끄고, 사용자가 켜 둔 값은 건드리지 않는다 ──
const show = { ma: true, gc: true, bb: true, div: true, sr: true, sig: true, vp: true, ev: true, my: false }
const s1 = plain(ctx.chsShowFor(show, true))
assert.deepEqual(s1, { ma: true, gc: true, bb: false, div: false, sr: true, sig: false, vp: true, ev: true, my: false })
assert.equal(show.bb, true, '원래 값은 그대로(전부 보기로 돌아가면 되살아남)')
assert.deepEqual(plain(ctx.chsShowFor(show, false)), show)

// ── 매물대 — POC 에서 이웃 중 거래가 많은 쪽을 하나씩 붙여 70% ──
{
  const pts = [[3.5, 30], [2.5, 10], [4.5, 12], [0.5, 5], [6.5, 3]].map(([p, v]) => ({ l: p, h: p, v }))
  const vp = plain(ctx.chsVolProfile(pts, 0, 7, 7))
  assert.equal(vp.poc, 3)
  assert.deepEqual([vp.vaLo, vp.vaHi, vp.val, vp.vah], [3, 4, 3, 5], '30 + 12 = 42 = 60 의 70% — 위 칸(12)이 아래 칸(10)보다 많아 위로')
  const big = ctx.chsVolProfile(bars.slice(-126), 150, 260)
  const inVa = big.vol.slice(big.vaLo, big.vaHi + 1).reduce((a, b) => a + b, 0), all = big.vol.reduce((a, b) => a + b, 0)
  assert.ok(inVa >= all * 0.7 - 1e-9, '매물대 안 거래가 70% 이상')
  assert.ok(big.vaLo <= big.poc && big.poc <= big.vaHi && big.val < big.pocPrice && big.pocPrice < big.vah)
}

// ── 읽기 카드 — 간단히 보기는 MACD·볼린저·신호 카드 없이, 추세는 50·200선, 지지·저항 카드에 매물대 ──
const last = bars[bars.length - 1]
const vp = ctx.chsVolProfile(bars.slice(-126), 150, 260)
const full = plain(ctx.chsReadings(bars, ind, null, 'D', null))
assert.deepEqual(full.map(r => r.key), ['trend', 'gc', 'bb', 'rsi', 'macd', 'sig', 'avg'], '전부 보기는 예전 카드 그대로')
assert.match(full[0].text, /20일선/)
const simple = plain(ctx.chsReadings(bars, ind, null, 'D', null, { simple: true, gc: true, vp }))
assert.deepEqual(simple.map(r => r.key), ['trend', 'gc', 'rsi', 'sr', 'avg'])
assert.equal(simple[0].text, '가격이 50일선 위 · 200일선 위')
assert.match(simple[0].note, /50일선이 200일선을|최근 50일선·200일선 교차 없음/, '교차도 50·200선')
assert.equal(simple.find(r => r.key === 'rsi').note, '70 이상 과열 · 30 이하 침체', '다이버전스 글은 빼고')
const sr = simple.find(r => r.key === 'sr')
const pos = last.c > vp.vah ? '매물대 위' : last.c < vp.val ? '매물대 아래' : '매물대 안'
assert.equal(sr.word, pos)
assert.match(sr.note, /^매물 중심\(POC\) .+ · 매물대 .+~.+ — 보이는 기간 거래의 70%$/)
assert.deepEqual(plain(ctx.chsReadings(bars, ind, null, 'D', null, { simple: true, gc: false, vp })).map(r => r.key), ['trend', 'rsi', 'sr', 'avg'], '가우시안을 끄면 그 카드도 뺀다')
assert.equal(plain(ctx.chsReadings(bars, ind, null, 'D', null, { simple: true, gc: true, vp: null })).find(r => r.key === 'sr').word, '지지·저항', '거래량 없으면(비율 차트) 매물대 판정 없음')

// ── 그림 — 간단히 보기는 MACD 칸 없이 가격 칸이 80px 크고(350 → 430), 전체 614 그대로 ──
{
  const n = 126, off = bars.length - n
  const view = s => ({ bars: bars.slice(off), allBars: bars, ind, off, cur: 'USD', avg: null, frame: 'D', inProgress: false, log: false, ratio: false, ev: null, trades: [],
    simple: s, show: ctx.chsShowFor({ ma: true, gc: true, bb: false, div: true, sr: true, sig: true, vp: true, ev: true, my: true }, s) })
  const vs = view(true), svgS = ctx.chsChartSvg(vs), vf = view(false), svgF = ctx.chsChartSvg(vf)
  assert.ok(!svgS.includes('MACD(12,26,9)') && svgF.includes('MACD(12,26,9)'))
  assert.deepEqual(plain(vs.priceBox), { y: 14, h: 430 })
  assert.deepEqual(plain(vf.priceBox), { y: 14, h: 350 })
  assert.match(svgS, /viewBox="0 0 1100 614"/)
  assert.match(svgS, /height="592" fill="transparent"[^>]*data-chart-hit="chs"/, '마우스 칸은 RSI 칸 끝(606)까지')
  assert.ok(svgS.includes('class="chs-ma ma50"') && svgS.includes('class="chs-ma ma200"') && !svgS.includes('class="chs-ma ma20"'))
  assert.ok(!svgS.includes('chs-rsi-ma') && svgF.includes('chs-rsi-ma'), 'RSI 평균선은 전부 보기에서만')
  assert.ok(!svgS.includes('chs-sig ') && !svgS.includes('chs-div '), '신호·다이버전스 없음')
  for (const t of ['매물대 상단(VAH)', '매물 중심(POC)', '매물대 하단(VAL)']) { assert.ok(svgS.includes(t), t); assert.ok(svgF.includes(t), '전부 보기에도 ' + t) }
  // 매물대 이름표는 봉 위에 그린다(봉 밑에 깔려 가려지지 않게)
  assert.ok(svgS.indexOf('매물 중심(POC)') > svgS.indexOf('class="chs-ma ma200"'))
  // 옵션 이름표 상자와 같은 높이의 가격 눈금 글자는 빼고 선만(상자 밑에 겹쳐 깔렸다)
  const ev = { options: { callWall: 250, putWall: 240, maxPain: 245 }, earnings: [] }
  const vo = { ...view(false), ev }, svgO = ctx.chsChartSvg(vo)
  const tagYs = [...svgO.matchAll(/class="chs-opt-tag[^"]*"/g)].length
  assert.equal(tagYs, 3)
  const tickTexts = [...svgO.matchAll(/<text x="[\d.]+" y="([\d.]+)" class="chs-ax">/g)].map(m => +m[1] - 4)
  const tags = [...svgO.matchAll(/<rect x="[\d.]+" y="([\d.]+)" width="[\d.]+" height="16" rx="3" class="chs-opt-tag/g)].map(m => +m[1] + 8)
  for (const y of tickTexts.filter(y => y < 14 + 350)) for (const t of tags) assert.ok(Math.abs(y - t) >= 13, `눈금 ${y} 이 옵션 상자 ${t} 와 겹친다`)
}

// ── 자료 다시 받기 — 받은 지(또는 못 받고 마지막으로 물은 지) 한 시간 ──
{
  const now = 10_000_000_000, H = 3600_000
  assert.equal(vm.runInContext('CHS_FRESH_MS', ctx), H)
  assert.equal(ctx.chsStale({ at: now - H + 60_000 }, now), false)
  assert.equal(ctx.chsStale({ at: now - H - 1 }, now), true)
  assert.equal(ctx.chsStale({ at: now - 3 * H, triedAt: now - 600_000 }, now), false, '방금 다시 물었다가 못 받았으면 한 시간 기다린다')
  assert.equal(ctx.chsStale({}, now), true, '받은 시각을 모르면 묵은 것')
  assert.equal(ctx.chsStale(null, now), false, '없는 자료는 처음 받기(chsLoad)의 몫')
  const b2 = bars.map(b => ({ ...b }))
  assert.equal(ctx.chsSameBars(bars, b2), true)
  b2[b2.length - 1].c += 1
  assert.equal(ctx.chsSameBars(bars, b2), false, '마지막 봉 종가가 바뀌면 다시 그린다')
  assert.equal(ctx.chsSameBars(bars, bars.slice(1)), false)
}
// 다시 받기가 실제로 걸려 있는가 — 차트·옵션·지켜보는 종목·종목 상세
const render = block(src, 'cbRenderChart')
assert.match(render, /if \(\(!data && !_chsErr\[key\]\) \|\| chsStale\(data\)\) chsLoad\(_chsTkr, frame\);/)
assert.match(render, /if \(evOk && \(!_chsEv\[_chsTkr\] \|\| chsStale\(_chsEv\[_chsTkr\]\)\)\) chsLoadEvents\(_chsTkr\);/)
const load = block(src, 'chsLoad')
assert.match(load, /\(old && !chsStale\(old\)\)/)
assert.match(load, /catch\(e\)\{ if \(old\)\{ old\.triedAt = Date\.now\(\); changed = false; \} else _chsErr\[key\]/, '다시 받다 못 받으면 옛 그림을 지우지 않는다')
assert.match(load, /\(!old \|\| \(changed && !chsTyping\(\)\)\)/, '같은 봉이면·입력 중이면 다시 그리지 않는다')
assert.match(block(src, 'chsLoadEvents'), /if \(old && old\.success && !\(j && j\.success\)\)\{ old\.triedAt = Date\.now\(\);/, '옵션도 못 받으면 옛 값 그대로')
assert.match(block(src, 'chsWatchEnsure'), /\(!_chsCache\[t\] \|\| chsStale\(_chsCache\[t\]\)\)/)
assert.match(minervini, /if \(!_chsCache\[tkr\] \|\| chsStale\(_chsCache\[tkr\]\)\)\{/)

// ── 버튼 자리·기억 — 제목 줄 '로그' 옆(겹쳐 그리기 줄이 1280px 에서 두 줄로 내려앉지 않게), 고른 보기는 이 브라우저에 ──
assert.match(render, /<div class="chs-tools">\$\{frames\}\$\{logBtn\}\$\{simpleBtn\}\$\{ranges\}<\/div>/)
assert.match(render, /data-chs-simple="1" aria-pressed="\$\{simple\}" onclick="chsSimpleToggle\(\)"/)
assert.match(render, /CHS_OVERLAYS\.filter\(\(\[k\]\)=>!\(simple && CHS_SIMPLE_HIDE\.includes\(k\)\)\)/, '숨긴 지표의 버튼도 뺀다')
assert.match(src, /localStorage\.getItem\('chsSimple'\)==='1'/)
assert.match(block(src, 'chsSimpleToggle'), /localStorage\.setItem\('chsSimple'/)
assert.ok(constSrc('CHS_GUIDE').includes("['간단히 보기', "), "'읽는 법'에 간단히 보기")
assert.ok(constSrc('CHS_GUIDE').includes("['가격대별 거래량', "), "'읽는 법'에 매물대")

console.log('test_chart_simple: ok')
