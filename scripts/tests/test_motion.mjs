// 움직임(2026-11-02)·로그인 화면: 들어갈 때만 움직이고, 토큰 곡선만 쓰며, 움직임 줄이기에서는 끈다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { readSource } from './_source.mjs'

const root = new URL('../../', import.meta.url);
const read = f => readSource(f);
const style = read('style.css'), ws = read('workspace-ui.css'), cobalt = read('cobalt.js'), script = read('script.js'), html = read('index.html');

// 토큰: 이즈 아웃/이즈 인·시간·간격
assert.match(style, /--ease-out:cubic-bezier\(\.22,1,\.36,1\);--ease-in:cubic-bezier\(\.4,0,1,1\);--dur-fast:150ms;--dur:240ms;--stagger:30ms;/);
// 메뉴로 화면을 옮길 때 '살짝 떠오르기'(사용자 결정 2026-12-04 B안) — 화면 전체 페이드 대신 카드가 한 장씩
assert.match(style, /--ease-page:cubic-bezier\(\.33,1,\.68,1\);--dur-page:600ms;--stagger-page:70ms;--rise-page:22px;/);
assert.match(style, /\.view-section\{display:none;gap:10px;/, '화면 전체 페이드(fadeIn)는 쓰지 않는다 — 급한 곡선이라 툭 바뀌어 보였다');
// 스프링·바운스(곡선 값이 1 을 넘거나 0 미만)는 쓰지 않는다
for (const [file, src] of [['style.css', style], ['workspace-ui.css', ws]]) {
  for (const m of src.matchAll(/cubic-bezier\(([^)]*)\)/g)) {
    const ys = m[1].split(',').map(Number).filter((_, i) => i % 2 === 1);
    assert.ok(ys.every(y => y >= 0 && y <= 1), `${file} 에 튀는 곡선 ${m[0]} — 스프링·바운스는 쓰지 않는다`);
  }
}

