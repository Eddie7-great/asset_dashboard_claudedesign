#!/usr/bin/env node
// 2026-12-14 화면 6건 — 차트 공부 가격 눈금(촘촘하게·로그 좁은 범위)·지표 칸 높이·드래그로 구간 재기·지켜보는 종목 접기,
// 종목 찾기 섹터 온도 접기, 상관 표 이름 말줄임, 말풍선 줄 나누기('넣은 돈과 값 변동' 등)
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import { readSource } from './_source.mjs'

const src = readSource('cobalt.js')
const core = readSource('script.js')
const ws = fs.readFileSync(new URL('../../workspace-ui.css', import.meta.url), 'utf8')
const wsp = fs.readFileSync(new URL('../../workspace-pages.js', import.meta.url), 'utf8')
const fin = fs.readFileSync(new URL('../../finance.js', import.meta.url), 'utf8')
const block = (text, name) => { const s = text.indexOf(`function ${name}(`); assert.ok(s >= 0, name); let d = 0; for (let j = text.indexOf('{', text.indexOf(')', s)); j < text.length; j++) { if (text[j] === '{') d++; else if (text[j] === '}' && --d === 0) return text.slice(s, j + 1) } }
const constOf = (text, name) => { const m = text.match(new RegExp(`const ${name} = [^\\n]*;`)); assert.ok(m, name); return m[0] }
const plain = x => JSON.parse(JSON.stringify(x))

// ── 1. 가격 눈금: 눈금 사이가 CHS_TICK_PX(26px) 이상인 가장 촘촘한 1·2·2.5·5 간격 ──
const ctx = vm.createContext({})
vm.runInContext(constOf(src, 'CHS_TICK_PX'), ctx)
for (const f of ['chsTicks', 'chsPriceTicks', 'chsLogTicksPx', 'chsTickDigits']) vm.runInContext(block(src, f), ctx)
{
  // 130~180 을 350px 에 — 예전 chsTicks(5개)는 간격을 20 으로 올려 140·160·180 셋만 보였다
  const t = plain(ctx.chsPriceTicks(130, 180, 350))
  assert.deepEqual(t, [130, 135, 140, 145, 150, 155, 160, 165, 170, 175, 180])
  assert.ok((t[1] - t[0]) * 350 / 50 >= 26, '눈금 사이 26px 이상')
  // 국내 큰 값(원)도 같은 기준
  const k = plain(ctx.chsPriceTicks(61200, 72400, 350))
  assert.ok(k.length >= 8, `국내 가격 눈금 ${k.length}개`)
  assert.ok((k[1] - k[0]) * 350 / (72400 - 61200) >= 26)
  assert.ok(k.every(v => v >= 61200 && v <= 72400))
  // 칸이 작으면 성기게
  assert.ok(ctx.chsPriceTicks(130, 180, 120).length < t.length)
  // 2.5 간격은 소수 한 자리, 정수 간격은 0자리
  assert.equal(ctx.chsTickDigits([140, 142.5, 145]), 1)
  assert.equal(ctx.chsTickDigits([140, 145, 150]), 0)
  assert.equal(ctx.chsTickDigits([0.25, 0.5]), 2)
}
{
  // 로그 — 좁은 범위(4배 안)는 고른 간격으로 여럿, 예전처럼 한두 개로 뭉치지 않는다
  const lo = 130, hi = 180, h = 350, Y = v => (Math.log(hi) - Math.log(v)) / (Math.log(hi) - Math.log(lo)) * h
  const t = plain(ctx.chsLogTicksPx(lo, hi, Y))
  assert.ok(t.length >= 6, `로그 좁은 범위 눈금 ${t.length}개`)
  for (let i = 1; i < t.length; i++) assert.ok(Y(t[i - 1]) - Y(t[i]) >= 26 - 1e-6, '로그 눈금 사이 26px 이상')
  // 넓은 범위(10~1000)는 1·2·5 같은 값에서 위로 26px 이상 떨어진 것만
  const lo2 = 10, hi2 = 1000, Y2 = v => (Math.log(hi2) - Math.log(v)) / (Math.log(hi2) - Math.log(lo2)) * h
  const w = plain(ctx.chsLogTicksPx(lo2, hi2, Y2))
  assert.equal(w[0], 10)
  assert.ok(w.includes(100) && w.includes(1000))
  for (let i = 1; i < w.length; i++) assert.ok(Y2(w[i - 1]) - Y2(w[i]) >= 26 - 1e-6)
  assert.deepEqual(plain(ctx.chsLogTicksPx(0, 10, Y)), [], '0 이하는 로그로 못 그린다')
}

