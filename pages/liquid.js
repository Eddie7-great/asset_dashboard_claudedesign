// ── 물 움직임(사용자 결정 2026-12-13 '꾸물꾸물' 시안 — C 빼고 A·B·D·E·F·G, 같은 모양 그림이 있는 다른 화면도 같은 규칙) ──
// 화면에 들어올 때(.is-entering) 한 번만, 이미 있는 그림이 물처럼 차오르고 물 끝이 잠깐 출렁이다 멈춘다.
//   채움 막대(목표·한도 대비 얼마나 찼나) = 유리관 속 물이 왼쪽부터 차오르고 끝 면이 안쪽으로만 출렁인다(B).
//     목표 '모은 비율'·목표 달성 확률·세금 카드 공제 막대·연금 납입 한도·증여 공제 한도. 줄에 마우스를 올리면 끝 면만 살짝 다시.
//   세로 막대(배당 12달·현금 흐름 6개월) = 물기둥이 아래부터 차례로 차오르고 윗면이 출렁이다 평평해진다(E).
//   그래프 아래 면(홈 추이·성과 낙폭·투자자산 추이·은퇴 추정) = 바닥부터 물이 차올라 선까지 채운다(D).
//   현금 흐름 생키 = 돈의 흐름이 왼쪽에서 오른쪽으로 물처럼 흘러 들어간다(F).
//   기간·소유주 선택 표시 = 누를 때만 물방울처럼 앞쪽 끝이 먼저 늘어나고 뒤쪽이 따라붙는다(G, cobalt.js cbSegPlace 가 부른다).
//   로그인 뒤 로딩 화면 막대 셋 = 단계마다 관에 물이 차오르고 기포가 오른다(A, core/auth-boot.js bootStart 가 부른다).
// 지킬 것: 물 끝은 실제 값을 넘지 않는다(출렁임은 안쪽으로만·그림 밖은 비어 있다), 멈춘 모양은 원래 그림 그대로(잘라 낸 것을 걷는다),
// 시세 갱신·필터 재렌더에는 돌지 않는다(.is-entering 동안 그려진 것만), 움직임 줄이기면 아무것도 하지 않는다(처음부터 끝 모양),
// 할 일이 없으면 시계를 멈춘다(유리판 위에서 계속 움직이면 화면 전체를 다시 그려 비싸다 — 로딩 화면만 걷힐 때까지).
const LIQ_TUBE_SEL = '.fin-goal-row-pct>.fin-meter,.fin-mc-track,.cb-tax-deduction-track,.cb-tax-ts-bar,.cb-gift-sum-bar';
const LIQ_TUBE_ROW_SEL = '.fin-goal-row,.fin-mc-row,.cb-tax-summary-card,.cb-tax-ts-row,.cb-gift-sum-row';
const LIQ_COL_SEL = '.cb-divm-bar>i,.cf-stack-bar';
const LIQ_AREA_SEL = '.pro-chart[data-chart="home"] .pro-area,.pro-chart[data-chart="perf"] .pro-area,.fin-nw-area,.sim-ret-area';
const LIQ_FLOW_SEL = 'svg.cf-sankey-svg';
const LIQ_WATCH_MS = 1000;   // cobalt.js CB_ENTER_MS 와 같다 — 그동안 새로 그려진 그림도 차오른다(CSS 등장 움직임과 같은 규칙)
// 시간(초). 유리관: 차오르기 1.1초 + 출렁임이 사라지기까지 약 2.6초. 기둥: 1.2초에 차고 0.6초 더 출렁. 면 1.6초, 생키 1.8초, 선택 표시 0.42초.
const LIQ_T = { tubeDelay: .12, tubeStagger: .07, tubeFill: 1.1, tubeSettle: 2.6, colDur: 1.2, colStagger: .06, areaDelay: .25, areaDur: 1.6, flowDelay: .2, flowDur: 1.8, seg: .42 };
const _liqJobs = new Set();
const _liqElJobs = new WeakMap();   // 그림 하나 → 도는 일 하나(다시 들어오면 앞 일을 끝내고 새로)
let _liqRaf = 0, _liqLast = 0, _liqMo = null, _liqWatchT = 0, _liqUid = 0, _liqSession = 0;

