#!/usr/bin/env node
// 화면 검수 도구 — 예시 데이터로 앱을 띄워 테마·폭별 캡처를 찍고, 전후를 한 장으로 붙인다.
// 앱 코드가 아니다(배포되는 화면은 이 파일을 읽지 않는다). 쓰는 법은 .claude/skills/screen-review/SKILL.md.
//
//   node scripts/screen-review/review.mjs shot --out <폴더> [--views cdash,perf2] [--themes light,dark]
//        [--widths 1440] [--repo <앱 폴더>] [--inject a.js,b.js] [--impeccable <detect-antipatterns-browser.js>]
//   node scripts/screen-review/review.mjs compare --before <폴더> --after <폴더> --out <그림.png> [--view cdash] [--width 1440]
//   node scripts/screen-review/review.mjs contrast [--views cdash,perf2] [--themes light,dark] [--repo <앱 폴더>] [--inject a.css] [--out 결과.json]
//   node scripts/screen-review/review.mjs scan [--views ...(기본 전부)] [--widths 1440,1280,1024,390] [--themes light] — 숫자 잘림·카드 밖 넘침·12px 미만(그림 글자는 그린 크기)·NaN·스크립트 오류
//        768px 이하 폭은 터치 휴대폰으로 연다(누름 칸 44px 규칙이 걸린다)
//   node scripts/screen-review/review.mjs numbers — 소유주 넷의 합 = 전체(홈·보유·배당·적립식 숫자 칸)
//   node scripts/screen-review/review.mjs crop --views tax2 --sel ".cb-tax-summary-grid" [--widths 1440] [--max 1] [--click <선택자>] [--inject a.js] --out <폴더> — 한 부분만 잘라 찍기
//   scan --crops <폴더> — 찾은 결함마다 카드를 잘라 찍는다
//   모든 명령에 --fixture default|empty|big|<파일> (기본 default = fixture.mjs, empty = 보유 없음, big = 큰 금액)
//
// 브라우저 밖으로는 나가지 않는다: /api/* 는 가짜 응답, CDN·글꼴은 npm 꾸러미를 받아 대신 준다(클라우드 프록시가 CDN 을 막는다).
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
// 예시 데이터 고르기 — 빈 데이터·큰 금액에서도 같은 점검을 돌린다(2026-12-13)
const FIXTURES = { default: './fixture.mjs', empty: './fixture-empty.mjs', big: './fixture-big.mjs' }
const FIX_ARG = (() => { const i = process.argv.indexOf('--fixture'); return i > 0 ? process.argv[i + 1] : 'default' })()
const FIX = await import(FIXTURES[FIX_ARG] ? new URL(FIXTURES[FIX_ARG], import.meta.url).href : pathToFileURL(path.resolve(FIX_ARG)).href)
const { assets, ext, benchFor, divFor } = FIX

const require = createRequire(import.meta.url)
const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO_DEFAULT = path.resolve(HERE, '../..')
const CACHE = path.join(os.homedir(), '.cache', 'screen-review')
// 앱의 테마 이름은 default/dark — 사람에게는 라이트/다크으로 부른다.
const THEME_KEY = { light: 'default', dark: 'dark' }
const MIME = { '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' }
const PKGS = {
  plotly: ['plotly.js-dist-min@2.26.0', 'plotly.min.js'],
  nk400: ['@fontsource/noto-sans-kr@5', 'files/noto-sans-kr-korean-400-normal.woff2'],
  nk700: ['@fontsource/noto-sans-kr@5', 'files/noto-sans-kr-korean-700-normal.woff2'],
  m500: ['@fontsource/manrope@5', 'files/manrope-latin-500-normal.woff2'],
  m700: ['@fontsource/manrope@5', 'files/manrope-latin-700-normal.woff2'],
  m800: ['@fontsource/manrope@5', 'files/manrope-latin-800-normal.woff2'],
}
const FONT_CSS = [['Noto Sans KR', '400', 'nk400'], ['Noto Sans KR', '500 900', 'nk700'], ['Manrope', '500 600', 'm500'], ['Manrope', '700', 'm700'], ['Manrope', '800', 'm800']]
  .map(([f, w, k]) => `@font-face{font-family:'${f}';font-weight:${w};src:url(http://app.local/__f/${k}.woff2)}`).join('')
const FIXED_NOW = '2026-12-02T14:40:00+09:00' // 예시 데이터가 이 날짜에 맞춰져 있다 — 날짜가 바뀌어도 전후 캡처가 같은 조건이 되게 고정

function args(argv) {
  const o = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) o[argv[i].slice(2)] = argv[i + 1], i++
    else o._.push(argv[i])
  }
  return o
}
const list = (v, d) => String(v || d).split(',').map(s => s.trim()).filter(Boolean)

// 글꼴·Plotly 꾸러미를 한 번 받아 캐시에 둔다.
function asset(key) {
  const [spec, file] = PKGS[key]
  const dir = path.join(CACHE, spec.replace(/[@/]/g, '_'))
  const full = path.join(dir, 'package', file)
  if (!fs.existsSync(full)) {
    fs.mkdirSync(dir, { recursive: true })
    const tgz = execFileSync('npm', ['pack', spec, '--silent'], { cwd: dir }).toString().trim().split('\n').pop()
    execFileSync('tar', ['xzf', tgz], { cwd: dir })
  }
  return full
}