// 순차 등장·막대 채움은 .is-entering 아래에서만 — 시세 갱신 재렌더 때는 다시 돌지 않는다
const block = ws.slice(ws.indexOf('/* ===== 움직임 (2026-11-02)'), ws.indexOf('/* ===== 공통 디자인 규칙 (2026-10-30)'));
assert.ok(block.length > 0, '움직임 블록은 공통 블록 앞');
for (const m of block.matchAll(/([^{}]+)\{[^}]*animation:cb(Rise|Grow|PageRise)/g)) {
  const sels = m[1].trim();
  assert.ok(sels.split(/,(?![^(]*\))/).every(x => x.includes('.is-entering')), `들어갈 때만 움직여야 한다: ${sels}`);
}
assert.match(block, /\.is-entering \.cb-scroll>\*,\.is-entering #portfolio-tables>\*,\.view-section\.is-entering>:not\(\.cb-scroll\):not\(:has\(#portfolio-tables\)\)\{animation:cbPageRise var\(--dur-page\) var\(--ease-page\) both\}/, '카드가 한 장씩 떠오른다');
assert.match(block, /\.cb-page-entering #main-title,\.cb-page-entering #main-title-sub\{animation:cbFade /, '제목 줄도 함께');
assert.match(block, /@media\(max-width:768px\)\{:root\{--rise-page:14px\}\}/, '휴대폰은 덜 움직인다');
assert.match(block, /@media\(min-width:1101px\)\{#add-modal\.active \.modal-content\{animation:cbSlideIn/, '넓은 화면 수정 패널은 오른쪽에서 슬라이드');
assert.match(block, /@media\(prefers-reduced-motion:reduce\)\{\.is-entering \*,\.view-section\.is-entering>\*,\.cb-page-entering #main-title,\.cb-page-entering #main-title-sub,#add-modal\.active \.modal-content,\.login-card,\.login-card \*,\.login-error\{animation:none!important\}/, '움직임 줄이기에서는 지연까지 끈다');
assert.match(style, /@media \(prefers-reduced-motion:reduce\)\{[\s\S]*?animation-duration:\.01ms!important/, '전역 줄이기 규칙 유지');

// switchView 래퍼가 is-entering 을 붙이고 1000ms 뒤 뗀다 — 코발트·레거시 두 경로 모두
const mark = cobalt.match(/const CB_ENTER_MS=1000;\nlet _cbEnterTimer=null;\nfunction cbMarkEntering\(id\)\{[\s\S]*?\n\}/)[0];
const cls = new Set(), timers = [];
const view = { classList: { add: c => cls.add(c), remove: c => cls.delete(c), contains: c => cls.has(c) }, offsetWidth: 1 };
const bodyCls = new Set();
const ctx = vm.createContext({ document: { body: { classList: { add: c => bodyCls.add(c), remove: c => bodyCls.delete(c) } }, querySelectorAll: () => [], getElementById: () => view }, setTimeout: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, clearTimeout: () => {} });
vm.runInContext(mark.replace('const ', 'var ').replace('let ', 'var '), ctx);
ctx.cbMarkEntering('cdash');
assert.ok(cls.has('is-entering'));
assert.ok(bodyCls.has('cb-page-entering'), '제목 줄 표시');
assert.equal(timers.at(-1)[1], 1000);
timers.at(-1)[0]();
assert.ok(!cls.has('is-entering') && !bodyCls.has('cb-page-entering'), '시간이 지나면 떼어 재렌더가 움직이지 않게');
assert.equal((cobalt.match(/cbMarkEntering\(id\);/g) || []).length, 3, '코발트·레거시 화면 + 소유주 탭(2026-12-14 B안) 모두 표시');

// 로그인: 인증 경로는 그대로, 버튼 색은 토큰, 보기 버튼·Caps Lock 안내
assert.match(script, /loginToggleReveal\(false\);\n\s*await _loginFadeOut\(\);\n\s*_startDashboardAfterAuth\(\);/, '성공 시 숨김 → 페이드 → 대시보드');
const loginCss = style.slice(style.indexOf('/* 로그인 오버레이'), style.indexOf('=== 반응형 위생'));
assert.doesNotMatch(loginCss, /#1f5fbf/, '버튼 색 하드코딩 제거');
assert.match(loginCss, /\.login-btn \{[\s\S]*?background: var\(--kpi-hi-bg\);\s*color: var\(--kpi-hi-tx\);/, '확인 버튼은 표식과 같은 색(C1)');
assert.match(html, /<button class=\"login-btn\" type=\"submit\" aria-label=\"확인\">/, '아이콘 버튼이라 이름은 aria-label');
assert.doesNotMatch(script, /btn\.textContent = '확인/, '버튼 글자를 덮어쓰면 아이콘이 사라진다');
assert.match(html, /<button type="button" class="login-reveal" id="login-reveal" aria-label="비밀번호 보기" aria-pressed="false" onclick="loginToggleReveal\(\)">/);
assert.match(html, /<p id="login-caps" class="login-caps" aria-live="polite" hidden>/);
assert.match(html, /<span class="login-mark" aria-hidden="true">/, '표식은 장식이라 읽지 않는다');
const fns = script.match(/function loginToggleReveal\(force\)\{[\s\S]*?\n\}\n[\s\S]*?function loginCapsCheck\(ev\)\{[\s\S]*?\n\}/)[0];
const pw = { type: 'password' }, attrs = {}, caps = { hidden: true };
const btn = { setAttribute: (k, v) => { attrs[k] = v; } };
const lctx = vm.createContext({ document: { getElementById: id => ({ 'login-pw': pw, 'login-reveal': btn, 'login-caps': caps })[id] } });
vm.runInContext(fns, lctx);
lctx.loginToggleReveal(); assert.equal(pw.type, 'text'); assert.equal(attrs['aria-pressed'], 'true'); assert.equal(attrs['aria-label'], '비밀번호 숨기기');
lctx.loginToggleReveal(false); assert.equal(pw.type, 'password'); assert.equal(attrs['aria-pressed'], 'false');
lctx.loginCapsCheck({ getModifierState: k => k === 'CapsLock' }); assert.equal(caps.hidden, false);
lctx.loginCapsCheck({ getModifierState: () => false }); assert.equal(caps.hidden, true);

// 로그인 화면 등장(2026-11-20, 시안 1 마크 그리기): 막대 셋이 차례로 자라고 글자·입력칸·버튼이 순서대로 — 자식은 backwards 로(버튼 눌림 보존)
assert.match(style, /\.login-mark rect \{ transform-box: fill-box; transform-origin: 50% 100%; animation: cbLoginGrow 460ms var\(--ease-out\) backwards; \}/);
const dl = ['rect:nth-child\\(1\\) \\{ animation-delay: (\\d+)ms', 'rect:nth-child\\(2\\) \\{ animation-delay: (\\d+)ms', 'rect:nth-child\\(3\\) \\{ animation-delay: (\\d+)ms', 'login-greet \\{ animation-delay: (\\d+)ms', 'login-title \\{ animation-delay: (\\d+)ms', 'login-input-wrap \\{ animation-delay: (\\d+)ms'].map(r => Number(style.match(new RegExp(r))[1]));
assert.ok(dl.every((v, i) => i === 0 || v > dl[i - 1]), '막대 → 글자 순서');
assert.doesNotMatch(style, /\.login-btn[^{]*\{[^}]*animation:[^}]*\bboth\b/, '버튼 등장은 끝난 뒤 transform 을 쥐지 않는다');
const greetFn = script.match(/function loginGreeting\(hour\)\{[\s\S]*?\n\}/)[0];
const gctx = vm.createContext({}); vm.runInContext(greetFn, gctx);
assert.deepEqual([4, 5, 10, 11, 16, 17, 21, 22, 0].map(h => gctx.loginGreeting(h)), ['편안한 밤이에요', '좋은 아침이에요', '좋은 아침이에요', '좋은 오후예요', '좋은 오후예요', '좋은 저녁이에요', '좋은 저녁이에요', '편안한 밤이에요', '편안한 밤이에요']);
console.log('ok - motion');

// 숫자 카운트업(2026-11-10): 기호·부호·단위는 그대로 두고 숫자만 0 → 최종값. 들어갈 때만, 금액 가리기·움직임 줄이기에서는 돌지 않는다.
const cu = cobalt.match(/function cbCountUpParts\(text\)\{[\s\S]*?\n\}\nfunction cbCountUpText\(parts,p\)\{[\s\S]*?\n\}/)[0];
const cctx = vm.createContext({});
vm.runInContext(cu, cctx);
const p1 = cctx.cbCountUpParts('+₩1,284,500');
assert.deepEqual({ ...p1 }, { pre: '+₩', num: 1284500, dec: 0, post: '' });
assert.equal(cctx.cbCountUpText(p1, 1), '+₩1,284,500', '끝 값은 원래 글자와 같다');
assert.equal(cctx.cbCountUpText(p1, 0), '+₩0');
assert.equal(cctx.cbCountUpText(cctx.cbCountUpParts('62점'), 1), '62점');
assert.equal(cctx.cbCountUpText(cctx.cbCountUpParts('-$1,234.50'), 1), '-$1,234.50', '소수 자릿수 유지');
assert.equal(cctx.cbCountUpParts('—'), null, '숫자가 없으면 건드리지 않는다');
assert.equal(cctx.cbCountUpParts('₩••••'), null, '가려진 금액은 건드리지 않는다');
const cuFn = cobalt.match(/function cbCountUp\(id\)\{[\s\S]*?\n\}/)[0];
assert.match(cuFn, /_amountPrivacyEnabled\) return;/, '금액 가리기 중에는 숫자를 움직이지 않는다');
assert.match(cuFn, /prefers-reduced-motion: reduce\)'\)\.matches\) return;/);
assert.match(cuFn, /isConnected/, '재렌더로 사라진 요소는 건드리지 않는다');
assert.match(cuFn, /^function cbCountUp\(id\)\{\n(?:\s*\/\/[^\n]*\n)*\s*if\(typeof cbRollNote==='function'\) cbRollNote\(/, '들어갈 때 끝 값을 먼저 적어 둔다(머무는 화면의 첫 저장도 굴러가게) — 가리기·움직임 줄이기 검사보다 앞');
assert.equal((cobalt.match(/\n\s*cbCountUp\(id\);/g) || []).length, 2, '코발트·레거시 두 경로');

// 박자(2026-12-14 '움직임 PR'): 0.3초 기다렸다(카드가 드러나 숫자 줄이 보일 때) 0.9초 동안 올린다.
// 들어간 직후 그 칸이 다시 그려지면(배당) 같은 자리의 새 칸을 이어서 올린다 — 예전엔 끊겨 배당 합계는 올라가지 않았다.
// 숫자 바뀜(같은 날, 시안 2): 새로고침·저장으로 '팔린' 다시 그리기에서만 바뀐 큰 숫자가 이전 값 → 새 값으로 0.7초 굴러간다.
{
  const block = cobalt.slice(cobalt.indexOf('function cbCountUpParts(text){'), cobalt.indexOf('// 화면을 옮길 때만 지우는 화면 안 상태'));
  assert.match(block, /const CB_COUNT_UP_DELAY=300, CB_COUNT_UP_MS=900;/);
  assert.match(block, /const CB_ROLL_MS=700, CB_ROLL_DELTA_MS=2800;/);
  let now = 0, queue = [];
  const chips = [], labRight = { v: 80 };
  const lab = { offsetTop: 0, offsetHeight: 16, getBoundingClientRect: () => ({ left: 18 }) };
  const host = { querySelectorAll: () => chips.filter(c => !c.gone), querySelector: sel => (sel === ':scope>small' ? lab : null), classList: { add() {} }, appendChild: c => chips.push(c) };
  const el = (text, cls) => { const e = { textContent: text, isConnected: true, dataset: {}, parentElement: host, closest: () => host, offsetLeft: 10, offsetWidth: 180, offsetTop: 4, offsetHeight: 28, classList: new Set(cls || []) };
    Object.defineProperty(e, 'childNodes', { get: () => [{ nodeType: 3 }] }); Object.defineProperty(e, 'firstChild', { get: () => ({ nodeType: 3 }) }); return e; };
  const view = { id: 'view-cdash', els: [], classList: new Set(['active']), querySelectorAll: () => view.els };
  view.classList.contains = view.classList.has;
  const ctx = vm.createContext({ performance: { now: () => now }, requestAnimationFrame: f => { queue.push(f); return queue.length; }, matchMedia: () => ({ matches: false }),
    setTimeout: () => 0, _amountPrivacyEnabled: false, currentOwner: '전체', getComputedStyle: () => ({ paddingRight: '18px' }),
    document: { getElementById: id => id === view.id ? view : null, querySelector: sel => sel === '.view-section.active' ? view : null,
      createRange: () => ({ selectNodeContents() {}, getBoundingClientRect: () => ({ right: labRight.v }) }),
      createElement: () => ({ style: {}, setAttribute() {}, remove() { this.gone = true }, getBoundingClientRect() { return { left: 212 - this.textContent.length * 7 } } }) } });
  vm.runInContext(block, ctx);
  const run = ms => { const end = now + ms; while (now < end) { now += 16; const q = queue; queue = []; q.forEach(f => f(now)); } };
  // ① 들어갈 때 올리기 — 기다리는 동안은 0, 끝은 원래 글자
  view.els = [el('₩1,000,000'), el('62점')];
  ctx.cbCountUp('cdash');
  assert.equal(view.els[0].textContent, '₩0', '기다리는 동안 끝 값이 비치지 않게 0');
  run(250); assert.equal(view.els[0].textContent, '₩0', '0.3초까지는 기다린다');
  run(400); const mid = Number(view.els[0].textContent.replace(/\D/g, '')); assert.ok(mid > 0 && mid < 1000000, `0.3초 뒤부터 올라간다(${mid})`);
  // 다시 그려 칸이 바뀌어도(같은 값) 새 칸을 이어서 올린다
  const old0 = view.els[0]; old0.isConnected = false; view.els = [el('₩1,000,000'), el('63점')];
  run(16); const cont = Number(view.els[0].textContent.replace(/\D/g, '')); assert.ok(cont > mid && cont < 1000000, '다시 그린 칸을 이어서 올린다');
  assert.equal(view.els[1].textContent, '63점', '다시 그린 칸 값이 바뀌었으면(새 자료) 건드리지 않는다');
  run(1200); assert.equal(view.els[0].textContent, '₩1,000,000');
  // ② 숫자 바뀜 — 부호가 바뀌어도 기호·자릿수는 끝 값 모양
  const a = ctx.cbRollValue('+₩1,000'), b = ctx.cbRollValue('−₩500');
  assert.equal(a.v, 1000); assert.equal(b.v, -500); assert.equal(ctx.cbRollText(a, b, -250), '−₩250'); assert.equal(ctx.cbRollText(a, b, 400), '+₩400');
  assert.equal(ctx.cbRollValue('62점').post, '점');
  // ③ 팔리지 않은 다시 그리기(기간 버튼·필터)는 적어 두기만
  queue = []; view.els = [el('₩2,000,000')]; ctx.cbRollAfter();
  view.els = [el('₩2,100,000')]; ctx.cbRollAfter();
  assert.equal(view.els[0].textContent, '₩2,100,000', '팔리지 않으면 굴리지 않는다'); assert.equal(queue.length, 0);
  // 새로고침으로 팔리면 이전 값에서 굴러간다
  ctx.cbRollArm('refresh'); view.els = [el('₩2,200,000')]; ctx.cbRollAfter();
  assert.equal(view.els[0].textContent, '₩2,100,000', '이전 값에서 시작');
  const chip = chips.at(-1); assert.ok(chip && !chip.gone, '첫 큰 금액 옆에 바뀐 만큼'); assert.equal(chip.textContent, '▲ ₩100,000'); assert.equal(chip.className, 'cb-roll-delta is-up');
  assert.equal(chip.style.right, '18px', '칸 제목 줄 오른쪽 끝(자리를 밀지 않게 겹쳐 띄움)'); assert.equal(chip.style.top, '8px', '제목 줄 가운데');
  run(350); const r1 = Number(view.els[0].textContent.replace(/\D/g, '')); assert.ok(r1 > 2100000 && r1 < 2200000);
  // 새로고침 중 연달아 다시 그려도(같은 값) 같은 자리의 새 칸에 이어서 굴린다
  view.els[0].isConnected = false; view.els = [el('₩2,200,000')]; ctx.cbRollAfter(); run(16);
  const r2 = Number(view.els[0].textContent.replace(/\D/g, '')); assert.ok(r2 >= r1 && r2 < 2200000, '다시 그린 칸에서 이어서');
  const chip2 = chips.at(-1); assert.ok(chip.gone && chip2 !== chip && !chip2.gone && /^-\d+ms$/.test(chip2.style.animationDelay), '표시도 옮겨 붙이고 지난 시간만큼 이어서');
  run(800); assert.equal(view.els[0].textContent, '₩2,200,000', '0.7초 뒤 끝 값');
  // 사람이 바뀐 다시 그리기·들어가기 중에는 굴리지 않는다
  ctx.currentOwner = '본인'; view.els = [el('₩900,000')]; ctx.cbRollAfter(); assert.equal(view.els[0].textContent, '₩900,000', '소유주가 바뀌면 견주지 않는다');
  view.classList.add('is-entering'); view.els = [el('₩950,000')]; ctx.cbRollAfter(); assert.equal(view.els[0].textContent, '₩950,000', '들어가기 중엔 올리기만');
  view.classList.delete('is-entering'); ctx.cbRollArm('');
  // 저장은 바로 다음 그리기 한 번만
  labRight.v = 160; ctx.cbRollArm('save'); view.els = [el('₩1,000,000')]; ctx.cbRollAfter(); assert.equal(view.els[0].textContent, '₩950,000', '저장 직후 굴러간다');
  assert.ok(chips.at(-1).gone, '제목 글자와 겹치면 바뀐 만큼은 띄우지 않는다'); labRight.v = 80;
  assert.equal(vm.runInContext('_cbRoll.armed', ctx), '', '한 번 뒤 거둔다'); run(800);
  // 들어간 뒤 다시 그리기 없이 머문 화면(보유 목록)도 첫 저장에서 굴러간다 — 들어갈 때 적어 둔 값과 견준다
  view.id = 'view-holdings'; view.els = [el('₩500,000')]; ctx.cbCountUp('holdings'); run(1300);
  ctx.cbRollArm('save'); view.els = [el('₩520,000')]; ctx.cbRollAfter(); assert.equal(view.els[0].textContent, '₩500,000', '들어갈 때 적어 둔 값에서 굴러간다'); run(800);
  view.id = 'view-cdash';
  // 움직임 줄이기·금액 가리기면 굴리지 않는다
  ctx.matchMedia = () => ({ matches: true }); ctx.cbRollArm('refresh'); view.els = [el('₩1,100,000')]; ctx.cbRollAfter();
  assert.equal(view.els[0].textContent, '₩1,100,000', '움직임 줄이기');
  ctx.cbRollArm('');
}
assert.match(cobalt, /cbSyncFeedStatus\(\);\n[^\n]*\n\s*cbRollAfter\(\);/, 'cbRerender 끝에서 견준다');
assert.match(cobalt, /manualRefresh = async function\(\.\.\.args\)\{[\s\S]*?cbRollArm\('refresh'\);[\s\S]*?finally\{ if\(_cbRoll\.armed==='refresh'\) cbRollArm\(''\); \}/, '새로고침(버튼·10분 자동) 동안만 팔고 끝나면 거둔다');
assert.equal((read('core/holdings.js').match(/if\(typeof liveArmSave==='function'\)liveArmSave\([^)]*\)\)?;changeOwner\(currentOwner, ?null\)/g) || []).length, 5, '수정·삭제·되돌리기·추가/수정 창·매수/매도 — 다시 그리기 전에 판다');
console.log('ok - count-up timing · number roll');

// 움직임 시간·가속은 토큰만(2026-12-14 움직임 PR — 옛 CSS 약 30곳의 .15s/.2s/.3s·기본 ease 를 토큰으로 바꿨다).
// 남겨 둔 예외: 움직임 줄이기 규칙(.01ms), 로그인 화면 순서(결정된 ms 값, 위에서 따로 시험), 로딩 화면 고리(무한 반복).
{
  const bad = []
  for (const f of ['style.css', 'workspace-ui.css', 'etf-explorer.css']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '')
    for (const m of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      const sel = m[1].trim()
      if (/login|^\*,\*::before|boot-dots/.test(sel)) continue
      for (const d of m[2].split(';')) {
        const dm = d.match(/^\s*(transition|animation)(-duration|-delay)?\s*:(.*)$/s); if (!dm) continue
        const v = dm[3].replace(/var\([^()]*(\([^()]*\))?[^()]*\)/g, '').replace(/calc\([^()]*\)/g, '')
        if (/(^|[\s,(])\d*\.?\d+m?s\b/.test(v) || /(^|[\s,])(ease|ease-in|ease-out|ease-in-out|cubic-bezier\()/.test(v)) bad.push(`${f} ${sel.slice(-50)} → ${d.trim().slice(0, 70)}`)
      }
    }
  }
  assert.deepEqual(bad, [], '움직임 시간·가속을 숫자로 직접 쓰지 않는다(:root 토큰)')
}
// 선 그리기는 들어갈 때만
assert.match(block, /\.is-entering \.fin-nw-line\{stroke-dasharray:1;animation:cbDraw /);
assert.match(read('finance.js'), /<path class="fin-nw-line" pathLength="1"/);