function liqReduced(){ return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; }
function liqCan(){ return typeof requestAnimationFrame === 'function' && typeof document !== 'undefined' && !liqReduced(); }
function liqEase(u){ u = Math.min(1, Math.max(0, u)); return 1 - Math.pow(1 - u, 3); }
function liqEaseIO(u){ u = Math.min(1, Math.max(0, u)); return u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }

// ── 시계 하나: 할 일(job.step(t) 가 false 를 돌려주면 끝, end() 로 원래 모양)이 있을 때만 돈다 ──
function liqAdd(job){
  job.t = 0; _liqJobs.add(job);
  if (job.step(0) === false) { liqStop(job); return job; }   // 첫 장은 바로 — 그려지기 전에 빈 관·빈 기둥으로
  if (!_liqRaf) { _liqLast = 0; _liqRaf = requestAnimationFrame(liqTick); }
  return job;
}
function liqRun(el, job){
  liqStop(_liqElJobs.get(el));
  _liqElJobs.set(el, job);
  return liqAdd(job);
}
function liqStop(job){
  if (!job || !_liqJobs.delete(job)) return;
  try { if (job.end) job.end(); } catch (e) {}
}
function liqTick(now){
  const dt = _liqLast ? Math.min(.05, Math.max(0, (now - _liqLast) / 1000)) : 1 / 60;
  _liqLast = now;
  _liqJobs.forEach(j => {
    j.t += dt;
    let go = false;
    try { go = j.step(j.t) !== false; } catch (e) { go = false; }
    if (!go) liqStop(j);
  });
  _liqRaf = _liqJobs.size ? requestAnimationFrame(liqTick) : 0;
}

// ── 화면에 들어올 때: cbMarkEntering 이 부른다. 지금 그려진 것 + 1초 안에 새로 그려지는 것을 한 번씩 ──
function liqEnter(view){
  liqWatchStop();
  if (!view || !liqCan()) return;
  _liqSession++;   // 로딩 화면이 걷힐 때처럼 같은 화면에 다시 들어오면 다시 차오른다(CSS 등장 움직임도 다시 돈다)
  const scan = () => { if (view.classList.contains('is-entering')) liqScan(view); };
  if (typeof MutationObserver !== 'undefined') {
    _liqMo = new MutationObserver(recs => { if (recs.some(r => [...r.addedNodes].some(n => n.nodeType === 1))) scan(); });
    _liqMo.observe(view, { childList: true, subtree: true });
  }
  requestAnimationFrame(scan);
  _liqWatchT = setTimeout(liqWatchStop, LIQ_WATCH_MS);
}
function liqWatchStop(){
  if (_liqMo) { _liqMo.disconnect(); _liqMo = null; }
  clearTimeout(_liqWatchT); _liqWatchT = 0;
}
// 한 번 들어올 때 한 요소는 한 번만, 보이지 않는 것(접힌 칸·휴대폰에서 숨긴 칸)은 건너뛴다
function liqOnce(el){
  if (el._lqSession === _liqSession) return false;
  el._lqSession = _liqSession;
  return el.getClientRects().length > 0;
}
function liqScan(view){
  let k = 0;
  view.querySelectorAll(LIQ_TUBE_SEL).forEach(t => { if (liqOnce(t)) liqTube(t, k++, false); });
  const order = new Map();   // 그림마다 왼쪽(1월)부터 차례로
  view.querySelectorAll(LIQ_COL_SEL).forEach(el => {
    if (!liqOnce(el)) return;
    const box = el.closest('.cb-divm-cal,.cf-stack-chart') || el.parentElement, n = order.get(box) || 0;
    order.set(box, n + 1); liqColumn(el, n);
  });
  view.querySelectorAll(LIQ_AREA_SEL).forEach(a => { if (liqOnce(a)) liqArea(a); });
  view.querySelectorAll(LIQ_FLOW_SEL).forEach(s => { if (liqOnce(s)) liqFlow(s); });
}