async function openApp(browser, repo, width) {
  // 앱의 날짜·시각은 브라우저 지역 시간이다 — 컨테이너 기본(UTC)으로 찍으면 FOMC 19:00·'오전 05:40'처럼 한국 시간과 다르게 보인다.
  // 휴대폰 폭(768 이하)은 진짜 휴대폰처럼 연다(2026-12-18) — 터치 화면(pointer:coarse)이라야 style.css 의 누름 칸 44px 규칙이 걸린다.
  // 예전엔 마우스 PC 창만 390px 로 줄여 찍어 실제 휴대폰 모습(버튼 높이·'구간 재기' 줄 등)과 달랐다. 사람이 볼 캡처라 2배로 찍는다.
  const phone = width <= 768
  const p = await browser.newPage({ viewport: { width, height: phone ? 844 : 1000 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, timezoneId: 'Asia/Seoul', locale: 'ko-KR' })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  await p.route('**/*', async r => {
    const u = new URL(r.request().url())
    if (u.host.includes('googleapis')) return r.fulfill({ body: FONT_CSS, contentType: 'text/css' })
    if (u.host.includes('plot.ly')) return r.fulfill({ path: asset('plotly'), contentType: 'application/javascript' })
    if (u.host !== 'app.local') return r.abort()
    if (u.pathname.startsWith('/__f/')) return r.fulfill({ path: asset(path.basename(u.pathname, '.woff2')), contentType: 'font/woff2' })
    if (u.pathname === '/api/auth') return r.fulfill({ json: { success: true, authenticated: true } })
    if (u.pathname === '/api/kv') {
      if (r.request().method() === 'POST') return r.fulfill({ json: { result: 'OK', revision: 2 } }) // 저장은 버린다
      const k = u.searchParams.get('key')
      return r.fulfill({ json: { result: JSON.stringify(k === 'assets' ? assets : k === 'ext_data' ? ext : {}), revision: 1 } })
    }
    if (u.pathname === '/api/dashboard' && u.searchParams.get('type') === 'benchmark') return r.fulfill({ json: benchFor(u.href) })
    if (u.pathname === '/api/price' && u.searchParams.get('type') === 'ohlcv' && FIX.ohlcvFor) return r.fulfill({ json: FIX.ohlcvFor(u.searchParams) }) // 차트 공부·상관표용 지어낸 봉
    if (u.pathname === '/api/price' && u.searchParams.get('type') === 'chart_events' && FIX.chartEventsFor) return r.fulfill({ json: FIX.chartEventsFor(u.searchParams) }) // 차트 공부 실적 E·옵션 가격대(지어낸 값)
    if (u.pathname === '/api/price' && u.searchParams.get('type') === 'dividend') return r.fulfill({ json: divFor((u.searchParams.get('tickers') || '').split(',')) })
    if (u.pathname.startsWith('/api/')) return r.fulfill({ json: { success: false } }) // 못 받은 값 → 앱이 '—' 로 그린다
    const f = path.join(repo, decodeURIComponent(u.pathname === '/' ? 'index.html' : u.pathname))
    if (!f.startsWith(repo) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' })
    let body = fs.readFileSync(f)
    if (f.endsWith('index.html')) body = body.toString().replace(/ integrity="[^"]*"/g, '') // 대신 준 Plotly 라 SRI 를 뗀다
    return r.fulfill({ body, contentType: MIME[path.extname(f)] || 'text/plain' })
  })
  await p.clock.install({ time: new Date(FIXED_NOW) })
  await p.goto('http://app.local/')
  await p.fill('#login-pw', 'x')
  await p.press('#login-pw', 'Enter')
  await p.waitForTimeout(4000)
  await p.addStyleTag({ content: '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition:none!important}' })
  // 물 움직임(pages/liquid.js)은 JS 라 위 CSS 로 멈추지 않는다 — 움직임 줄이기로 열어 처음부터 끝 모양으로 찍는다
  await p.emulateMedia({ reducedMotion: 'reduce' })
  return { p, errors }
}

// 스크롤 영역을 펼쳐 화면 전체 높이를 한 장에 담는다(배경 포함 — 라이트 유리판 뒤 빛이 빠지면 색이 달라 보인다).
async function fullShot(p, file, width) {
  await p.evaluate(() => {
    document.querySelectorAll('.content-area').forEach(e => { e.style.overflow = 'visible'; e.style.height = 'auto' })
    document.documentElement.style.height = 'auto'; document.body.style.height = 'auto'
    const l = document.querySelector('.layout'); if (l) { l.style.height = 'auto'; l.style.minHeight = '100vh' }
    document.querySelectorAll('.is-entering').forEach(e => e.classList.remove('is-entering'))
  })
  const h = await p.evaluate(() => Math.ceil(Math.max(document.documentElement.scrollHeight, document.querySelector('.layout')?.scrollHeight || 0)))
  await p.setViewportSize({ width, height: Math.min(h + 10, 6000) })
  await p.waitForTimeout(500)
  await p.screenshot({ path: file, fullPage: true, timeout: 20000 })
  await p.evaluate(() => {
    document.querySelectorAll('.content-area').forEach(e => { e.style.overflow = ''; e.style.height = '' })
    const l = document.querySelector('.layout'); if (l) { l.style.height = ''; l.style.minHeight = '' }
  })
  await p.setViewportSize({ width, height: width <= 768 ? 844 : 1000 })
}

async function shot(o) {
  const { chromium } = require('playwright')
  const out = path.resolve(o.out || 'shots')
  const repo = path.resolve(o.repo || REPO_DEFAULT)
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch()
  const report = []
  for (const width of list(o.widths, '1440').map(Number)) {
    const { p, errors } = await openApp(browser, repo, width)
    for (const theme of list(o.themes, 'light,dark')) {
      for (const view of list(o.views, 'cdash')) {
        await p.evaluate(([t, v]) => { setTheme(t); switchView(v) }, [THEME_KEY[theme] || theme, view])
        await p.waitForTimeout(1500)
        for (const f of list(o.inject, '')) await p.addScriptTag({ path: path.resolve(f) })
        const file = path.join(out, `${view}-${theme}-${width}.png`)
        const row = { view, theme, width, file }
        if (o.impeccable) {
          // Impeccable 검사기: 저장소에 설치하지 않고 바깥에서 주입만 한다. 대비 지적은 유리판 뒤 그라데이션을 배경으로 잘못 읽는 오탐이 많다.
          await p.evaluate(() => { window.__IMPECCABLE_CONFIG__ = { autoScan: false } })
          if (!(await p.evaluate(() => typeof window.impeccableDetectAsync === 'function'))) await p.addScriptTag({ path: path.resolve(o.impeccable) })
          row.impeccable = await p.evaluate(() => window.impeccableDetectAsync({ visualContrast: true }))
        }
        // 결산 리포트는 장마다 창 높이를 쓰는 화면이라 펼치면 끝없이 길어진다 — 보이는 창만 찍는다.
        if (/^report/.test(view)) await p.screenshot({ path: file })
        else await fullShot(p, file, width)
        report.push(row)
        console.log('찍음', file)
      }
    }
    if (errors.length) console.log(`스크립트 오류 ${errors.length}건(${width}px):\n  ` + [...new Set(errors)].join('\n  '))
    await p.close()
  }
  await browser.close()
  if (o.impeccable) fs.writeFileSync(path.join(out, 'impeccable.json'), JSON.stringify(report, null, 1))
}

// 글자 대비를 실제 화면 픽셀로 잰다 — 유리판(반투명+흐림) 뒤 그라데이션이 섞인 진짜 바탕을 쓰려고,
// 글자를 투명하게 한 화면을 찍어 글자 상자 안 픽셀 평균을 바탕으로 본다(검사기는 유리판 뒤를 잘못 잰다).
async function contrast(o) {
  const { chromium } = require('playwright')
  const repo = path.resolve(o.repo || REPO_DEFAULT)
  const browser = await chromium.launch()
  const { p, errors } = await openApp(browser, repo, Number(o.width || 1440))
  for (const f of list(o.inject, '')) await p.addStyleTag({ content: fs.readFileSync(path.resolve(f), 'utf8') })
  const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]) }
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) }
  const rows = []
  for (const theme of list(o.themes, 'light,dark')) for (const view of list(o.views, 'cdash')) {
    await p.evaluate(([t, v]) => { setTheme(t); switchView(v) }, [THEME_KEY[theme] || theme, view])
    await p.waitForTimeout(1500)
    const items = await p.evaluate(() => {
      document.querySelectorAll('.is-entering').forEach(e => e.classList.remove('is-entering'))
      const cs = getComputedStyle(document.body), tok = {}
      for (const t of ['--t1', '--t2', '--t3', '--acc', '--acc-tx', '--nav-on', '--up', '--dn', '--warn', '--warn-tx']) {
        const d = document.createElement('i'); d.style.color = cs.getPropertyValue(t); document.body.appendChild(d); const c = getComputedStyle(d).color; d.remove(); (tok[c] = tok[c] || []).push(t)
      }
      const res = [], W = innerWidth, H = innerHeight
      for (const el of document.querySelectorAll('body *')) {
        const txt = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('')
        if (!txt || el.closest('.modal,[hidden],#login-overlay,.boot-splash,[aria-hidden="true"]')) continue
        if (el.closest('details:not([open])') && !el.closest('summary')) continue // 접힌 칸 속 글자는 상자는 잡혀도 화면에 없다
        const r = el.getBoundingClientRect(), st = getComputedStyle(el)
        if (r.width < 4 || r.height < 6 || r.bottom < 0 || r.top > H - 10 || r.right < 0 || r.left > W || st.visibility === 'hidden' || +st.opacity < .2) continue
        res.push({ txt: txt.slice(0, 24), color: st.color, tok: (tok[st.color] || []).join('/'), fs: st.fontSize, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) })
      }
      return res
    })
    const st = await p.addStyleTag({ content: '*{color:transparent!important;text-shadow:none!important}svg text{fill:transparent!important}' })
    await p.waitForTimeout(250)
    const shot = (await p.screenshot()).toString('base64')
    await st.evaluate(e => e.remove())
    const bgs = await p.evaluate(async ([b64, boxes]) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0)
      const d = g.getImageData(0, 0, c.width, c.height)
      return boxes.map(({ x, y, w, h }) => { const s = [0, 0, 0]; let n = 0
        for (let yy = Math.max(0, y); yy < Math.min(d.height, y + h); yy += 2) for (let xx = Math.max(0, x); xx < Math.min(d.width, x + w); xx += 2) { const i = (yy * d.width + xx) * 4; s[0] += d.data[i]; s[1] += d.data[i + 1]; s[2] += d.data[i + 2]; n++ }
        return n ? s.map(v => Math.round(v / n)) : [255, 255, 255] })
    }, [shot, items])
    items.forEach((it, k) => {
      const fg = it.color.match(/[\d.]+/g).map(Number), a = fg[3] ?? 1, bg = bgs[k]
      rows.push({ theme, view, ...it, bg, cr: +ratio([0, 1, 2].map(i => fg[i] * a + bg[i] * (1 - a)), bg).toFixed(2) })
    })
  }
  await browser.close()
  for (const theme of [...new Set(rows.map(r => r.theme))]) {
    const rs = rows.filter(r => r.theme === theme), bad = rs.filter(r => r.cr < 4.5), min = {}
    for (const r of rs) { const k = r.tok || r.color; min[k] = Math.min(min[k] ?? 99, r.cr) }
    console.log(`${theme}: 4.5:1 미달 ${bad.length}/${rs.length} | 가장 낮은 값 ` + Object.entries(min).sort((a, b) => a[1] - b[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join(' · '))
    for (const r of bad.slice(0, 40)) console.log(`   ${r.cr.toFixed(2)} ${r.view} "${r.txt}" ${r.tok || r.color} ${r.fs}`)
  }
  if (errors.length) console.log('스크립트 오류:\n  ' + [...new Set(errors)].join('\n  '))
  if (o.out) fs.writeFileSync(path.resolve(o.out), JSON.stringify(rows, null, 1))
}

// 전(위)·후(아래) × 라이트·다크(가로) 한 장. 이미지 파일 이름은 shot 이 만든 `<view>-<theme>-<width>.png`.
async function compare(o) {
  const { chromium } = require('playwright')
  const view = o.view || 'cdash', width = o.width || '1440'
  const themes = list(o.themes, 'light,dark')
  const img = (dir, t) => {
    const f = path.resolve(dir, `${view}-${t}-${width}.png`)
    return fs.existsSync(f) ? `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">` : '<div class="none">없음</div>'
  }
  const NAME = { light: '라이트', dark: '다크' }
  const row = (label, dir) => `<div class="lab">${label}</div>` + themes.map(t => `<figure>${img(dir, t)}<figcaption>${NAME[t] || t}</figcaption></figure>`).join('')
  const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#fff;font:600 22px sans-serif;color:#222}
    .g{display:grid;grid-template-columns:repeat(${themes.length},1fr);gap:16px}.lab{grid-column:1/-1;margin-top:8px}
    figure{margin:0}img{width:100%;border:1px solid #ccc}figcaption{font-size:16px;color:#555;margin-top:4px}.none{padding:40px;border:1px dashed #aaa}</style>
    <div class="g">${row('전', o.before)}${row('후', o.after)}</div>`
  const browser = await chromium.launch()
  const p = await browser.newPage({ viewport: { width: 2400, height: 1000 }, deviceScaleFactor: 1 })
  await p.setContent(html)
  await p.waitForTimeout(300)
  await p.screenshot({ path: path.resolve(o.out || `${view}-전후-세테마.png`), fullPage: true })
  await browser.close()
  console.log('붙임', o.out)
}

// 모든 화면 × 폭 × 테마에서 결함을 센다 — 숫자 잘림(…)·카드 밖 넘침·화면 밖·12px 미만 글자·NaN/undefined·스크립트 오류.
// 일부러 그런 것은 빼고 센다: 표 머리글 정렬 화살표(머리글 칸 밖 8px 안), 이름·설명 말줄임에 말풍선이 있는 것, 스스로 옆으로 미는 표.
const ALL_VIEWS = 'cdash,perf2,risk2,chart2,trend2,value2,macro2,screen2,divm,gift2,tax2,dca2,plan2,rebal2,sim2,etf2,data2,acct2,cal2,more2,report2,reporty,holdings,cashflow,bubble'
function textOverlaps(view) {
  const op = new Map()
  const alpha = el => { if (!el || el === document.documentElement) return 1; if (op.has(el)) return op.get(el); const cs = getComputedStyle(el); const v = (cs.visibility === 'hidden' || cs.display === 'none' ? 0 : +cs.opacity) * alpha(el.parentElement); op.set(el, v); return v }
  const clips = new Map()
  const clipOf = el => {
    if (!el || el === document.body) return [-1e9, -1e9, 1e9, 1e9]
    if (clips.has(el)) return clips.get(el)
    let c = clipOf(el.parentElement); const cs = getComputedStyle(el)
    // 숨김(hidden·clip)만 자른다 — 스크롤 칸(auto·scroll)은 밀면 보이므로 화면 아래쪽 카드도 잰다
    const cut = v => v === 'hidden' || v === 'clip', q = el.getBoundingClientRect()
    if (!(el instanceof SVGElement) && cut(cs.overflowX)) c = [Math.max(c[0], q.left), c[1], Math.min(c[2], q.right), c[3]]
    if (!(el instanceof SVGElement) && cut(cs.overflowY)) c = [c[0], Math.max(c[1], q.top), c[2], Math.min(c[3], q.bottom)]
    clips.set(el, c); return c
  }
  const turned = el => { for (let p = el, k = 0; p && k < 3; p = p.parentElement, k++) { const t = getComputedStyle(p).transform; if (t && t !== 'none' && !/^matrix\(1, 0, 0, 1,/.test(t)) return true } return false }
  // 옆으로 미는 칸(overflow-x auto·scroll) 밖으로 밀려 나간 글자는 그 칸 밖의 글자와 겹쳐 보이지 않는다 — 다른 칸의 글자끼리는 보이는 부분만 잰다
  // (휴대폰 성과 월별 수익률: 표를 최근 달로 밀어 두면 앞 달 칸이 왼쪽 연도 표 자리에 걸쳐 있다, 2026-12-18)
  const xsOf = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return p } return null }
  const items = [], range = document.createRange()
  const walker = document.createTreeWalker(view, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent, el = n.parentElement
    if (!t.trim() || !el || el.closest('.sr-only,[hidden],template,script,style,option,.table-float-tip') || alpha(el) < 0.2) continue
    if (el.closest('details:not([open])') && !el.closest('summary')) continue // 접힌 칸 속 글자는 상자는 잡혀도 화면에 없다
    const c = clipOf(el), rs = [], tilt = turned(el)
    // 글자 상자(글꼴 위아래 여유 포함)는 글자 크기보다 크다 — 큰 제목(줄 높이 1)이 바로 위 작은 글과 상자만 닿는 것을 겹침으로 세지 않게 글자 크기만큼으로 줄인다
    const fsz = parseFloat(getComputedStyle(el).fontSize) || 0
    if (tilt) for (let i = 0; i < t.length; i++) { if (!t[i].trim()) continue; range.setStart(n, i); range.setEnd(n, i + 1); rs.push(...range.getClientRects()) }
    else { range.selectNodeContents(n); rs.push(...range.getClientRects()) }
    for (const r of rs) {
      const pad = tilt || el instanceof SVGElement ? 0 : Math.max(0, (r.height - fsz) / 2)
      const b = [Math.max(r.left, c[0]), Math.max(r.top + pad, c[1]), Math.min(r.right, c[2]), Math.min(r.bottom - pad, c[3])]
      if (b[2] - b[0] > 1 && b[3] - b[1] > 1) { const xs = xsOf(el), q = xs && xs.getBoundingClientRect(); items.push({ el, b, h: r.height - 2 * pad, xs, xv: q ? [Math.max(b[0], q.left), Math.min(b[2], q.right)] : [b[0], b[2]] }) }
    }
  }
  items.sort((a, b) => a.b[1] - b.b[1])
  const out = [], seen = new Set()
  const name = el => `${el.tagName.toLowerCase()}${el.classList && el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''} "${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length && items[j].b[1] < items[i].b[3]; j++) {
    const A = items[i], B = items[j]
    if (A.el === B.el || A.el.contains(B.el) || B.el.contains(A.el)) continue
    const ax = A.xs === B.xs ? [A.b[0], A.b[2]] : A.xv, bx = A.xs === B.xs ? [B.b[0], B.b[2]] : B.xv
    const w = Math.min(ax[1], bx[1]) - Math.max(ax[0], bx[0]), h = Math.min(A.b[3], B.b[3]) - Math.max(A.b[1], B.b[1])
    if (w < 3 || h < 0.4 * Math.min(A.h, B.h)) continue
    const k = [name(A.el), name(B.el)].sort().join('|'); if (seen.has(k)) continue; seen.add(k)
    const box = A.el.closest('.cb-panel,.pro-kpi') || A.el.parentElement, q = box.getBoundingClientRect()
    out.push({ kind: '글자 겹침', el: name(A.el) + ' ↔ ' + name(B.el), box: [q.left, q.top + scrollY, q.width, q.height].map(Math.round) })
  }
  return out
}
function scanPage() {
  const view = document.querySelector('.view-section.active') || document.body
  const out = []
  const vis = el => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' }
  const label = el => `${el.tagName.toLowerCase()}${el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : ''} "${(el.innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50)}"`
  const numeric = el => /[0-9]/.test(el.textContent || '') && /[₩$%¥]|[0-9],[0-9]{3}|주|개|원/.test(el.textContent || '')
  const tipped = el => !!el.closest('[data-tip],[title],[data-overflow-tip]')
  // 표를 감싼 칸(카드 자신 포함)이 옆으로 미는 칸이면 넘친 게 아니다 — 좁은 창 배당·적립식 표는 일부러 옆으로 민다
  const inScroll = (el, stop) => { for (let p = el.parentElement; p; p = p.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true; if (p === stop) break } return false }
  const all = [...view.querySelectorAll('*')].filter(el => !el.closest('svg') && !el.closest('.sr-only') && vis(el))
  for (const el of all) {
    const cs = getComputedStyle(el), hasText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())
    const over = el.scrollWidth - el.clientWidth
    const sortArrow = el.matches('th.sortable') && over <= 8
    if (!sortArrow && over > 1 && el.clientWidth > 0 && (cs.textOverflow === 'ellipsis' || ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && hasText))) {
      if (numeric(el) || !tipped(el)) out.push({ kind: numeric(el) ? '숫자 잘림' : '말풍선 없는 잘림', el: label(el), over })
    }
    if (!hasText) continue
    const panel = el.closest('.cb-panel, .modal-content, .modal-box')
    if (panel && panel !== el && !inScroll(el, panel)) {
      const r = el.getBoundingClientRect(), pr = panel.getBoundingClientRect(), d = Math.max(r.right - pr.right, pr.left - r.left)
      if (d > 2) out.push({ kind: '카드 밖', el: label(el), over: Math.round(d) })
    }
    const r = el.getBoundingClientRect()
    if (r.right > document.documentElement.clientWidth + 2 && !inScroll(el, null)) out.push({ kind: '화면 밖', el: label(el) })
    const f = parseFloat(cs.fontSize)
    if (f < 11.5) out.push({ kind: '12px 미만', el: label(el), fs: f })
  }
  // 그림(SVG) 글자는 그린 크기로 잰다(2026-12-18) — viewBox 를 칸보다 넓게 잡으면 CSS 가 줄여서 12px 글자가 휴대폰 3.5px·1280px 창 8px 가 됐다
  // (성과 누적 수익률·이번 달 계단, 세금 그래프, 차트 공부). 글자 크기 × 화면 배율(getScreenCTM). 국기·가상화폐 배지 같은 작은 아이콘은 예외(ui-common.md).
  for (const t of view.querySelectorAll('svg text')) {
    const s = t.ownerSVGElement
    if (!s || !t.textContent.trim() || !vis(t)) continue
    if (s.getAttribute('aria-hidden') === 'true' && s.getBoundingClientRect().width < 40) continue
    const m = t.getScreenCTM(), d = parseFloat(getComputedStyle(t).fontSize) * (m ? Math.hypot(m.a, m.b) : 1)
    if (d < 11.5) out.push({ kind: '그림 글자 12px 미만', el: `svg.${(s.getAttribute('class') || '').split(' ')[0]} "${t.textContent.trim().slice(0, 20)}"`, over: +d.toFixed(1) })
  }
  // 나란히 놓인 카드의 큰 숫자가 같은 높이에 있는가(2026-12-13 Eddie '카드 숫자 높이 들쭉날쭉') — 한 줄에 놓인 형제 카드(위 끝이 같은 것)마다
  // 가장 큰 숫자 글자를 찾아, 글자 크기가 같은 카드끼리 위 끝이 3px 넘게 다르면 센다. 세부 줄은 카드마다 첫 숫자 줄끼리 같은 방식으로 본다.
  // 대표 값은 숫자가 아니어도 센다('고정비 등록 필요'·'미확인' 같은 큰 글자) — 세부 줄은 아래에서 숫자만 고른다
  const numLeaf = el => [...el.querySelectorAll('*')].filter(x => vis(x) && !x.closest('svg') && [...x.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && (numeric(x) || parseFloat(getComputedStyle(x).fontSize) >= 17))
  const rowsOf = new Map()
  for (const parent of [view, ...view.querySelectorAll('*')]) {
    if (parent.closest && parent.closest('svg')) continue
    const kids = [...parent.children].filter(k => vis(k) && k.getBoundingClientRect().width > 80)
    if (kids.length < 2) continue
    const byTop = new Map()
    kids.forEach(k => { const t = Math.round(k.getBoundingClientRect().top / 3); if (!byTop.has(t)) byTop.set(t, []); byTop.get(t).push(k) })
    for (const grp of byTop.values()) if (grp.length >= 2 && grp.every(k => k.getBoundingClientRect().height > 40)) rowsOf.set(grp[0], grp)
  }
  for (const grp of rowsOf.values()) {
    const heroes = grp.map(k => { const ls = numLeaf(k); if (!ls.length) return null; const fs = Math.max(...ls.map(x => parseFloat(getComputedStyle(x).fontSize))); if (fs < 17) return null; const h = ls.find(x => parseFloat(getComputedStyle(x).fontSize) === fs); return { k, h, fs, top: h.getBoundingClientRect().top, rest: ls.filter(x => numeric(x) && parseFloat(getComputedStyle(x).fontSize) < fs && x.getBoundingClientRect().top > h.getBoundingClientRect().bottom - 1) } })
    const same = heroes.filter(Boolean)
    if (same.length < 2 || same.some(x => Math.abs(x.fs - same[0].fs) > 0.5)) continue
    const tops = same.map(x => x.top), d = Math.max(...tops) - Math.min(...tops)
    if (d > 3) out.push({ kind: '카드 숫자 높이 어긋남', el: same.map(x => label(x.h).replace(/^\S+ /, '')).join(' / ') + ' @' + label(same[0].k.parentElement).split(' ')[0], over: Math.round(d) })
    const firsts = same.map(x => x.rest[0]).filter(Boolean)
    // 같은 종류(태그·클래스)의 줄끼리만 — 각주와 작은 그림의 눈금 글자처럼 다른 것을 비교하지 않는다
    const kind = f => f.tagName + '.' + f.className
    if (firsts.length === same.length && firsts.every(f => kind(f) === kind(firsts[0]) && Math.abs(parseFloat(getComputedStyle(f).fontSize) - parseFloat(getComputedStyle(firsts[0]).fontSize)) < 0.5)) {
      // 위 끝이나 아래 끝 중 하나라도 맞으면 맞춘 것 — 바닥에 붙인 각주가 한 장만 두 줄로 접힌 것은 어긋남이 아니다
      const ft = firsts.map(f => f.getBoundingClientRect().top), fb = firsts.map(f => f.getBoundingClientRect().bottom)
      // 세부 줄은 6px 까지 봐준다 — 아래에 붙인 각주 한 장이 두 줄로 접히면 줄 높이 차이로 4~5px 생긴다(배당 휴대폰). 실제 어긋남은 18~26px 였다
      const fd = Math.min(Math.max(...ft) - Math.min(...ft), Math.max(...fb) - Math.min(...fb))
      if (fd > 6) out.push({ kind: '세부 줄 높이 어긋남', el: firsts.map(f => label(f).replace(/^\S+ /, '')).join(' / ') + ' @' + label(same[0].k.parentElement).split(' ')[0], over: Math.round(fd) })
    }
  }
  // 제목 줄의 보조 글이 좁아서 혼자 다음 줄로 떨어졌는가(2026-12-13 Eddie '카드 제목 아래 우측정렬된 글자가 새로운 줄을 차지해서 거슬려') —
  // 줄바꿈하는 flex 머리 칸(아이 6개 이하)에서 둘째 줄부터가 누를 것 없는 작은 글자뿐이면 센다. 빼는 것: 범례·칩처럼 같은 종류가 이어서 접힌 것,
  // 왼쪽에 붙은 긴 설명 문단(40자 넘게 — 원래 문단이다). 오른쪽에 붙인 글이 혼자 내려오면 길이와 상관없이 센다. 줄 첫머리의 '·' 도 센다.
  const fs = el => parseFloat(getComputedStyle(el).fontSize)
  const kindOf = el => el.tagName + '.' + el.className
  const interactive = el => el.matches('button,a,input,select,textarea,label,[role="button"],[role="tab"]') || !!el.querySelector('button,a,input,select,textarea,[role="button"],[role="tab"]')
  const rightSide = el => { const s = getComputedStyle(el), pr = el.parentElement.getBoundingClientRect(), r = el.getBoundingClientRect(); return s.marginLeft !== '0px' && pr.right - r.right < 2 && r.left - pr.left > 24 || s.textAlign === 'right' || s.textAlign === 'end' }
  for (const c of all) {
    const cs = getComputedStyle(c)
    if (!/flex/.test(cs.display) || cs.flexWrap === 'nowrap' || cs.flexDirection.startsWith('column')) continue
    if (c.matches('summary,button,[role="button"]')) continue // 누르는 칸 안의 '보기 ▸' 같은 표시는 보조 글이 아니다
    const kids = [...c.children].filter(k => vis(k) && getComputedStyle(k).position !== 'absolute')
    if (kids.length < 2 || kids.length > 6) continue
    const lines = []
    for (const k of kids) { const r = k.getBoundingClientRect(), ln = lines.find(l => r.top < l.bottom - 2); if (ln) { ln.kids.push(k); ln.bottom = Math.max(ln.bottom, r.bottom) } else lines.push({ top: r.top, bottom: r.bottom, kids: [k] }) }
    if (lines.length < 2) continue
    const firstFs = Math.max(...lines[0].kids.map(fs)), firstKinds = new Set(lines[0].kids.map(kindOf))
    const box = () => { const pr = (c.closest('.cb-panel,.pro-kpi,.cb-tax-summary-card') || c).getBoundingClientRect(); return [pr.left, pr.top + scrollY, pr.width, pr.height].map(Math.round) }
    for (const ln of lines.slice(1)) {
      const first = ln.kids[0], txt = ln.kids.map(k => (k.innerText || '').trim()).join(' ')
      if (/^[·•|]$/.test((first.innerText || '').trim())) { out.push({ kind: '구분점으로 시작하는 줄', el: label(c), box: box() }); continue }
      if (!ln.kids.every(k => !interactive(k) && (k.innerText || '').trim() && fs(k) <= firstFs + 0.5)) continue
      if (ln.kids.every(k => firstKinds.has(kindOf(k)))) continue // 범례·칩·같은 종류 목록이 이어서 접힘
      if (ln.kids.every(k => [...k.children].some(x => !x.textContent.trim()))) continue // 색 견본이 달린 범례 — 그래프를 읽는 데 필요하다
      if (!rightSide(first) && txt.length > 20) continue // 왼쪽에 붙은 설명 문장(휴대폰 계좌 줄의 진단 글 등) — 원래 글 흐름이다
      if (ln.kids.every(k => k.matches('.cb-risk-pt'))) continue // 리스크 감점 배지는 항목 이름을 쪼개지 않으려고 일부러 다음 줄로(2026-12-03 사용자 지적 '추정 연 / 변동성')
      out.push({ kind: '보조 글 따로 한 줄', el: label(first) + ' @' + label(c).split(' ')[0], box: box() })
    }
  }
  // 숨긴 보조 글(cbFitSubSweep)은 같은 글이 머리 칸의 말풍선에 있어야 한다 — 막대 말풍선에 있는 ETF '그 외'·안내 문구는 뺀다
  for (const h of view.querySelectorAll('.is-fit-hidden')) {
    if (h.matches('.etf-other,.cb-tax-quiet-hint')) continue
    const t = (h.textContent || '').replace(/\s+/g, ' ').trim()
    if (![...h.parentElement.querySelectorAll('[data-tip]')].some(x => x.getAttribute('data-tip').includes(t))) out.push({ kind: '숨긴 보조 글 말풍선 없음', el: label(h) })
  }
  // 글자 겹침(2026-12-14 Eddie '신규 종목 추가하면서 텍스트간 중첩') — 서로 다른 글자 덩어리의 실제 글자 상자가 겹치는가.
  // 글자 상자는 Range 로 잰다(잘라 숨긴 부분은 넘침 숨김 칸으로 잘라 낸다). 기울인 글자는 글자마다 재서 비스듬한 이름끼리의 빈틈을 겹침으로 보지 않는다.
  // SVG 글자(그래프 눈금·이름표)도 센다. 겹친 넓이가 작은 쪽 글자 높이의 40% 이상·가로 3px 이상일 때만.
  for (const f of textOverlaps(view)) out.push(f)
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) out.push({ kind: '문서 가로 스크롤', sw: document.documentElement.scrollWidth })
  const txt = view.innerText || ''
  for (const bad of ['NaN', 'undefined', 'Infinity', '[object', 'null원']) if (txt.includes(bad)) out.push({ kind: '이상한 글자', el: txt.slice(Math.max(0, txt.indexOf(bad) - 30), txt.indexOf(bad) + 20).replace(/\s+/g, ' ') })
  return out
}
async function scan(o) {
  const { chromium } = require('playwright')
  const repo = path.resolve(o.repo || REPO_DEFAULT)
  const browser = await chromium.launch()
  let total = 0
  for (const width of list(o.widths, '1440,1280,1024,390').map(Number)) {
    const { p, errors } = await openApp(browser, repo, width)
    for (const theme of list(o.themes, 'light')) for (const view of list(o.views, ALL_VIEWS)) {
      errors.length = 0
      await p.evaluate(([t, v]) => { setTheme(t); switchView(v) }, [THEME_KEY[theme] || theme, view])
      await p.waitForTimeout(1000)
      // 화면 상태(예: 차트 공부 '간단히 보기'·미국 종목 고르기)는 --inject 로 연 뒤 검사한다
      for (const f of list(o.inject, '')) { await p.addScriptTag({ path: path.resolve(f) }); await p.waitForTimeout(800) }
      const found = (await p.evaluate(`(() => { ${textOverlaps.toString()}; return (${scanPage.toString()})() })()`)).concat(errors.map(e => ({ kind: '스크립트 오류', el: e })))
      const seen = new Set(), uniq = found.filter(f => { const k = f.kind + f.el; if (seen.has(k)) return false; seen.add(k); return true })
      total += uniq.length
      if (o.crops) for (const [i, f] of uniq.filter(f => f.box).entries()) { fs.mkdirSync(o.crops, { recursive: true }); const [x, y, w, h] = f.box; await p.screenshot({ path: path.join(o.crops, `${view}-${theme}-${width}-${i}.png`), fullPage: true, clip: { x: Math.max(0, x - 8), y: Math.max(0, y - 8), width: Math.min(w + 16, width), height: Math.min(h + 16, 700) } }).catch(() => {}) }
      if (uniq.length) { console.log(`${view} ${theme} ${width}px — ${uniq.length}건`); uniq.slice(0, 40).forEach(f => console.log('   ', f.kind, f.el || '', f.over ? `(${f.over}px)` : '')) }
    }
    await p.close()
  }
  await browser.close()
  console.log(total ? `결함 후보 ${total}건 (--fixture ${FIX_ARG})` : `결함 없음 (--fixture ${FIX_ARG})`)
  if (total) process.exitCode = 1
}
// 한 부분만 잘라 찍는다 — 화면 전체가 아니라 카드·머리 줄 전후를 비교할 때(배경 여백 12px 을 남긴다).
//   crop --views tax2 --sel ".cb-tax-summary-grid" [--widths 1440] [--themes light,dark] --out <폴더>
async function crop(o) {
  const { chromium } = require('playwright')
  const repo = path.resolve(o.repo || REPO_DEFAULT), out = path.resolve(o.out || 'crops')
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch()
  for (const width of list(o.widths, '1440').map(Number)) {
    const { p } = await openApp(browser, repo, width)
    for (const theme of list(o.themes, 'light,dark')) for (const view of list(o.views, 'cdash')) {
      await p.evaluate(([t, v]) => { setTheme(t); switchView(v) }, [THEME_KEY[theme] || theme, view])
      await p.waitForTimeout(1200)
      if (o.click) await p.evaluate(sel => document.querySelector('.view-section.active ' + sel)?.click(), o.click), await p.waitForTimeout(800)
      const els = await p.$$(`.view-section.active ${o.sel}`)
      for (const [i, el] of els.slice(0, Number(o.max || 1)).entries()) {
        await el.scrollIntoViewIfNeeded()
        // 마우스 올림 같은 상태(말풍선)는 스크롤한 뒤에 연다 — 스크롤하면 말풍선이 닫힌다
        for (const f of list(o.inject, '')) await p.waitForTimeout(300), await p.addScriptTag({ path: path.resolve(f) }), await p.waitForTimeout(500)
        const b = await el.boundingBox(); if (!b) continue
        await p.screenshot({ path: path.join(out, `${view}-${theme}-${width}${i ? '-' + i : ''}.png`), clip: { x: Math.max(0, b.x - 12), y: Math.max(0, b.y - 12), width: Math.min(b.width + 24, width), height: Math.min(b.height + 24, 1000) } })
      }
    }
    await p.close()
  }
  await browser.close()
}
// 소유주 넷(본인·아내·자녀1·아버지)의 숫자 칸을 더하면 '전체'와 같은가 — 같은 이름의 칸만, 금액(₩)만 비교한다.
async function numbers(o) {
  const { chromium } = require('playwright')
  const repo = path.resolve(o.repo || REPO_DEFAULT)
  const browser = await chromium.launch()
  const { p, errors } = await openApp(browser, repo, 1440)
  const OWNERS = ['전체', '본인', '아내', '자녀1', '아버지']
  let bad = 0, checked = 0
  for (const view of list(o.views, 'cdash,holdings,acct2,divm,dca2')) {
    const by = {}
    for (const ow of OWNERS) {
      by[ow] = await p.evaluate(([v, ow]) => {
        switchView(v)
        const btn = [...document.querySelectorAll('#cb-head-widgets [data-owner], #page-head .owner-tabs button')].find(b => (b.dataset.owner || b.textContent.trim()) === ow && b.offsetParent !== null)
        if (btn) btn.click()
        const m = {}
        document.querySelectorAll('.view-section.active .pro-kpi').forEach(k => {
          const name = (k.querySelector('small')?.textContent || '').trim(), v = (k.querySelector('.pro-kpi-v b')?.textContent || '').trim()
          const n = v.match(/^([+\-−]?)₩([\d,]+)$/)
          if (name && n) m[name] = (n[1] && n[1] !== '+' ? -1 : 1) * Number(n[2].replace(/,/g, ''))
        })
        return m
      }, [view, ow])
      await p.waitForTimeout(300)
    }
    for (const [name, tot] of Object.entries(by['전체'])) {
      const parts = OWNERS.slice(1).map(ow => by[ow][name])
      if (parts.some(v => v == null)) continue
      const sum = parts.reduce((a, b) => a + b, 0); checked++
      if (Math.abs(sum - tot) > 1) { bad++; console.log(`${view} '${name}' 전체 ${tot.toLocaleString()} ≠ 소유주 합 ${sum.toLocaleString()}`) }
    }
  }
  await browser.close()
  if (errors.length) console.log('스크립트 오류:\n  ' + [...new Set(errors)].join('\n  '))
  console.log(`소유주 합 대조 ${checked}칸 중 어긋남 ${bad}칸 (--fixture ${FIX_ARG})`)
  if (bad || errors.length) process.exitCode = 1
}

const o = args(process.argv.slice(2))
const cmd = o._[0]
if (cmd === 'shot') await shot(o)
else if (cmd === 'compare') await compare(o)
else if (cmd === 'contrast') await contrast(o)
else if (cmd === 'scan') await scan(o)
else if (cmd === 'numbers') await numbers(o)
else if (cmd === 'crop') await crop(o)
else { console.log('쓰는 법: review.mjs shot --out <폴더> ... | review.mjs compare --before <폴더> --after <폴더> --out <그림.png> | review.mjs contrast --views cdash'); process.exitCode = 1 }