// ── 2. 차트 칸 높이: 가격 350(예전 286)·거래량 40·RSI 62·MACD 48, 전체 614 그대로 ──
const svg = block(src, 'chsChartSvg')
assert.match(svg, /price:\{y:14,h:350\}, vol:\{y:372,h:40\}, rsi:\{y:464,h:62\}, macd:\{y:558,h:48\}/)
assert.match(svg, /H = 614;/)
assert.match(svg, /chsPriceTicks\(/, '일반 눈금은 화면 높이 기준')
assert.match(svg, /chsLogTicksPx\(/, '로그 눈금도 화면 높이 기준')
assert.match(svg, /view\.padR = padR/, '가격 이름표 폭에 맞춘 오른쪽 여백을 마우스 계산에도 넘긴다')
assert.match(block(src, 'mnvChartSvg'), /chsPriceTicks\(lo, hi, P\.price\.h\)/, '추세추종 차트도 같은 눈금')

// ── 3. 구간 재기: 마우스는 버튼 없이 누른 채 끌면, 터치는 버튼을 켰을 때만(끌면 화면이 움직여야 하므로) ──
assert.match(src, /if \(e\.button>0\) return;/)
assert.match(src, /if \(!chsMeasOn\(h\.pre\) && e\.pointerType!=='mouse'\) return;/, '종목 상세(trd)도 같은 규칙 — 2026-12-14 구간 보기 3번')
assert.match(src, /class="owner-tabs chs-meas-touch"/)
assert.match(ws, /@media \(hover:hover\) and \(pointer:fine\)\{\.chs-meas-touch\{display:none\}\}/, '마우스가 있는 화면에선 구간 재기 버튼을 숨긴다')
assert.match(src, /누른 채 끌면 구간 등락률/, '가격 말풍선에 끄는 법 안내')
assert.match(src, /_chsMeasDrag = true; chsHover\(null, h\.pre\);/, '끄는 동안 봉 말풍선을 닫는다(구간 이름표를 가리지 않게)')

// ── 4. 지켜보는 종목·섹터 온도 접기 — 처음엔 접힘, 머리 전체가 진짜 button(aria-expanded), 펼침 상태는 이 브라우저에만 ──
assert.match(src, /localStorage\.getItem\('chsWatchOpen'\)==='1'/)
assert.match(src, /localStorage\.getItem\('scrHeatOpen'\)==='1'/)
const watch = block(src, 'chsWatchHtml')
assert.match(watch, /<button type="button" class="cb-fold-head" data-chs-wfold="1" aria-expanded="\$\{unfolded\}" aria-controls="chs-watch-body" onclick="chsWatchFold\(\)">/)
assert.match(watch, /chs-watch is-folded/)
const heat = block(src, 'scrHeatHtml')
assert.match(heat, /<button type="button" class="cb-fold-head scr-heat-head" data-scr-heatfold="1"/)
assert.match(heat, /강한 순/, '접힌 섹터 온도는 강한 순 몇 개를 한 줄로')
assert.match(ws, /\.cb-fold-head\{[^}]*cursor:pointer/)
assert.match(ws, /\[aria-expanded="false"\] \.cb-fold-caret\{/)

// ── 5. 상관 표 이름: 말줄임 + 마우스 올리면 전체 이름, 열 이름 칸 높이는 가장 긴 이름만큼 ──
const rctx = vm.createContext({})
vm.runInContext(constOf(src, 'CB_CORR_LAB_MAX'), rctx)
for (const f of ['cbCorrNum', 'cbCorrHeadPx']) vm.runInContext(block(src, f), rctx)
assert.equal(rctx.cbCorrNum(-0.234), '−0.23', '음수는 − 기호(말풍선이 - 뒤에서 꺾이지 않게)')
assert.equal(rctx.cbCorrNum(0.5, 1), '0.5')
assert.equal(rctx.cbCorrNum(-0.04, 1), '0.0', '반올림해 0 이면 − 를 붙이지 않는다')
const shortH = rctx.cbCorrHeadPx(['QQQ', 'TSLA']), longH = rctx.cbCorrHeadPx(['TIGER MONEY MARKET ACTIVE'])
assert.ok(shortH < longH, '긴 이름일수록 칸이 높다')
assert.equal(longH, rctx.cbCorrHeadPx(['TIGER MONEY MARKET ACTIVE 아주 긴 이름 더 붙임']), '최대 폭에서 멈춘다(그 뒤는 …)')
assert.match(ws, /\.cb-vc-col>span\{[^}]*max-width:116px;overflow:hidden;text-overflow:ellipsis/)
assert.match(ws, /\.cb-vc-col\{[^}]*height:var\(--vc-head,96px\)/)
const corr = block(src, 'cbVolCorrCardHtml')
assert.match(corr, /--vc-head:\$\{cbCorrHeadPx\(/)
assert.match(corr, /cb-vc-rowh cb-tip-block" data-tip=/)

// ── 6. 말풍선: 한 줄로 이어 붙인 나열은 들어가지 않을 때만 ' · ' 에서 줄을 나눈다(괄호 안은 안 나눔) ──
const tctx = vm.createContext({})
vm.runInContext(constOf(core, 'TIP_LIST_SEG'), tctx)
vm.runInContext(block(core, 'tipSplitList'), tctx)
const never = () => false, always = () => true
assert.equal(tctx.tipSplitList('11월 · 새로 넣은 돈 ₩1 · 값 −₩2', never), '11월\n새로 넣은 돈 ₩1\n값 −₩2')
assert.equal(tctx.tipSplitList('11월 · 새로 넣은 돈 ₩1 · 값 −₩2', always), '11월 · 새로 넣은 돈 ₩1 · 값 −₩2', '들어가면 그대로')
assert.equal(tctx.tipSplitList('가 · 나', never), '가 · 나', '둘뿐이면 문장 속 · 일 수 있어 그대로')
assert.equal(tctx.tipSplitList('A (가 · 나 · 다) · B · C', never), 'A (가 · 나 · 다)\nB\nC', '괄호 안 · 는 나누지 않는다')
assert.equal(tctx.tipSplitList('짧은 · ' + '아주 긴 설명 문장이 여기에 길게 붙어서 서른두 자를 넘는 경우 · 끝', never), '짧은 · 아주 긴 설명 문장이 여기에 길게 붙어서 서른두 자를 넘는 경우 · 끝', '긴 문장 조각은 나열이 아니다')
assert.match(block(core, 'showTableFloatTip'), /tipSplitList\(formatTableFloatTipText\(text\), tipLineFits\(tip\)\)/)

// '넣은 돈과 값 변동' 막대 말풍선은 처음부터 한 줄에 하나
const flow = block(wsp, 'reportFlowChartHtml')
assert.match(flow, /\[label, \.\.\.items\]\.join\('\\n'\)|\[label,\.\.\.items\]\.join\('\\n'\)/)
assert.match(flow, /새로 넣은 돈/)
assert.match(flow, /값이 오르내린 몫/)
// 금액 표시의 음수도 − (U+2212)
assert.match(block(src, 'cbDisp'), /\(r<0\?'−':''\)/)
// 시세 출처 말풍선: 출처와 확인 시각을 두 줄로
assert.match(fin, /출처: \$\{[^}]+\}\\n/)

console.log('ok - 화면 6건(가격 눈금·칸 높이·드래그 구간·접기·상관 이름·말풍선 줄)')