// ── B 유리관: 관 안의 채움 조각(증여는 이미 한 몫 + 계획 몫 + 넘는 몫)을 물 앞면 하나가 왼쪽부터 지나가며 드러낸다 ──
// 물 앞면 x = 앞면 − 출렁임(0 ~ 1.8×진폭) — 늘 앞면 '안쪽'이라 실제 비율보다 길게 보이지 않는다. 지나간 조각은 잘라 내지 않는다.
function liqTubeClip(h, front, x0, w, A, t, seed){
  if (front - A * 1.8 >= x0 + w - .01) return '';
  if (front <= x0 + .3) return 'inset(0 100% 0 0)';
  const pts = [];
  for (let k = 0; k <= 8; k++) {
    const y = -1 + (h + 2) * k / 8, wv = Math.sin(y * .42 + t * 4.4 + seed) * .6 + Math.sin(y * .9 - t * 6.2 + seed) * .4;
    pts.push(`${Math.min(w + 1, front - x0 - A * (1 + wv) * .9).toFixed(2)}px ${y.toFixed(2)}px`);
  }
  return `polygon(-1px -1px,${pts.join(',')},-1px ${h + 1}px)`;
}
function liqTube(tube, k, hover){
  const segs = [...tube.children]
    .filter(f => (f.tagName === 'I' || (f.tagName === 'SPAN' && !f.classList.contains('is-limit'))) && f.offsetWidth > 0)
    .map(f => ({ f, x0: f.offsetLeft, w: f.offsetWidth, h: f.offsetHeight }));
  if (!segs.length) return;
  const end = Math.max(...segs.map(s => s.x0 + s.w)), start = Math.min(...segs.map(s => s.x0));
  const A0 = Math.min(6.5, tube.clientHeight * .36), seed = k * 1.7;
  const prev = _liqElJobs.get(tube);
  if (hover && prev && _liqJobs.has(prev)) { prev.kick = Math.max(prev.kick || 0, prev.t); return; }   // 출렁이는 중이면 진폭만 다시
  const delay = hover ? 0 : LIQ_T.tubeDelay + LIQ_T.tubeStagger * Math.min(k, 8);
  const job = {
    kick: hover ? 0 : null,
    step(t){
      if (!tube.isConnected) return false;
      const u = (t - delay) / LIQ_T.tubeFill;
      const front = hover ? end : start + (end - start) * liqEase(u);
      const since = this.kick != null ? t - this.kick : t - delay;
      const A = u < 0 && !hover ? 0 : (this.kick != null ? .7 : 1) * A0 * Math.exp(-1.1 * Math.max(0, since));
      if (since > LIQ_T.tubeSettle && u >= 1) return false;
      segs.forEach(s => { s.f.style.clipPath = liqTubeClip(s.h, front, s.x0, s.w, A, t, seed); });
    },
    end(){ segs.forEach(s => { s.f.style.clipPath = ''; }); },
  };
  liqRun(tube, job);
}
// 줄에 마우스를 올리면 그 줄 유리관의 끝 면만 살짝 다시 출렁인다(채우기는 다시 하지 않는다)
function liqTubeHover(e){
  if (e.pointerType && e.pointerType !== 'mouse') return;
  const row = e.target && e.target.closest ? e.target.closest(LIQ_TUBE_ROW_SEL) : null;
  if (!row || (e.relatedTarget && row.contains(e.relatedTarget)) || !liqCan()) return;
  row.querySelectorAll(LIQ_TUBE_SEL).forEach(t => liqTube(t, 0, true));
}
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('pointerover', liqTubeHover, { passive: true });

// ── E 물기둥: 기둥(배당 달 막대 하나, 현금 흐름 한 달의 쌓인 조각들)을 아래부터 물 높이로 드러낸다 ──
function liqColumn(el, k){
  const fills = (el.matches('.cf-stack-bar') ? [...el.children] : [el]).filter(f => f.offsetHeight > 0);
  if (!fills.length) return;
  fills.forEach(f => f.classList.add('lq-on'));   // 원래 솟는 움직임(cbGrowUp)은 끈다 — 다시 붙이지 않는다(떼면 .is-entering 동안 또 돈다)
  const box = fills.map(f => ({ f, top: f.offsetTop, h: f.offsetHeight }));
  const top = Math.min(...box.map(b => b.top)), bot = Math.max(...box.map(b => b.top + b.h)), H = bot - top;
  if (H < 2) return;
  const A0 = Math.min(7, H * .12), delay = LIQ_T.colStagger * k;
  liqRun(el, {
    step(t){
      if (!el.isConnected) return false;
      const u = (t - delay) / LIQ_T.colDur;
      if (u >= 1.5) return false;
      const fill = liqEase(u), lev = bot - H * fill, A = u < 0 ? 0 : A0 * Math.max(0, 1.5 - u) / 1.5 * Math.min(1, fill * 4);   // 처음엔 잔잔하게
      box.forEach(b => {
        const pts = [];
        for (let s = 0; s <= 10; s++) pts.push(`${s * 10}% ${Math.max(-1, lev + A * Math.sin(s * .9 + t * 7 + k) - b.top).toFixed(1)}px`);
        b.f.style.clipPath = `polygon(${pts.join(',')},100% ${b.h + 1}px,0 ${b.h + 1}px)`;
      });
    },
    end(){ box.forEach(b => { b.f.style.clipPath = ''; }); },
  });
}

// ── D 면: 그래프 아래 면을 바닥부터 물결진 수면으로 드러낸다(물결은 차오르는 동안만, 다 차면 잘라 낸 것을 걷는다) ──
function liqSvgClip(svg){
  const NS = 'http://www.w3.org/2000/svg', id = 'lq-clip-' + (++_liqUid);
  const cp = document.createElementNS(NS, 'clipPath'), p = document.createElementNS(NS, 'path');
  cp.id = id; cp.setAttribute('clipPathUnits', 'userSpaceOnUse'); cp.appendChild(p); svg.appendChild(cp);
  return { id, cp, p };
}
function liqArea(area){
  const svg = area.ownerSVGElement;
  let bb = null; try { bb = area.getBBox(); } catch (e) {}
  if (!svg || !bb || !(bb.width > 0 && bb.height > 0)) return;
  area.classList.add('lq-on');   // 원래 나타남(cbFade) 대신
  const c = liqSvgClip(svg), x0 = bb.x - 2, x1 = bb.x + bb.width + 2, bot = bb.y + bb.height + 1, top = bb.y - 1;
  const A0 = Math.min(9, bb.height * .12);
  liqStop(_liqElJobs.get(area));
  area.setAttribute('clip-path', `url(#${c.id})`);
  liqRun(area, {
    step(t){
      if (!area.isConnected) return false;
      const u = (t - LIQ_T.areaDelay) / LIQ_T.areaDur;
      if (u >= 1) return false;
      const fill = liqEase(u), lev = bot - (bot - top) * fill, A = u < 0 ? 0 : A0 * Math.pow(1 - u, 1.2) * Math.min(1, fill * 4);
      let d = `M${x0.toFixed(1)},${(bot + 2).toFixed(1)}`;
      for (let k = 0; k <= 40; k++) {
        const x = x0 + (x1 - x0) * k / 40, r = k / 40;
        d += `L${x.toFixed(1)},${(lev + A * (Math.sin(r * 18 + t * 4.2) * .65 + Math.sin(r * 41 - t * 5.7) * .35)).toFixed(1)}`;
      }
      c.p.setAttribute('d', d + `L${x1.toFixed(1)},${(bot + 2).toFixed(1)}Z`);
    },
    end(){ area.removeAttribute('clip-path'); c.cp.remove(); },
  });
}

// ── F 생키: 돈의 띠들이 왼쪽에서 오른쪽으로 물처럼 흘러 들어간다(앞면이 출렁이며 나아가고, 다 흐르면 걷는다) ──
function liqFlow(svg){
  const links = svg.querySelectorAll('.cf-sk-link'), vb = svg.viewBox && svg.viewBox.baseVal;
  if (!links.length || !vb || !(vb.width > 0)) return;
  liqStop(_liqElJobs.get(svg));
  const W = vb.width, H = vb.height, c = liqSvgClip(svg), A0 = W * .022;
  links.forEach(l => l.setAttribute('clip-path', `url(#${c.id})`));
  liqRun(svg, {
    step(t){
      if (!svg.isConnected) return false;
      const u = (t - LIQ_T.flowDelay) / LIQ_T.flowDur;
      if (u >= 1) return false;
      const front = -A0 * 1.4 + (W + A0 * 2.8) * liqEase(u), A = A0 * (1 - Math.max(0, u));
      let d = `M-10,-10L${front.toFixed(1)},-10`;
      for (let k = 0; k <= 30; k++) {
        const y = H * k / 30, r = k / 30;
        d += `L${(front + A * (Math.sin(r * 9 + t * 5) * .6 + Math.sin(r * 21 - t * 7) * .4)).toFixed(1)},${y.toFixed(1)}`;
      }
      c.p.setAttribute('d', d + `L${front.toFixed(1)},${H + 10}L-10,${H + 10}Z`);
    },
    end(){ links.forEach(l => l.removeAttribute('clip-path')); c.cp.remove(); },
  });
}

// ── G 선택 표시: 누른 묶음(.is-moving)에서만 부른다. 앞쪽 끝이 먼저(0~62%) 늘어나고 뒤쪽 끝이 따라붙는다(22~100%),
// 늘어난 만큼 가운데가 살짝 얇아진다(최대 20%). 튕김·넘침 없음. 못 하면 false(움직임 줄이기 등) — 부른 쪽이 바로 놓는다.
function liqSegMove(ind, from, to){
  if (!from || !to || !liqCan()) return false;
  const now = ind._lqNow || from;   // 움직이는 중에 또 누르면 지금 보이는 자리에서
  liqStop(ind._lqJob);
  if (Math.abs(now.x - to.x) < .5 && Math.abs(now.w - to.w) < .5 && Math.abs(now.y - to.y) < .5 && Math.abs(now.h - to.h) < .5) return false;
  const right = to.x >= now.x, a0 = now.x, a1 = now.x + now.w, b0 = to.x, b1 = to.x + to.w;
  ind._p = to; ind.style.transition = 'none';
  const job = {
    step(t){
      if (!ind.isConnected) return false;
      const u = Math.min(1, t / LIQ_T.seg), lead = liqEaseIO(Math.min(1, u / .62)), trail = liqEaseIO(Math.max(0, (u - .22) / .78));
      const L = right ? a0 + (b0 - a0) * trail : a0 + (b0 - a0) * lead, R = right ? a1 + (b1 - a1) * lead : a1 + (b1 - a1) * trail;
      const stretch = Math.max(0, (R - L) - Math.max(now.w, to.w)) / Math.max(1, Math.abs(b0 - a0));
      const sy = 1 - .2 * Math.min(1, stretch * 1.6), e = liqEaseIO(u), y = now.y + (to.y - now.y) * e, h = now.h + (to.h - now.h) * e;
      ind.style.transform = `translate(${L.toFixed(2)}px,${y.toFixed(2)}px) scaleY(${sy.toFixed(3)})`;
      ind.style.width = (R - L).toFixed(2) + 'px'; ind.style.height = h.toFixed(2) + 'px';
      ind._lqNow = { x: L, y, w: R - L, h };
      return u < 1;
    },
    end(){
      ind._lqJob = null; ind._lqNow = null;
      ind.style.transform = `translate(${to.x}px,${to.y}px)`; ind.style.width = to.w + 'px'; ind.style.height = to.h + 'px';
      ind.style.transition = '';
    },
  };
  ind._lqJob = job;
  liqAdd(job);
  return true;
}

// ── A 로딩 화면: 막대 셋을 유리관으로 두고 물 높이가 단계(bootGrowth → --g1~3)를 따라 차오른다.
// 물 표면이 기울었다 출렁이고 작은 기포가 오른다 — 로딩 화면이 걷히면(hidden) 멈춘다. 움직임 줄이기면 원래 막대(scaleY) 그대로.
const LIQ_BOOT_BARS = [{ x: 4, top: 13 }, { x: 10, top: 9 }, { x: 16, top: 4 }];
function liqBootStart(){
  const sp = document.getElementById('boot-splash'), mark = sp && sp.querySelector('.boot-mark'), svg = mark && mark.querySelector('svg');
  if (!svg || !liqCan() || mark.classList.contains('is-liquid')) return;
  const NS = 'http://www.w3.org/2000/svg', W = 4, BOT = 20, RX = 1.2, mk = (tag, attrs) => {
    const e = document.createElementNS(NS, tag); Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v)); return e;
  };
  const g = mk('g', { class: 'boot-liq' }), defs = mk('defs', {}), parts = [];
  LIQ_BOOT_BARS.forEach((b, i) => {
    const id = 'boot-lq-' + i, box = { x: b.x, y: b.top, width: W, height: BOT - b.top, rx: RX };
    const cp = mk('clipPath', { id }); cp.appendChild(mk('rect', box)); defs.appendChild(cp);
    g.appendChild(mk('rect', Object.assign({ class: 'boot-tube' }, box)));
    const inner = mk('g', { 'clip-path': `url(#${id})` });
    const water = mk('path', { class: 'boot-water' + (i === 2 ? ' is-last' : '') }), sheen = mk('path', { class: 'boot-sheen' });
    const bubs = [mk('circle', { class: 'boot-bub', r: '.32' }), mk('circle', { class: 'boot-bub', r: '.24' })];
    inner.append(water, sheen, ...bubs); g.appendChild(inner);
    parts.push({ b, h: BOT - b.top, water, sheen, bubs, L: 0, amp: 0 });
  });
  svg.insertBefore(defs, svg.firstChild);
  svg.insertBefore(g, svg.querySelector('.boot-base'));
  mark.classList.add('is-liquid');
  let last = 0;
  liqAdd({
    step(t){
      if (sp.hidden || !svg.isConnected) return false;
      const dt = Math.max(0, t - last); last = t;
      parts.forEach((s, i) => {
        const T = parseFloat(sp.style.getPropertyValue('--g' + (i + 1))) || 0, b = s.b;
        const dL = (T - s.L) * Math.min(1, dt * 3.2); s.L += dL;
        s.amp = Math.min(1.4, Math.max(s.amp * Math.exp(-dt * 1.4), .38) + Math.abs(dL) * 9);
        if (s.L < .002) { s.water.setAttribute('d', ''); s.sheen.setAttribute('d', ''); s.bubs.forEach(c => c.setAttribute('opacity', 0)); return; }
        const yL = BOT - s.L * s.h, cx = b.x + W / 2, tilt = s.amp * .32 * Math.sin(t * 3.1 + i * 1.7), pts = [];
        for (let k = 0; k <= 8; k++) {
          const x = b.x - .2 + (W + .4) * k / 8;
          pts.push([x, yL + tilt * (x - cx) + s.amp * .28 * Math.sin(t * 5.2 + x * 1.9 + i * 1.3)]);
        }
        s.water.setAttribute('d', 'M' + pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join('L') + `L${b.x + W + .2},${BOT + 1}L${b.x - .2},${BOT + 1}Z`);
        s.sheen.setAttribute('d', 'M' + pts.slice(1, 5).map(p => p[0].toFixed(3) + ',' + (p[1] + .7).toFixed(3)).join('L'));
        [[1.5, .9], [2.1, 2.6]].forEach(([per, off], j) => {
          const c = s.bubs[j], ph = ((t + off + i * .37) % per) / per;
          c.setAttribute('cx', (cx + Math.sin(t * 4 + off * 3 + i) * .7).toFixed(3));
          c.setAttribute('cy', (BOT - .4 - ph * (BOT - .4 - yL)).toFixed(3));
          c.setAttribute('opacity', s.L > .12 ? ((1 - ph) * .9).toFixed(2) : 0);
        });
      });
    },
  });
}
