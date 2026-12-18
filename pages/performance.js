// 성과 비교 화면(perf2) — cobalt.js 에서 옮겨 온 화면 렌더러(2026-11-23, 동작 변경 없음).
// cobalt.js 보다 먼저 로드한다(CB_VIEWS 가 이 파일의 렌더 함수를 참조한다). 맨 위에서는 함수·상태 선언만 하고,
// cobalt.js 의 상수·상태는 함수 안에서만 쓴다 — 로드 때 쓰면 아직 없는 이름이라 오류가 난다(test_source_split.mjs).

// ───────────────────────── 페이지: 성과 비교 ─────────────────────────
function cbLastVal(arr){ if(!Array.isArray(arr)) return null; for(let k=arr.length-1;k>=0;k--){ if(arr[k]!=null) return arr[k]; } return null; }
let _cbPerfVerifyPromise = null;
function cbVerifyPerfOwnersOnOpen(){
  if (_cbPerfVerifyPromise || typeof fetchBenchmarkData !== 'function') return;
  const investedOwners = new Set((pfolioData||[])
    .filter(i=>i && i.qty>0 && (i.grp==='주식' || i.grp==='가상화폐' || i.grp==='금'))
    .map(i=>i.owner));
  const missing = OWNERS.filter(owner=>
    investedOwners.has(owner) &&
    !CB_PERF_TFS.some(tf=>cbLastVal(((benchData[tf]||{}).data||{})[owner])!=null)
  );
  if (!missing.length) return;
  _cbPerfVerifyPromise = Promise.allSettled(missing.map(owner=>fetchBenchmarkData(owner)))
    .finally(()=>{
      _cbPerfVerifyPromise = null;
      if (_cobaltActive==='perf2') cbRenderPerf();
    });
}
// 비교 지수 색 — 테마와 상관없이 읽히는 회색 두 단계.
// 소유주 선도 회색 단계(ownerColors, 2026-12-09 사용자 결정 A안)라 지수는 선 모양으로 가른다:
// 사람 = 실선, S&P 500 = 점선(dash:'dot'), KOSPI = 파선(dash:true). 색만으로 가르지 않는다.
const CB_PERF_BENCH_COLOR = { 'S&P 500':'#9aa3b5', 'KOSPI':'#7d8799' };
// 그래프 선의 점선·파선 무늬 — 범례 견본(cbPerfSwatch)과 같은 모양
const CB_PERF_DOT = 'stroke-dasharray="0.1 4.2" stroke-linecap="round"';
// 범례·카드·설명 상자의 선 모양 견본(그래프의 선 종류와 같다)
function cbPerfSwatch(e, w){
  return e.dash
    ? `<span style="width:${w}px;height:0;border-top:2px ${e.dash==='dot'?'dotted':'dashed'} ${e.color};flex-shrink:0"></span>`
    : `<span style="width:${w}px;height:${e.isBench?2:3}px;border-radius:2px;background:${e.color};flex-shrink:0"></span>`;
}
let _cbPerfMoreOpen=false;   // 기간별 표 펼침 — 다른 화면에 갔다 오면 접힌다(cbResetViewState)
function cbPerfMoreToggle(d){ _cbPerfMoreOpen=!!d.open; const s=d.querySelector('summary'); if(s) s.textContent=`기간별 수익률·최대 낙폭 표 ${d.open?'접기':'펼치기'}`; }
// ── 성과(2026-12-06 사용자 결정 — 프로 대시보드 시안. 예전 '한 줄 결승선'·진짜 내 수익률 카드·잔디를 대신한다) ──
// 머리줄 소유주 → 지표 7칸(수익률·S&P·KOSPI·변동성·샤프·최대 낙폭·순입금) → 누적 수익률(실제 기록 | 지금 보유 가정) + 아래 낙폭
// → 월별 수익률 표 | 손익 기여 → 넣은 돈과 값 변동 | 이번 달 계단 → 환율 효과.
// '실제 기록' 수익률은 넣은 돈을 뺀 시간가중이다. 넣은 돈(flow, 그 전 기록은 매입원가 차이)을 아는 날이 CB_PERF_DAILY_MIN 일을 넘으면 일별로,
// 그 전에는 월말 기록(reportTwrSeries, 수정 디츠)으로 잰다. 변동성·샤프는 일별 기록이 CB_PERF_VOL_MIN 일 쌓여야 낸다(그 전엔 회색 '—').
const CB_PERF_DAILY_MIN=20, CB_PERF_VOL_MIN=60, CB_PERF_RF=0.03;
let _cbPerfMode=null;   // 'real' | 'money'(같은 돈 비교, 2026-12-14) | 'hold' | null(자동 — 실제 기록 선을 그릴 수 있으면 실제 기록, 2026-12-11)
// 일별 넣은 돈 뺀 수익률 — 그날 넣거나 뺀 돈은 기록의 flow(앞 기록과 종목 수량을 견준 값, holdingsFlowKRW, 2026-12-10 부터)를 쓴다.
// flow 가 없거나 바로 앞 기록과 견준 값이 아니면(flowFrom 이 다르면) 이틀의 매입원가 차이로 대신한다(2026-12-06~09 기록) — 그것도 없으면 그 날은 건너뛴다.
// 그날 수익률 = (오늘 − 어제 − 넣은 돈) ÷ (어제 + 넣은 돈의 절반) — 월말 수익률(reportTwrSeries)과 같은 수정 디츠 식이다.
function cbDailyTwr(history, ownerF){
  const val=e=>ownerF?finSnapshotOwnerInvestment(e,ownerF):finSnapshotInvestment(e);
  const num=v=>{ const n=Number(v); return v==null||v===''||!Number.isFinite(n)?null:n; };
  const cost=e=>num(ownerF?(e.costByOwner&&e.costByOwner[ownerF]):e.cost);
  const flowOf=e=>num(ownerF?(e.flowByOwner&&e.flowByOwner[ownerF]):e.flow);
  const rows=(Array.isArray(history)?history:[]).filter(e=>e&&typeof e.date==='string')
    .map(e=>({date:e.date,v:val(e),c:cost(e),f:flowOf(e),from:e.flowFrom})).filter(p=>Number.isFinite(p.v)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  const days=[];
  for(let k=1;k<rows.length;k++){
    const a=rows[k-1], b=rows[k];
    const flow=b.f!=null&&b.from===a.date?b.f:a.c!=null&&b.c!=null?b.c-a.c:null;
    if(flow==null||!(a.v>0)) continue;
    const base=a.v+flow/2;
    if(!(base>0)) continue;
    days.push({date:b.date,prev:a.date,r:(b.v-a.v-flow)/base,flow,v:b.v,pv:a.v});
  }
  return days;
}
// 수익률 사슬 → 누적·낙폭·변동성·샤프. 연 환산은 달력 날짜로 한다(주말 기록도 하루로 남기 때문에 252 를 쓰면 줄어든다).
function cbPerfChainStats(rs, spanDays){
  const n=rs.length; if(!n) return null;
  let c=1, pk=1, mdd=0; const cum=[], dd=[];
  rs.forEach(r=>{ c*=1+r; pk=Math.max(pk,c); const d=c/pk-1; if(d<mdd) mdd=d; cum.push(c-1); dd.push(d); });
  let vol=null, sharpe=null, annRet=null;
  if(n>=CB_PERF_VOL_MIN&&spanDays>0){
    const mean=rs.reduce((s,r)=>s+r,0)/n, sd=Math.sqrt(rs.reduce((s,r)=>s+(r-mean)**2,0)/(n-1));
    const perYear=n/(spanDays/365);
    vol=sd*Math.sqrt(perYear); annRet=Math.pow(c,365/spanDays)-1;
    sharpe=vol>0?(annRet-CB_PERF_RF)/vol:null;
  }
  return {cum:c-1, mdd, now:dd[dd.length-1], cumArr:cum, ddArr:dd, vol, sharpe, annRet, n};
}
function cbDaySpan(a,b){ return Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/86400000); }
// 비교 지수 일별 — benchData['1Y'] 의 'MM/DD' 를 끝에서 거꾸로 읽어 날짜를 붙인다(cbBenchMonthEnds 와 같은 방식).
// 'USD/KRW'(원/달러, 같은 구간 첫날 대비 %)는 '같은 돈 비교'의 S&P 500 원화 환산에만 쓴다(못 받았으면 빈 칸).
function cbBenchByDate(sel, todayKey){
  const labels=(sel&&sel.labels)||[], out={'S&P 500':{},'KOSPI':{},'USD/KRW':{}};
  if(!labels.length) return out;
  const today=String(todayKey);
  let y=Number(today.slice(0,4)), m0=Number(String(labels[labels.length-1]).slice(0,2));
  if(m0>Number(today.slice(5,7))) y--;
  const keys=Array(labels.length);
  for(let i=labels.length-1;i>=0;i--){ const [mm,dd]=String(labels[i]).split('/').map(Number); if(mm>m0) y--; m0=mm; keys[i]=`${y}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`; }
  Object.keys(out).forEach(k=>{ const arr=((sel.data||{})[k])||[]; keys.forEach((d,i)=>{ if(Number.isFinite(arr[i])) out[k][d]=arr[i]; }); });
  return out;
}
// 실제 기록 한 줄 — 일별(원가 기록이 충분할 때) 또는 월말. 점: {key,label,c(누적),b:{S&P,KOSPI}(같은 기간 누적)}, flows = 그동안 넣은 돈.
function cbPerfReal(ownerF, todayKey){
  const days=cbDailyTwr(window._netWorthHistory, ownerF);
  const sel=typeof benchData!=='undefined'?benchData['1Y']:null;
  if(days.length>=CB_PERF_DAILY_MIN){
    const bd=cbBenchByDate(sel,todayKey), keys=['S&P 500','KOSPI'];
    const at=(k,date)=>{ const m=bd[k]; if(m[date]!=null) return m[date]; let best=null; Object.keys(m).forEach(d=>{ if(d<=date&&(best==null||d>best)) best=d; }); return best==null?null:m[best]; };
    const b0={}; keys.forEach(k=>{ b0[k]=at(k,days[0].prev); });
    const st=cbPerfChainStats(days.map(d=>d.r), cbDaySpan(days[0].prev,days[days.length-1].date));
    const pts=[{key:days[0].prev,c:0,b:{'S&P 500':b0['S&P 500']!=null?0:null,KOSPI:b0.KOSPI!=null?0:null},dd:0}]
      .concat(days.map((d,i)=>{ const b={}; keys.forEach(k=>{ const v=at(k,d.date); b[k]=v!=null&&b0[k]!=null?(1+v/100)/(1+b0[k]/100)-1:null; }); return {key:d.date,c:st.cumArr[i],b,dd:st.ddArr[i]}; }));
    return {mode:'daily', pts, st, days, flows:days.reduce((s,d)=>s+d.flow,0), n:days.length, from:days[0].prev, costDays:days.length};
  }
  if(typeof reportTwrSeries!=='function') return {mode:'none', costDays:days.length};
  const ok=reportTwrSeries(reportTimeline(ownerF,todayKey),ownerF,reportLastYms(todayKey,12)).filter(m=>!m.none);
  if(!ok.length) return {mode:'none', costDays:days.length};
  const ends=cbBenchMonthEnds(sel,todayKey), bc={'S&P 500':1,KOSPI:1}, ba={'S&P 500':true,KOSPI:true};
  const st=cbPerfChainStats(ok.map(m=>m.r), 0);
  const pts=[{key:reportPrevYm(ok[0].ym),c:0,b:{'S&P 500':0,KOSPI:0},dd:0}].concat(ok.map((m,i)=>{
    const b={}; ['S&P 500','KOSPI'].forEach(k=>{ const r=cbBenchMonthReturn(ends[k],m.ym); if(r==null) ba[k]=false; else bc[k]*=1+r; b[k]=ba[k]?bc[k]-1:null; });
    return {key:m.ym,c:m.cum,b,dd:st.ddArr[i],live:m.live}; }));
  return {mode:'monthly', pts, st, months:ok, flows:ok.reduce((s,m)=>s+m.flow,0), n:ok.length, from:reportPrevYm(ok[0].ym), costDays:days.length};
}
// 지표 칸 작은 그림(2026-12-10 소연 '성과만 넣기' — 시안 그대로). 값은 cbPerfReal 이 이미 구한 것만 쓴다.
// 수익률·S&P 500·KOSPI = 한 눈금(0 세로선) 막대, 지수 칸의 강조색 눈금 = 내 수익률. 변동성 = 최근 거래일 30일 하루 등락(±1.5% 고정),
// 샤프 = 0~3 막대(눈금 1 = 좋은 편), 최대 낙폭 = 깊이 막대(0~20%, 더 깊으면 그만큼 · 눈금 = 지금 깊이).
// 날짜별 낙폭은 실제 기록 그래프 아랫단이, 달마다 넣은 돈은 '넣은 돈과 값 변동'이 그리므로 같은 그림을 칸에 두지 않는다(순입금 그림 없음).
const CB_PERF_VIZ_DAYS=30, CB_PERF_VIZ_DAY_MAX=0.015, CB_PERF_VIZ_DD_FLOOR=0.2;
function cbPerfWeekday(key){ const w=new Date(String(key)+'T12:00:00').getDay(); return w!==0&&w!==6; }
function cbPerfKpiViz(real, mwr){
  const st=real&&real.st, last=real&&real.pts?real.pts[real.pts.length-1]:null, out={};
  if(!st||!last) return out;
  const sp=last.b['S&P 500'], ks=last.b.KOSPI;
  // 내 돈 수익률(mwr, 2026-12-14)도 같은 눈금 — 막대 = 내 돈 수익률, 회색 눈금 = 왼쪽 수익률(시간가중)
  const all=[st.cum,sp,ks,mwr].filter(Number.isFinite), lo=Math.min(0,...all), hi=Math.max(0,...all);
  const bar=(v,o)=>Number.isFinite(v)?cbVizMeter(v,hi,Object.assign({lo},o)):'';
  out.twr=bar(st.cum,{color:'var(--acc)'});
  out.mwr=bar(mwr,{color:'var(--acc)',tick:st.cum,tickColor:'var(--t3)'});
  out.sp=bar(sp,{color:'var(--t3)',tick:st.cum,tickColor:'var(--acc)'});
  out.ks=bar(ks,{color:'var(--t3)',tick:st.cum,tickColor:'var(--acc)'});
  if(real.mode==='daily'&&st.vol!=null){
    out.vol=cbVizDiv((real.days||[]).filter(d=>cbPerfWeekday(d.date)).slice(-CB_PERF_VIZ_DAYS).map(d=>d.r),{max:CB_PERF_VIZ_DAY_MAX});
    if(st.sharpe!=null) out.sharpe=cbVizMeter(Math.max(0,st.sharpe),3,{tick:1,color:'var(--acc)'});
  }
  if(st.mdd<0) out.mdd=cbVizMeter(-st.mdd,Math.max(CB_PERF_VIZ_DD_FLOOR,-st.mdd),{tick:Math.max(0,-(st.now||0)),color:'var(--dn)'});
  return out;
}
function cbPerfPct(v){ return v==null||!Number.isFinite(v)?'—':(v>0?'+':v<0?'−':'')+Math.abs(v*100).toFixed(1)+'%'; }
function cbPerfPp(v){ return v==null||!Number.isFinite(v)?'—':(v>0?'+':v<0?'−':'')+Math.abs(v*100).toFixed(1)+'%p'; }
function cbPerfKeyLab(key){ return key.length===7?`${Number(key.slice(5))}월`:cbProMd(key); }
function cbPerfKeyLong(key){ return key.length===7?`${key.slice(0,4)}년 ${Number(key.slice(5))}월 말`:cbProWhen(key); }
// 누적 수익률 그래프(실제 기록) — 위: 가구(또는 고른 사람) 굵은 강조색 선 + S&P 점선 + KOSPI 파선, 끝 이름표. 아래: 고점 대비 낙폭(물에 잠긴 깊이).
// 그림 폭은 칸의 실제 폭(2026-12-18 휴대폰 점검) — 1160 좌표를 휴대폰 334px 칸에 줄이면 눈금 글자가 3.5px, 1024px 창에서도 7.8px 였다.
// 처음엔 휴대폰 = 창 폭 − 40, PC = 1160 으로 그리고, 넣은 뒤 cbChartFit 이 칸 폭을 재서 다르면 그 폭으로 다시 그린다(redraw).
// PC 높이는 예전 비율(× 폭/1160)이라 카드 높이가 그대로고, 휴대폰은 높이를 정해 둔다(홈 추이 cbDashTrendSvg 와 같은 방식).
function cbPerfChartBox(fitW){
  const narrow=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(max-width:768px)').matches;
  const W=fitW>0?Math.round(fitW):narrow?Math.max(300,Math.min(728,(Number(window.innerWidth)||390)-40)):1160;
  return {W, narrow, k:narrow?1:W/1160};
}
function cbPerfRealSvg(real, color, who, fitW){
  const bx=cbPerfChartBox(fitW), W=bx.W, k=bx.k;
  const pts=real.pts, n=pts.length, H1=bx.narrow?170:Math.round(226*k), H2=bx.narrow?56:Math.round(78*k), pt=12, pl=54, pr=bx.narrow?96:104, gapY=bx.narrow?24:Math.round(30*k), H=H1+H2+gapY;
  const X=i=>pl+(n>1?i/(n-1):0)*(W-pl-pr);
  const vals=pts.flatMap(p=>[p.c,p.b['S&P 500'],p.b.KOSPI]).filter(v=>v!=null&&Number.isFinite(v));
  const hi=Math.max(0.02,...vals), lo=Math.min(-0.02,...vals), stepRaw=(hi-lo)/4;
  const step=[0.01,0.02,0.05,0.1,0.2,0.5,1].find(s=>s>=stepRaw)||1;
  const top=Math.ceil(hi/step)*step, bot=Math.floor(lo/step)*step;
  const Y=v=>pt+(top-v)/((top-bot)||1)*(H1-pt-6);
  const ticks=[]; for(let v=bot;v<=top+1e-9;v+=step) ticks.push(Math.round(v*1e6)/1e6);
  const line=(get,attrs,cls)=>{ let d=''; pts.forEach((p,i)=>{ const v=get(p); if(v==null) return; d+=(d?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1); }); return d?`<path${cls?` class="${cls}" pathLength="1"`:''} d="${d}" fill="none" ${attrs}/>`:''; };
  const last=pts[n-1], ends=[last.c,last.b['S&P 500'],last.b.KOSPI], idx=ends.map((v,k)=>v==null?-1:k).filter(k=>k>=0), ys=[];
  cbSpreadLabels(idx.map(k=>Y(ends[k])+4),15,pt+8,H1-4).forEach((y,j)=>{ ys[idx[j]]=y; });
  const endLab=(k,txt,st)=>ends[k]==null?'':`<text x="${X(n-1)+8}" y="${ys[k].toFixed(1)}" class="pro-ax"${st?` style="${st}"`:''}>${txt} ${cbPerfPct(ends[k])}</text>`;
  const ddMin=Math.min(-0.05,Math.floor(Math.min(...pts.map(p=>p.dd||0))*20)/20), y0=H1+gapY, Yd=v=>y0+(-v)/(-ddMin)*(H2-6);
  let dda=`M${X(0).toFixed(1)},${y0}`; pts.forEach((p,i)=>{ dda+=`L${X(i).toFixed(1)},${Yd(p.dd||0).toFixed(1)}`; }); dda+=`L${X(n-1).toFixed(1)},${y0}Z`;
  const xt=cbPerfTickIdx(n,bx.narrow?4:7).map(i=>`<text x="${X(i).toFixed(1)}" y="${H1+14}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}" class="pro-ax">${cbPerfKeyLab(pts[i].key)}</text>`).join('');
  window._cbProCharts.perf={W,H,x1:pl,x2:W-pr,y1:pt,y2:H,color,redraw:w=>cbPerfRealSvg(real,color,who,w),
    sig:[who,real.mode,n,pts[0].key,last.key].join('|'),
    // 구간 보기(2026-12-14 Eddie '1~5번까지 하자') — 그 구간만의 수익률, 같은 구간 S&P 500·KOSPI 와의 차이, 구간 안 가장 깊은 낙폭
    range:(a,b)=>{ const r=cbPerfRangeStats(pts,a,b), gap=(lab,v)=>`<span>${lab} 대비<b class="cb-num" style="${cbGainStyle(v,v==null)}">${cbPerfPp(v)}</b></span>`;
      return `<em>${cbRangeWhen(pts[a].key,pts[b].key,real.mode==='daily'?`${cbDaySpan(pts[a].key,pts[b].key)}일`:`${b-a}개월`)}</em>`
        +`<b class="cb-num" style="${cbGainStyle(r.ret,false)}">${cbEsc(who)} ${cbPerfPct(r.ret)}</b>`
        +gap('S&amp;P 500',r.gapSp)+gap('KOSPI',r.gapKs)
        +`<span>구간 최대 낙폭<b class="cb-num" style="${cbGainStyle(r.dd,!r.dd)}">${r.dd?cbPerfPct(r.dd):'0%'}</b></span>`; },
    pts:pts.map((p,i)=>({x:X(i),y:Y(p.c)})),
    tip:k=>{ const p=pts[k], row=(sw,lab,v)=>`<span><i><i class="pro-xh-sw" style="${sw}"></i>${lab}</i><b class="cb-num" style="${cbGainStyle(v,v==null)}">${cbPerfPct(v)}</b></span>`;
      return `<em>${cbPerfKeyLong(p.key)}${p.live?' · 진행 중':''}</em>`+row(`background:${color}`,who,p.c)
        +row(`background:${CB_PERF_BENCH_COLOR['S&P 500']}`,'S&amp;P 500',p.b['S&P 500'])+row(`background:${CB_PERF_BENCH_COLOR.KOSPI}`,'KOSPI',p.b.KOSPI)
        +`<span>고점 대비<b class="cb-num" style="${cbGainStyle(p.dd,!p.dd)}">${p.dd?cbPerfPct(p.dd):'0%'}</b></span>`; }};
  return cbRangeBtn('perf')+`<div class="pro-chart${cbRangeCls('perf')}" data-chart="perf" data-range="perf" onmousemove="cbProHover(event,'perf')" onmouseleave="cbProHover(null,'perf')">`
    +`<svg viewBox="0 0 ${W} ${H}" class="pro-svg" role="img" aria-label="${cbEsc(who)} 누적 수익률 ${cbPerfPct(last.c)}, S&amp;P 500 ${cbPerfPct(last.b['S&P 500'])}">`
    +ticks.map(v=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:var(--grid)"${Math.abs(v)<1e-9?' stroke-width="1.6"':''}/><text x="${pl-8}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end" class="pro-ax">${v>0?'+':''}${Math.round(v*100)}%</text>`).join('')
    +xt
    +line(p=>p.b.KOSPI,`stroke="${CB_PERF_BENCH_COLOR.KOSPI}" stroke-width="1.4" stroke-dasharray="5 4"`)
    +line(p=>p.b['S&P 500'],`stroke="${CB_PERF_BENCH_COLOR['S&P 500']}" stroke-width="2.2" ${CB_PERF_DOT}`)
    +line(p=>p.c,`stroke="${color}" stroke-width="2.4" stroke-linejoin="round"`,'pro-draw')
    +`<circle class="pro-end" cx="${X(n-1).toFixed(1)}" cy="${Y(last.c).toFixed(1)}" r="3.5" fill="${color}"/>`
    +endLab(0,cbEsc(who),'fill:var(--acc-tx);font-weight:800')+endLab(1,'S&amp;P')+endLab(2,'KOSPI')
    +`<line x1="${pl}" x2="${W-pr}" y1="${y0}" y2="${y0}" style="stroke:var(--bd2)"/><path class="pro-area" d="${dda}" style="fill:var(--dn);opacity:.26"/>`
    +`<text x="${pl-8}" y="${y0+4}" text-anchor="end" class="pro-ax">0%</text><text x="${pl-8}" y="${(Yd(ddMin)+4).toFixed(1)}" text-anchor="end" class="pro-ax">${Math.round(ddMin*100)}%</text>`
    +`<text x="${W-pr+8}" y="${y0+16}" class="pro-ax">고점 대비</text><text x="${W-pr+8}" y="${y0+32}" class="pro-ax">낙폭</text></svg>`
    +cbRangeHtml('perf')+cbProXhHtml('perf')+`</div>`;
}
// 누적 수익률 그래프의 두 점 사이(2026-12-14) — 누적 값 c 는 넣은 돈을 뺀 사슬이라 구간 수익률 = (1+c_b)/(1+c_a) − 1.
// 지수도 같은 식이고, 차이는 %p. 낙폭은 구간 첫날을 고점으로 다시 잡아 구간 안에서만 잰다. 한쪽 값이 없으면 null('—').
function cbPerfRangeStats(pts, a, b){
  const seg=(x,y)=>x==null||y==null||!Number.isFinite(x)||!Number.isFinite(y)||!(1+x>0)?null:(1+y)/(1+x)-1;
  const ret=seg(pts[a].c,pts[b].c), sp=seg(pts[a].b['S&P 500'],pts[b].b['S&P 500']), ks=seg(pts[a].b.KOSPI,pts[b].b.KOSPI);
  let peak=null, dd=0;
  for(let k=a;k<=b;k++){ const v=pts[k].c; if(v==null||!Number.isFinite(v)) continue; const x=1+v; peak=peak==null?x:Math.max(peak,x); if(peak>0&&x/peak-1<dd) dd=x/peak-1; }
  return {ret, sp, ks, gapSp:ret!=null&&sp!=null?ret-sp:null, gapKs:ret!=null&&ks!=null?ret-ks:null, dd};
}
// '지금 보유 가정' 그래프의 두 점 사이(2026-12-14) — 선마다 누적 %(v)가 있어 구간 등락 = (1+v_b/100)/(1+v_a/100) − 1(소수).
function cbPerfHoldRange(data, keys, a, b){
  return keys.map(k=>{ const arr=data[k]||[], x=arr[a], y=arr[b];
    return {key:k, r:x==null||y==null||!Number.isFinite(x)||!Number.isFinite(y)||!(1+x/100>0)?null:(1+y/100)/(1+x/100)-1}; });
}
// ── 같은 돈 비교 · 내 돈 수익률(2026-12-14 사용자 결정 '이대로 만들기') ──
// 실제 기록(cbPerfReal)과 같은 기간·같은 기록 단위(매일 | 월말)로, 처음 가진 돈과 그 뒤 넣은(뺀) 돈을 같은 날 S&P 500·KOSPI 에
// 넣었다면 지금 얼마인지 원화로 잰다. 넣은 돈은 수익률과 같이 두 기록 사이 중간에 넣었다고 본다(그때 지수 = 두 기록 지수의 평균).
// S&P 500 은 그날 원/달러로 바꿔 샀다고 본다(benchData 'USD/KRW') — 환율 기록이 없으면 그 선은 비운다(지어내지 않음). 지수는 가격만(배당 뺌).
// 매일 기록이 빠져 넣은 돈을 모르는 사이(cbDailyTwr 가 건너뛴 날)는 바뀐 값 전부를 넣은 돈으로 본다 — 수익률이 그날을 빼는 것과 같다.
// 내 돈 수익률 = 같은 돈 흐름의 돈가중 수익률(cbPerfIrr: 기간 이율 r 을 풀어 (1+r)^T − 1). 위 수익률(시간가중)과 같은 기간이다.
function cbPerfIrr(v0, flows, T, vEnd){
  if(!(T>0)||!Number.isFinite(v0)||!Number.isFinite(vEnd)||!(v0>0||(flows||[]).some(x=>x.f>0))) return null;   // 넣은 돈이 없으면 잴 것이 없다
  const g=r=>{ const b=1+r; let s=v0*Math.pow(b,T)-vEnd; (flows||[]).forEach(x=>{ s+=x.f*Math.pow(b,T-x.t); }); return s; };
  let lo=-0.99, hi=1, glo=g(lo); const ghi=g(hi);
  if(!Number.isFinite(glo)||!Number.isFinite(ghi)||glo*ghi>0) return null;
  for(let k=0;k<200&&hi-lo>1e-13;k++){ const m=(lo+hi)/2, gm=g(m); if((gm<0)===(glo<0)){ lo=m; glo=gm; } else hi=m; }
  return Math.pow(1+(lo+hi)/2,T)-1;
}
function cbPerfSameMoney(real, todayKey){
  if(!real||real.mode==='none'||!real.pts||real.pts.length<2) return null;
  const sel=typeof benchData!=='undefined'?benchData['1Y']:null;
  const daily=real.mode==='daily', lv=x=>x==null||!Number.isFinite(x)?null:1+x/100;
  let raw, lvAt, tOf;
  if(daily){
    const bd=cbBenchByDate(sel,todayKey);
    const at=(k,date)=>{ const m=bd[k]||{}; if(m[date]!=null) return m[date]; let best=null; Object.keys(m).forEach(d=>{ if(d<=date&&(best==null||d>best)) best=d; }); return best==null?null:m[best]; };
    lvAt=(k,key)=>lv(at(k,key));
    raw=(real.days||[]).map(d=>({key:d.date,prev:d.prev,pv:d.pv,v:d.v,flow:d.flow}));
  } else {
    const ends=cbBenchMonthEnds(sel,todayKey);
    lvAt=(k,key)=>lv(ends[k]&&ends[k][key]);
    raw=(real.months||[]).map(m=>({key:m.ym,prev:reportPrevYm(m.ym),pv:m.start,v:m.end,flow:m.flow,live:m.live}));
  }
  if(!raw.length||!Number.isFinite(raw[0].pv)) return null;
  const start=raw[0].prev, V0=raw[0].pv, steps=[];
  let lastKey=start, lastV=V0;
  raw.forEach(r=>{
    if(r.prev!==lastKey&&Number.isFinite(r.pv)) steps.push({key:r.prev,prev:lastKey,v:r.pv,flow:r.pv-lastV});
    steps.push(r); lastKey=r.key; lastV=r.v;
  });
  const ym=k=>Number(String(k).slice(0,4))*12+Number(String(k).slice(5,7));
  tOf=daily?k=>cbDaySpan(start,k):k=>ym(k)-ym(start);
  // S&P 500 원화 = 지수 × 원/달러(둘 다 같은 날 기준 %), KOSPI 는 원화 그대로
  const L=(s,key)=>{ if(s==='ks') return lvAt('KOSPI',key); const a=lvAt('S&P 500',key), f=lvAt('USD/KRW',key); return a==null||f==null?null:a*f; };
  const units={}, alive={};
  ['sp','ks'].forEach(s=>{ const l=L(s,start); alive[s]=!!l; units[s]=l?V0/l:0; });
  let inv=V0;
  const pts=[{key:start,me:V0,inv:V0,flow:0,sp:alive.sp?V0:null,ks:alive.ks?V0:null}];
  steps.forEach(st=>{
    inv+=st.flow;
    const p={key:st.key,me:st.v,inv,flow:st.flow,live:!!st.live};
    ['sp','ks'].forEach(s=>{
      const a=alive[s]?L(s,st.prev):null, b=alive[s]?L(s,st.key):null;
      if(a==null||b==null){ alive[s]=false; p[s]=null; return; }
      units[s]+=st.flow/((a+b)/2); p[s]=units[s]*b;
    });
    pts.push(p);
  });
  const last=pts[pts.length-1];
  const flows=pts.slice(1).map((p,i)=>({t:(tOf(pts[i].key)+tOf(p.key))/2,f:p.flow})).filter(x=>x.f);
  const fxDays=daily?Object.keys((cbBenchByDate(sel,todayKey)['USD/KRW'])||{}).length:Object.keys((cbBenchMonthEnds(sel,todayKey)['USD/KRW'])||{}).length;
  return {mode:real.mode, start, V0, pts, flows:inv-V0, mwr:cbPerfIrr(V0,flows,tOf(last.key),last.me), n:raw.length, noFx:!fxDays};
}
// 금액 짧게(₩8,367만 · ₩1억 2,000만) — 같은 돈 비교 칸·말풍선
function cbPerfWon(v){ return v==null||!Number.isFinite(v)?'—':(Math.round(v)<0?'−':'')+'₩'+shortWon(Math.abs(v)); }
// '가구가 · 본인이 · 자녀1이' — 이름 끝 받침으로 이/가
function cbPerfIga(w){
  const ch=String(w).slice(-1), c=ch.charCodeAt(0);
  if(/[0-9]/.test(ch)) return '013678'.includes(ch)?'이':'가';
  return c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28?'이':'가';
}
function cbPerfMoneyAx(v, step){ return Math.abs(v)>=1e8?`${(v/1e8).toFixed(step<1e7?2:1).replace(/\.?0+$/,'')}억`:`${Math.round(v/1e4).toLocaleString('ko-KR')}만`; }
function cbPerfMoneySvg(s, who, fitW){
  const bx=cbPerfChartBox(fitW), W=bx.W;
  const pts=s.pts, n=pts.length, H=bx.narrow?210:Math.round(250*bx.k), pt=12, pb=26, pl=66, pr=bx.narrow?72:92;
  const X=i=>pl+(n>1?i/(n-1):0)*(W-pl-pr);
  const vals=pts.flatMap(p=>[p.me,p.inv,p.sp,p.ks]).filter(v=>v!=null&&Number.isFinite(v));
  const hiV=Math.max(...vals), loV=Math.min(...vals), raw=(hiV-loV)/5;
  const step=[1e5,2e5,5e5,1e6,2e6,2.5e6,5e6,1e7,2e7,2.5e7,5e7,1e8,2e8,2.5e8,5e8,1e9].find(x=>x>=raw)||1e9;
  const bot=Math.floor(loV/step)*step, top=Math.max(Math.ceil(hiV/step)*step,bot+step);
  const Y=v=>pt+(top-v)/(top-bot)*(H-pt-pb);
  const ticks=[]; for(let v=bot;v<=top+step/1e3;v+=step) ticks.push(v);
  const line=get=>{ let d=''; pts.forEach((p,i)=>{ const v=get(p); if(v==null) return; d+=(d?'L':'M')+X(i).toFixed(1)+','+Y(v).toFixed(1); }); return d; };
  // 넣은 돈은 계단 — 두 기록 사이 중간에 늘어난다
  let inv=`M${X(0).toFixed(1)},${Y(pts[0].inv).toFixed(1)}`;
  for(let i=1;i<n;i++){ const xm=((X(i-1)+X(i))/2).toFixed(1); inv+=`L${xm},${Y(pts[i-1].inv).toFixed(1)}L${xm},${Y(pts[i].inv).toFixed(1)}L${X(i).toFixed(1)},${Y(pts[i].inv).toFixed(1)}`; }
  const last=pts[n-1], ends=[last.me,last.sp,last.ks,last.inv], idx=ends.map((v,k)=>v==null?-1:k).filter(k=>k>=0), ys=[];
  cbSpreadLabels(idx.map(k=>Y(ends[k])+4),15,pt+8,H-pb).forEach((y,j)=>{ ys[idx[j]]=y; });
  const lab=(k,txt,st)=>ends[k]==null?'':`<text x="${X(n-1)+8}" y="${ys[k].toFixed(1)}" class="pro-ax"${st?` style="${st}"`:''}>${txt}</text>`;
  const xt=cbPerfTickIdx(n,bx.narrow?4:7).map(i=>`<text x="${X(i).toFixed(1)}" y="${H-8}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}" class="pro-ax">${cbPerfKeyLab(pts[i].key)}</text>`).join('');
  const gainOf=(p,q,k,f)=>p[k]==null||q[k]==null?null:q[k]-p[k]-f;
  window._cbProCharts.perfmoney={W,H,x1:pl,x2:W-pr,y1:pt,y2:H-pb,color:'var(--acc)',redraw:w=>cbPerfMoneySvg(s,who,w),
    sig:[who,s.mode,n,pts[0].key,last.key,'money'].join('|'),
    // 구간 보기 — 그 구간에 번 돈(값 변화 − 넣은 돈), 같은 돈을 지수에 넣었다면 번 돈
    range:(a,b)=>{ const p=pts[a], q=pts[b], f=pts.slice(a+1,b+1).reduce((t,x)=>t+x.flow,0), me=gainOf(p,q,'me',f);
      const cell=(l,v)=>`<span>${l}<b class="cb-num" style="${cbGainStyle(v,v==null)}">${v==null?'—':(Math.round(v)>0?'+':'')+cbPerfWon(v)}</b></span>`;
      return `<em>${cbRangeWhen(p.key,q.key,s.mode==='daily'?`${cbDaySpan(p.key,q.key)}일`:`${b-a}개월`)}</em>`
        +`<b class="cb-num" style="${cbGainStyle(me,false)}">${cbEsc(who)} 번 돈 ${(Math.round(me)>0?'+':'')+cbPerfWon(me)}</b>`
        +cell('S&amp;P 500이었다면',gainOf(p,q,'sp',f))+cell('KOSPI였다면',gainOf(p,q,'ks',f))+`<span>넣은 돈<b class="cb-num">${cbPerfWon(f)}</b></span>`; },
    pts:pts.map((p,i)=>({x:X(i),y:Y(p.me)})),
    tip:k=>{ const p=pts[k], row=(sw,l,v)=>`<span><i><i class="pro-xh-sw" style="${sw}"></i>${l}</i><b class="cb-num">${cbPerfWon(v)}</b></span>`;
      return `<em>${cbPerfKeyLong(p.key)}${p.live?' · 진행 중':''}</em>`+row('background:var(--acc)',cbEsc(who),p.me)
        +row(`background:${CB_PERF_BENCH_COLOR['S&P 500']}`,'S&amp;P 500이었다면',p.sp)+row(`background:${CB_PERF_BENCH_COLOR.KOSPI}`,'KOSPI였다면',p.ks)
        +row('background:var(--flow-add)','넣은 돈',p.inv); }};
  return cbRangeBtn('perfmoney')+`<div class="pro-chart${cbRangeCls('perfmoney')}" data-chart="perfmoney" data-range="perfmoney" onmousemove="cbProHover(event,'perfmoney')" onmouseleave="cbProHover(null,'perfmoney')">`
    +`<svg viewBox="0 0 ${W} ${H}" class="pro-svg" role="img" aria-label="${cbEsc(who)} 지금 ${cbPerfWon(last.me)}, 같은 돈을 S&amp;P 500에 넣었다면 ${cbPerfWon(last.sp)}, KOSPI 였다면 ${cbPerfWon(last.ks)}">`
    +ticks.map(v=>`<line x1="${pl}" x2="${W-pr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:var(--grid)"/><text x="${pl-8}" y="${(Y(v)+4).toFixed(1)}" text-anchor="end" class="pro-ax">${cbPerfMoneyAx(v,step)}</text>`).join('')
    +xt
    +`<path d="${inv}" fill="none" style="stroke:var(--flow-add)" stroke-width="1.6" stroke-opacity=".8"/>`
    +(line(p=>p.ks)?`<path d="${line(p=>p.ks)}" fill="none" stroke="${CB_PERF_BENCH_COLOR.KOSPI}" stroke-width="1.4" stroke-dasharray="5 4"/>`:'')
    +(line(p=>p.sp)?`<path d="${line(p=>p.sp)}" fill="none" stroke="${CB_PERF_BENCH_COLOR['S&P 500']}" stroke-width="2.2" ${CB_PERF_DOT}/>`:'')
    +`<path class="pro-draw" pathLength="1" d="${line(p=>p.me)}" fill="none" stroke="var(--acc)" stroke-width="2.4" stroke-linejoin="round"/>`
    +`<circle class="pro-end" cx="${X(n-1).toFixed(1)}" cy="${Y(last.me).toFixed(1)}" r="3.5" fill="var(--acc)"/>`
    +lab(0,cbEsc(who),'fill:var(--acc-tx);font-weight:800')+lab(1,'S&amp;P 500')+lab(2,'KOSPI')+lab(3,'넣은 돈')
    +`</svg>`+cbRangeHtml('perfmoney')+cbProXhHtml('perfmoney')+`</div>`;
}
// 그래프 아래 한 줄 — 넣은 돈 · 지금 · 지수 둘. 지수 칸엔 '가구가 얼마 더 많음/적음'만 적어 같은 숫자를 두 번 쓰지 않는다.
function cbPerfMoneySumHtml(s, who){
  const last=s.pts[s.pts.length-1], start=cbPerfKeyLab(s.start), ga=`${cbEsc(who)}${cbPerfIga(who)}`;
  const vs=(v,why)=>v==null?`<em>${why}</em>`:(()=>{ const d=last.me-v; return `<em>${ga} <b class="cb-num" style="${cbGainStyle(d,false)}">${cbPerfWon(Math.abs(d))}</b> ${Math.round(d)>=0?'더 많음':'더 적음'}</em>`; })();
  const d0=last.me-last.inv;
  return `<div class="pro-money-sum">
    <div><small>넣은 돈 · ${start} 말 가진 돈 포함</small><b class="cb-num">${cbPerfWon(last.inv)}</b><em>${start} 말 ${cbPerfWon(s.V0)} ${s.flows<0?'−':'+'} 그 뒤 ${cbPerfWon(Math.abs(s.flows))}</em></div>
    <div class="is-me"><small>${cbEsc(who)} 지금</small><b class="cb-num">${cbPerfWon(last.me)}</b><em>넣은 돈보다 <b class="cb-num" style="${cbGainStyle(d0,false)}">${Math.round(d0)<0?'−':'+'}${cbPerfWon(Math.abs(d0))}</b></em></div>
    <div><small>같은 날 같은 돈을 S&amp;P 500에</small><b class="cb-num">${cbPerfWon(last.sp)}</b>${vs(last.sp,s.noFx?'환율 기록이 없어 비움':'지수 기록이 끊겨 비움')}</div>
    <div><small>같은 날 같은 돈을 KOSPI에</small><b class="cb-num">${cbPerfWon(last.ks)}</b>${vs(last.ks,'지수 기록이 끊겨 비움')}</div>
  </div>`;
}
// 월별 수익률 표 — 연도 × 12달 + 연간(이어 곱함), 연도마다 S&P 500 줄. 값은 reportTwrSeries 그대로(성과 지표·홈 '올해 수익률'과 같은 식).
// 칸 진하기 = |수익률| ÷ 6%(넘으면 가장 진함). 기록 없는 달은 빈칸이다(0 으로 칠하지 않는다).
function cbPerfMonthTable(ownerF, todayKey){
  if(typeof reportTwrSeries!=='function') return null;
  const tl=reportTimeline(ownerF,todayKey); if(!tl.length) return null;
  const first=tl[0].ym, yms=[]; let ym=String(todayKey).slice(0,7);
  for(let i=0;i<60&&ym>=first;i++){ yms.unshift(ym); ym=reportPrevYm(ym); }
  const series=reportTwrSeries(tl,ownerF,yms).filter(m=>!m.none);
  if(!series.length) return null;
  const ends=cbBenchMonthEnds(typeof benchData!=='undefined'?benchData['1Y']:null,todayKey);
  const by=new Map(series.map(m=>[m.ym,m]));
  const years=[...new Set(series.map(m=>m.ym.slice(0,4)))].sort().reverse();
  return years.map(y=>{
    const cells=[], bench=[]; let c=1, bc=1, bAll=true, any=false;
    for(let m=1;m<=12;m++){ const k=`${y}-${String(m).padStart(2,'0')}`, x=by.get(k);
      if(x){ c*=1+x.r; any=true; const b=cbBenchMonthReturn(ends['S&P 500'],k); if(b==null) bAll=false; else bc*=1+b; cells.push({ym:k,r:x.r,live:x.live}); bench.push(b); }
      else { cells.push(null); bench.push(null); } }
    return {y, cells, bench, ytd:any?c-1:null, bytd:any&&bAll&&bench.some(v=>v!=null)?bc-1:null};
  });
}
function cbPerfHeat(v){ if(v==null) return ''; const a=Math.min(1,Math.abs(v)/0.06); return `background:color-mix(in srgb,${v>=0?'var(--up)':'var(--dn)'} ${Math.round(10+a*42)}%,transparent)`; }
function cbPerfMonthTableHtml(rows){
  if(!rows) return `<p class="pro-empty">월말 기록이 두 달 이상 쌓이면 달마다 보여 드립니다.</p>`;
  const td=(v,live)=>`<td class="pro-heat-c${live?' is-live':''}" style="${cbPerfHeat(v)}">${v==null?'':cbPerfPct(v)}</td>`;
  // 휴대폰은 연도 칸을 옆으로 미는 칸 밖 따로 표(.pro-heat-lab)로 — 표를 최근 달까지 밀어 둬도 이름이 남는다(2026-12-18).
  // 붙박이 칸(sticky)은 바탕을 칠해야 해서 유리 카드와 색이 달라 보였다. PC 는 이 표를 숨기고 원래 표의 첫 칸을 쓴다.
  const lab=`<table class="pro-t pro-heat pro-heat-lab"><thead><tr><th>연도</th></tr></thead><tbody>`
    +rows.map(r=>`<tr><td>${r.y}</td></tr><tr class="is-bench"><td>S&amp;P 500</td></tr>`).join('')+`</tbody></table>`;
  return `<div class="pro-heat-wrap">${lab}<div class="pro-heat-scroll"><table class="pro-t pro-heat"><thead><tr><th>연도</th>${Array.from({length:12},(_,m)=>`<th>${m+1}월</th>`).join('')}<th class="pro-heat-y">연간</th></tr></thead><tbody>`
    +rows.map(r=>`<tr><td>${r.y}</td>${r.cells.map(c=>td(c&&c.r,c&&c.live)).join('')}<td class="pro-heat-c pro-heat-y" style="${cbPerfHeat(r.ytd)}">${r.ytd==null?'':cbPerfPct(r.ytd)}</td></tr>`
      +`<tr class="is-bench"><td>S&amp;P 500</td>${r.bench.map(v=>`<td>${v==null?'':cbPerfPct(v)}</td>`).join('')}<td class="pro-heat-y">${r.bytd==null?'':cbPerfPct(r.bytd)}</td></tr>`).join('')
    +`</tbody></table></div></div>`;
}
// 손익 기여 — 자산군마다 '매입 이후 평가손익 ÷ 전체 매입금액'. 합 = 홈·보유 목록의 평가손익 %(현금·취득가 미상 제외, 같은 분모).
function cbPerfAttribution(rows){
  // 자산군의 주식은 실제 투자 국가 — 섞인 ETF 의 손익·매입금액은 담은 비율대로 나눈다(합은 그대로).
  rows=typeof cbCountryRows==='function'?cbCountryRows(rows):rows;
  const cost=rows.reduce((s,r)=>s+(r.i.grp==='현금'||r.i.costUnknown?0:r.cost),0);
  if(!(cost>0)) return null;
  const by={}; rows.forEach(r=>{ if(r.i.grp==='현금'||r.i.costUnknown) return; const g=by[r.cls]||{key:r.cls,gain:0,cost:0}; g.gain+=r.gain; g.cost+=r.cost; by[r.cls]=g; });
  const list=Object.values(by).map(g=>({...g,pp:g.gain/cost,pct:g.cost>0?g.gain/g.cost:null})).sort((a,b)=>b.pp-a.pp);
  return {list, total:list.reduce((s,g)=>s+g.gain,0)/cost, cost};
}
function cbPerfAttributionHtml(a){
  if(!a||!a.list.length) return `<p class="pro-empty">매입금액을 아는 종목이 생기면 보여 드립니다.</p>`;
  const mx=Math.max(1e-9,...a.list.map(g=>Math.abs(g.pp)));
  return `<div class="pro-attr">${a.list.map((g,k)=>{ const cl=CB_CLS[g.key]||{label:g.key,color:'var(--acc)'}, w=Math.abs(g.pp)/mx*50;
    return `<span class="pro-nm"><i style="background:${cl.color}"></i>${cbEsc(cl.label)}</span><span class="pro-hbar" style="--k:${k}"><i style="${g.pp>=0?'left:50%':`left:${(50-w).toFixed(1)}%`};width:${w.toFixed(1)}%;background:${cl.color}"></i></span>`
      +`<b class="cb-num" style="${cbGainStyle(g.pp,false)}" title="${cbEsc(cl.label)} 평가손익 ${cbSignDisp(g.gain)} · 자산군 수익률 ${g.pct==null?'—':cbPct(g.pct)}">${cbPerfPp(g.pp)}</b>`; }).join('')}<span class="pro-attr-sum">합계</span><span class="pro-attr-sum"></span><b class="cb-num pro-attr-sum" style="${cbGainStyle(a.total,false)}">${cbPerfPct(a.total)}</b></div>`
    +`<p class="pro-note">자산군 평가손익 ÷ 전체 매입금액 ${shortWon(a.cost)} · 합계 = 홈의 평가손익 %</p>`;
}
function cbPerfMode(m){ _cbPerfMode=m==='hold'?'hold':m==='money'?'money':'real'; cbRenderPerf(); cbRestoreFilterFocus('cb-perf2','data-perf-mode',_cbPerfMode); }
// '지금 보유 가정' 그래프 — 좌표 폭 = 그린 폭(2026-12-18: 1100 좌표가 1280px 창 976px 칸에서 줄어 눈금 10.6px, 1024px 창 8.2px, 휴대폰 최소 폭 1040 에서 11.3px).
// 처음엔 1100 으로 그리고 넣은 뒤 cbChartFit 이 재서 다시 그린다. 높이는 1100 보다 넓으면 예전 비율(220 × 폭/1100), 좁으면 220 그대로.
// 그림 밖 마우스 칸·날짜 줄의 왼쪽·오른쪽 여백(%)은 좌표 폭에 따라 달라 after 가 고친다.
function cbPerfHoldPadPct(w){ return {l:(CB_PERF_PAD.l/w*100).toFixed(2), r:(CB_PERF_PAD.r/w*100).toFixed(2)}; }
function cbPerfHoldSvg(seriesArr, w){
  const W=Math.round(w), svg=cbMultiLineSvg(seriesArr, W, Math.max(220,Math.round(220*W/1100)));
  if(typeof window!=='undefined') (window._cbSvgFit=window._cbSvgFit||{}).perfhold={W, redraw:x=>cbPerfHoldSvg(seriesArr,x), after:(el,x)=>{
    const plot=el.closest&&el.closest('.cb-perf-plot'); if(!plot) return;
    const p=cbPerfHoldPadPct(Math.round(x)), hits=plot.querySelector('.cb-perf-hits'), xa=plot.querySelector('.cb-perf-xaxis');
    if(hits){ hits.style.left=p.l+'%'; hits.style.right=p.r+'%'; }
    if(xa){ xa.style.marginLeft=p.l+'%'; xa.style.marginRight=p.r+'%'; }
  }};
  return svg.startsWith('<svg ')?svg.replace('<svg ','<svg data-fit="perfhold" '):svg;
}
function cbRenderPerf(){
  const el = document.getElementById('cb-perf2'); if(!el) return;
  const fmtR = v => v==null ? '—' : (v>=0?'+':'')+Number(v).toFixed(1)+'%';
  const csR = v => v==null ? 'color:var(--lab)' : cbUpDn(v);
  if (CB_PERF_TFS.indexOf(_cbPerfTf)<0) _cbPerfTf='1Y';
  // 비교 기준(S&P 500·KOSPI)을 소유주보다 먼저 둔다(사용자 결정 2026-11-25) — 카드·범례·말풍선·표가 이 순서를 따른다.
  // 소유주는 앱 공통 소유주 색(회색 단계)의 굵은 실선, 비교 지수는 회색 가는 선 — S&P 500 은 점선, KOSPI 는 파선(2026-12-09 A안).
  // 그래프는 배열 순서대로 그리므로 지수 선이 먼저(아래) 깔리고 소유주 선이 위에 온다.
  const entities = [
    {key:'S&P 500',label:'S&P 500',color:CB_PERF_BENCH_COLOR['S&P 500'],isBench:true,dash:'dot'},
    {key:'KOSPI',label:'KOSPI',color:CB_PERF_BENCH_COLOR.KOSPI,isBench:true,dash:true},
    ...OWNERS.map(o=>({key:o,label:o,color:cbOwnerColor(o),isBench:false,dash:false})),
  ];
  const tf = _cbPerfTf;
  const sel = benchData[tf] || {labels:[],data:{}};
  const spSel = cbLastVal(sel.data['S&P 500']);
  if (_cbPerfSel && !entities.some(e=>e.key===_cbPerfSel)) _cbPerfSel = null;
  // 머리줄에서 사람을 고르면 그 사람 선이 진해진다(선·범례·표를 누르면 그쪽이 먼저)
  const selKey = _cbPerfSel || (_cbTwrOwner!=='전체'?_cbTwrOwner:null);
  const cards = entities.map(e=>({ ...e, ret: cbLastVal(sel.data[e.key]) }));
  // 클릭 강조: 선택된 소유주/벤치마크 라인은 굵게, 나머지는 흐리게
  // 선 종류: 소유주 = 굵은 실선, S&P 500 = 회색 점선, KOSPI = 회색 파선
  const seriesArr = entities.map(e=>({ data:(sel.data[e.key]||[]), color:e.color, isBench:!!e.isBench, label:e.label,
    bold: !e.isBench || e.key===selKey, dash:e.dash||false, dim: !!(selKey && e.key!==selKey) }));
  // 범례·카드·표의 색 스와치도 선 종류를 그대로 반영
  const swatch = (e, w) => cbPerfSwatch(e, w);
  // 차트 hover 데이터 (body 레벨 고정 툴팁 — 위젯 overflow 로 잘리지 않음)
  window._cbPerfHover = { labels: sel.labels||[], entities: entities.map(e=>({key:e.key,label:e.label,color:e.color,isBench:!!e.isBench,dash:e.dash||false})), data: sel.data||{} };
  // MDD (Max Drawdown): 선택 기간 시리즈에서 고점 대비 최대 낙폭
  const mddOf = arr => { let peak=1, mdd=0, seen=false;
    (arr||[]).forEach(v=>{ if(v==null) return; seen=true; const x=1+v/100; if(x>peak) peak=x; const dd=x/peak-1; if(dd<mdd) mdd=dd; });
    return seen ? mdd*100 : null; };
  const rows = entities.map(e=>{
    const g = t => cbLastVal((benchData[t]||{data:{}}).data[e.key]);
    const rv = g(tf);
    // S&P 500 대비 = 이 줄 수익률 − S&P 500 수익률. KOSPI 도 같은 식으로 적는다(2026-11-25 사용자 요청 — 예전엔 지수 줄이 모두 '—').
    // S&P 500 자기 줄은 비교 기준이라 '기준'으로 적는다.
    const isBase = e.key==='S&P 500';
    const alpha = (!isBase && rv!=null && spSel!=null) ? rv-spSel : null;
    return { e, vals: CB_PERF_TFS.map(t=>g(t)), alpha, isBase, mdd: mddOf(sel.data[e.key]) };
  });
  // 하단 표: 비교 지수 두 줄(S&P 500 → KOSPI)을 맨 위에 고정하고, 소유주는 선택 기간 수익률 높은 순(값 없는 줄은 끝).
  // 막대는 그 기간 수익률을 0 기준 좌우로 그린다.
  const tfIdx = CB_PERF_TFS.indexOf(tf);
  const sortedRows = rows.slice().sort((a,b)=>{
    if (a.e.isBench!==b.e.isBench) return a.e.isBench?-1:1;
    if (a.e.isBench) return 0;
    const av=a.vals[tfIdx], bv=b.vals[tfIdx];
    if (av==null) return bv==null?0:1;
    if (bv==null) return -1;
    return bv-av;
  });
  const perfBarMax = Math.max(1, ...rows.map(r=>Math.abs(r.vals[tfIdx]||0)));
  const labels = sel.labels||[];
  const N = labels.length;
  const {l:padLpct, r:padRpct} = cbPerfHoldPadPct(1100);   // 그림을 그린 폭으로 다시 그리면 cbPerfHoldSvg 의 after 가 고친다

  // 프로 틀(2026-12-06): 머리줄 소유주 버튼 하나가 화면 전체를 거른다 — 실제 기록·계단·손익 기여는 그 사람 몫, '지금 보유 가정' 그래프는 그 사람 선을 진하게.
  const ownerF=_cbTwrOwner==='전체'?null:_cbTwrOwner, todayKey=finLocalDateKey(new Date());
  const real=cbPerfReal(ownerF,todayKey), st=real.st||null, last=real.pts?real.pts[real.pts.length-1]:null;
  // 기본 그래프 = 위 숫자 카드와 같은 '실제 기록'(2026-12-11 Eddie '카드와 차트가 연동 안 되나') — 예전엔 일별 기록이 20일 쌓이기 전까지
  // '지금 보유 가정'(1년 백캐스트)이 기본이라 카드(실제 기록)와 차트가 다른 계산·다른 기간을 보였다. 선을 못 그리면(점 1개 이하) 가정 보기.
  const mode=_cbPerfMode||(real.mode!=='none'&&real.pts&&real.pts.length>1?'real':'hold');
  // 한 사람(또는 가구)만 그리는 그래프라 사람끼리 나누지 않는다 — 누구를 골라도 강조색 한 줄(2026-12-09 A안: 사람 색은 회색 단계라 주인공 선이 흐려진다)
  const who=ownerF||'가구', color='var(--acc)';
  const has=real.mode!=='none', grey='color:var(--lab)';
  const basis=real.mode==='daily'?`매일 ${real.n}일`:real.mode==='monthly'?`월말 ${real.n}개월`:'기록 쌓는 중';
  const sp=last?last.b['S&P 500']:null, ks=last?last.b.KOSPI:null;
  const volOk=real.mode==='daily'&&st&&st.vol!=null;
  const volWait=`기록 ${real.costDays||0}일 · ${CB_PERF_VOL_MIN}일부터`;
  // 같은 돈 비교·내 돈 수익률(2026-12-14 사용자 결정) — 실제 기록과 같은 기간·같은 기록 단위
  const sm=cbPerfSameMoney(real,todayKey), mwr=sm?sm.mwr:null, mwrOk=mwr!=null&&Number.isFinite(mwr);
  const pv=cbPerfKpiViz(real, mwrOk?mwr:null);
  const kpis=cbProKpis([
    {key:'twr',label:'수익률',tip:"넣은 돈을 뺀 시간가중 수익률입니다. 매일 기록이 20일 이상 쌓이면 일별로, 그 전에는 월말 기록으로 잽니다. 막대는 S&P 500·KOSPI 칸과 같은 눈금(세로선 = 0%)입니다.",
      value:has?cbPerfPct(st.cum):'—',tone:has?cbGainStyle(st.cum,false):grey,countUp:has,viz:pv.twr,left:basis,right:has?`${cbPerfKeyLab(real.from)}부터`:''},
    // '순입금' 칸 자리(2026-12-14 사용자 결정) — 넣은 날·금액까지 반영한 수익률. 넣은 돈 금액은 '같은 돈 비교' 아래 줄과 '넣은 돈과 값 변동' 카드에 있다.
    {key:'mwr',label:'내 돈 수익률',tip:'넣은 날·금액까지 반영한 수익률(돈가중)입니다. 오르기 전에 많이 넣었으면 왼쪽보다 높고, 오른 뒤에 많이 넣었으면 낮습니다. 회색 눈금 = 왼쪽 수익률.',
      value:mwrOk?cbPerfPct(mwr):'—',tone:mwrOk?cbGainStyle(mwr,false):grey,countUp:mwrOk,viz:pv.mwr,left:'수익률 대비',right:mwrOk&&has?`<b class="cb-num" style="${cbGainStyle(mwr-st.cum,false)}">${cbPerfPp(mwr-st.cum)}</b>`:'—'},
    {key:'sp',label:'S&amp;P 500',tip:'같은 기간 S&P 500(^GSPC) 수익률입니다. 막대 = 지수, 강조색 눈금 = 내 수익률(막대 끝보다 오른쪽이면 지수보다 높음).',value:cbPerfPct(sp),tone:sp==null?grey:cbGainStyle(sp,false),countUp:sp!=null,viz:pv.sp,left:'초과',right:has&&sp!=null?`<b class="cb-num" style="${cbGainStyle(st.cum-sp,false)}">${cbPerfPp(st.cum-sp)}</b>`:'—'},
    {key:'ks',label:'KOSPI',tip:'같은 기간 KOSPI(^KS11) 수익률입니다. 막대 = 지수, 강조색 눈금 = 내 수익률(막대 끝보다 오른쪽이면 지수보다 높음).',value:cbPerfPct(ks),tone:ks==null?grey:cbGainStyle(ks,false),countUp:ks!=null,viz:pv.ks,left:'초과',right:has&&ks!=null?`<b class="cb-num" style="${cbGainStyle(st.cum-ks,false)}">${cbPerfPp(st.cum-ks)}</b>`:'—'},
    {key:'vol',label:'변동성',tip:`넣은 돈을 뺀 일별 수익률의 표준편차를 1년으로 환산했습니다. 매일 기록의 매입원가가 ${CB_PERF_VOL_MIN}일 쌓여야 의미가 있어 그 전에는 비워 둡니다. 막대 = 최근 거래일 ${CB_PERF_VIZ_DAYS}일 하루 등락(눈금 ±${CB_PERF_VIZ_DAY_MAX*100}% 고정).`,
      value:volOk?(st.vol*100).toFixed(1)+'%':'—',tone:volOk?'':grey,countUp:volOk,viz:pv.vol,left:volOk?`일별 ${real.n}일 · 연 환산`:volWait},
    {key:'sharpe',label:'샤프 지수',tip:'(연 환산 수익률 − 무위험 3%) ÷ 변동성. 흔들림 한 단위당 얼마나 벌었는지입니다. 1 이상이면 좋은 편으로 봅니다. 막대는 0~3, 세로 눈금 = 1.',
      value:volOk&&st.sharpe!=null?st.sharpe.toFixed(2):'—',tone:volOk&&st.sharpe!=null?'':grey,countUp:volOk&&st.sharpe!=null,viz:pv.sharpe,left:volOk?'무위험 3% 가정':volWait},
    {key:'mdd',label:'최대 낙폭',tip:'넣은 돈을 뺀 수익률 사슬에서 고점 대비 가장 깊이 내려간 값입니다(월말 기록이면 달 사이의 하락은 보이지 않습니다). 막대 = 깊이(0~20%), 세로 눈금 = 지금.',
      value:has?cbPerfPct(st.mdd):'—',tone:has&&st.mdd<0?'color:var(--dn)':grey,countUp:has&&st.mdd<0,viz:pv.mdd,left:has?`지금 ${st.now<0?cbPerfPct(st.now):'고점'}`:''},
  ],'is-perf');
  // 누적 수익률 칸 — 실제 기록(넣은 돈 뺀 시간가중) | 지금 보유 가정(백캐스트, 예전 그래프·기간별 표 그대로)
  const modeSeg=cbProSeg([['real','실제 기록'],['money','같은 돈 비교'],['hold','지금 보유 가정']],mode,'cbPerfMode','perf-mode','그래프 기준');
  const legend=`<span class="pro-legend"><span><i style="background:${color}"></i>${cbEsc(ownerF||'가구 전체')}</span><span>${cbPerfSwatch({color:CB_PERF_BENCH_COLOR['S&P 500'],isBench:true,dash:'dot'},14)}S&amp;P 500</span><span>${cbPerfSwatch({color:CB_PERF_BENCH_COLOR.KOSPI,isBench:true,dash:true},14)}KOSPI</span></span>`;
  const tfSeg=cbProSeg(CB_PERF_TFS.map(t=>[t]),tf,'cbPerfTf','perf-tf','기간');
  // '지금 보유 가정' 구간 보기(2026-12-14) — 이 그래프는 % 칸(0~100) 위 눈금이라 그 좌표로 등록한다(십자선은 cbPerfHover 가 따로 그린다)
  window._cbProCharts.perfhold={W:100,H:100,x1:0,x2:100,y1:0,y2:100,
    pts:labels.map((_,i)=>({x:N>1?i/(N-1)*100:50,y:0})),
    sig:[tf,_cbTwrOwner,N,labels[0],labels[N-1]].join('|'), unhover:()=>cbPerfHide(),
    range:(a,b)=>{ const rs=cbPerfHoldRange(sel.data||{},entities.map(e=>e.key),a,b);
      return `<em>${cbRangeDay(labels[a])} → ${cbRangeDay(labels[b])} · ${b-a}거래일</em>`
        +rs.map((r,k)=>{ const e=entities[k]; return `<span><i>${swatch(e,13)}${cbEsc(e.label)}</i><b class="cb-num" style="${cbGainStyle(r.r,r.r==null)}">${cbPerfPct(r.r)}</b></span>`; }).join(''); }};
  const holdBody=`
    <div class="cb-perf-chart-panel">
      <div class="cb-perf-legend">
        ${entities.map(p=>`<span class="cb-perf-legend-item" role="button" tabindex="0" onclick="cbPerfSelToggle('${cbEsc(p.key)}')"${selKey&&selKey!==p.key?' style="opacity:.4"':''}>${swatch(p,13)}${cbEsc(p.label)}</span>`).join('')}
        <span class="cb-perf-legend-hint">이름을 누르면 그 선만 진하게 · 그래프를 <span class="cb-hint-mouse">가리키면</span><span class="cb-hint-touch">누르면</span> 그날 수익률</span>
      </div>
      <!-- 휴대폰은 줄이는 대신 옆으로 밀어 본다(.cb-chart-scroll + .cb-perf-plot 최소 폭 1040) — 1100 좌표계를 390px 에 줄이면 눈금·이름표가 4px 가 된다.
           그림은 넣은 뒤 그린 폭으로 다시 그린다(cbPerfHoldSvg) -->
      ${cbRangeBtn('perfhold')}
      <div class="cb-chart-scroll"><div class="cb-perf-plot">
      <div style="position:relative" onmouseleave="cbPerfHide()">
        ${cbPerfHoldSvg(seriesArr, 1100)}
        <div class="cb-perf-hits${cbRangeCls('perfhold')}" data-range="perfhold" style="position:absolute;top:0;bottom:0;left:${padLpct}%;right:${padRpct}%">
          <div id="cb-perf-guide" style="position:absolute;top:0;bottom:0;width:0;border-left:1px dashed var(--acc);display:none;pointer-events:none"></div>
          ${N>0 ? labels.map((_,i)=>{
            const c = N>1 ? i/(N-1)*100 : 50, wc = N>1 ? 100/(N-1) : 100;
            const lft = Math.max(0, c-wc/2), rgt = Math.min(100, c+wc/2);
            return `<div data-chart-hit="perf:${i}" style="position:absolute;top:0;bottom:0;left:${lft}%;width:${(rgt-lft)}%;cursor:crosshair;touch-action:pan-x pan-y" onmousemove="cbPerfHover(event,${i})"></div>`;
          }).join('') : ''}
          ${cbRangeHtml('perfhold')}
        </div>
      </div>
      <div class="cb-perf-xaxis" style="margin-left:${padLpct}%;margin-right:${padRpct}%">${cbPerfTickIdx(N).map(i=>`<span style="left:${(N>1?i/(N-1)*100:50).toFixed(2)}%">${cbEsc(labels[i])}</span>`).join('')}</div>
      </div></div>
    </div>
    <details class="cb-perf-more"${_cbPerfMoreOpen?' open':''} ontoggle="cbPerfMoreToggle(this)">
      <summary>기간별 수익률·최대 낙폭 표 ${_cbPerfMoreOpen?'접기':'펼치기'}</summary>
    <div class="cb-perf-detail-panel">
      <div class="cb-perf-detail-grid">
        <!-- 한 표(6줄): 비교 지수 두 줄이 위, 소유주는 선택 기간 수익률 순 — 예전에는 좌우 두 표(S&P·본인·자녀1 | KOSPI·아내·아버지)라 순위를 눈으로 맞춰야 했다 -->
        <div class="cb-perf-detail-table">
          <div class="cb-perf-detail-head">
            <span>구분</span>
            <span class="cb-perf-bar-head">${tf} 수익률</span>
            ${CB_PERF_TFS.map(t=>`<span style="${t===tf?'color:var(--acc-tx);font-weight:800':''}">${t}</span>`).join('')}
            <span><span data-tip="같은 기간 S&P 500 수익률과의 차이 (이 줄 − S&P 500). KOSPI 줄은 두 지수의 차이입니다.">S&amp;P 500 대비</span></span>
            <span><span data-tip="Max Drawdown(MDD) — 선택 기간 중 고점 대비 최대 하락폭. 낙폭이 작을수록 하락장 방어력이 좋았다는 뜻입니다.">최대 낙폭</span></span>
          </div>
          ${sortedRows.map(r=>`
            <div class="cb-perf-detail-row${r.e.isBench?' is-bench':''}" role="button" tabindex="0" onclick="cbPerfSelToggle('${cbEsc(r.e.key)}')" style="${selKey===r.e.key?'background:var(--accSoft)':(selKey?'opacity:.55':'')}">
              <span class="cb-perf-detail-name">${swatch(r.e,11)}${cbEsc(r.e.label)}</span>
              ${cbPerfBarHtml(r.vals[tfIdx], perfBarMax, r.e.color)}
              ${r.vals.map((v,k)=>`<span class="cb-num" style="${csR(v)}"><span class="cb-perf-value${CB_PERF_TFS[k]===tf?' is-active':''}">${fmtR(v)}</span></span>`).join('')}
              <span class="cb-num" style="${r.isBase?'color:var(--lab)':csR(r.alpha)}"><span class="cb-perf-value">${r.isBase?'기준':(r.alpha==null?'—':fmtR(r.alpha))}</span></span>
              <span class="cb-num" style="${r.mdd==null||r.mdd>=0?'color:var(--lab)':'color:var(--dn)'}"><span class="cb-perf-value">${r.mdd==null?'—':r.mdd.toFixed(1)+'%'}</span></span>
            </div>`).join('')}
        </div>
      </div>
      <div class="cb-perf-detail-note">※ 소유주별 라인은 <b>현재 보유 종목·비중을 기간 시작일부터 그대로 들고 있었다고 가정</b>한 가중 수익률(백캐스트)입니다. 기간 중 매수·매도 시점이 반영되지 않으므로 실제 실현 수익률과 다르며, S&amp;P 500 대비·최대 낙폭도 같은 가정 위에 있습니다. 데이터가 비어 있으면 사이드바의 "새로고침"을 눌러주세요.</div>
    </div>
    </details>
`;
  const realBody=has&&real.pts.length>1?cbPerfRealSvg(real,color,who)
    +`<p class="pro-note">${real.mode==='daily'?`매일 기록끼리 종목 수량이 바뀐 만큼(산 값·판 값)을 그날 넣은 돈으로 보고 뺐습니다 · ${real.n}일`:`월말 기록끼리 · 넣은 날을 몰라 달 중간에 넣었다고 봅니다(수정 디츠) · 넣은 돈을 아는 매일 기록이 ${CB_PERF_DAILY_MIN}일 쌓이면 일별로 바뀝니다(지금 ${real.costDays||0}일)`}</p>`
    :`<p class="pro-empty">월말 종목 기록이 두 달 이상 쌓이면 보입니다 — 2026년 10월부터 매일 자동 기록이 남기고 있습니다. 그동안은 '지금 보유 가정'을 보세요.</p>`;
  // 같은 돈 비교(2026-12-14 사용자 결정) — 같은 날 같은 돈을 지수에 넣었다면(원화). 실제 기록과 같은 기간·기록이다.
  const moneyLegend=`<span class="pro-legend"><span><i style="background:${color}"></i>${cbEsc(ownerF||'가구 전체')}</span><span>${cbPerfSwatch({color:CB_PERF_BENCH_COLOR['S&P 500'],isBench:true,dash:'dot'},14)}S&amp;P 500</span><span>${cbPerfSwatch({color:CB_PERF_BENCH_COLOR.KOSPI,isBench:true,dash:true},14)}KOSPI</span><span><i style="background:var(--flow-add)"></i>넣은 돈</span></span>`;
  const moneyNote=cbNoteBtn('perf-money',`<p>${sm?cbPerfKeyLab(sm.start)+' 말':'처음'}에 가진 돈을 그날 지수에 넣고, 그 뒤 넣은 돈(뺀 돈은 판 것으로)을 ${real.mode==='daily'?'두 기록 사이 중간':'그달 중간'}에 더 넣었다고 봅니다. 위 수익률과 같은 기간·같은 기록입니다.</p><p>S&amp;P 500은 그날 환율로 원화를 바꿔 샀다고 봅니다 — 위 S&amp;P 500 칸(%)은 달러 지수 그대로라 다를 수 있습니다. 지수는 배당을 빼고 가격만입니다.</p><p>위 '내 돈 수익률'이 이 그래프의 ${cbEsc(who)} 선을 수익률로 바꾼 값입니다. 끌면 그 구간에 번 돈을 견줍니다.</p>`,'같은 돈 비교');
  const moneyBody=sm&&sm.pts.length>1?cbPerfMoneySvg(sm,who)+cbPerfMoneySumHtml(sm,who)
    +`<p class="pro-note">${real.mode==='daily'?`매일 기록끼리 · 넣은 돈은 두 기록 사이 중간에 넣었다고 봅니다 · ${sm.n}일`:`월말 기록끼리 · 넣은 돈은 달 중간에 넣었다고 봅니다 · ${sm.n}개월`} · S&amp;P 500은 그날 환율로 원화 환산 · 지수는 배당 빼고 가격만</p>`
    :`<p class="pro-empty">월말 종목 기록이 두 달 이상 쌓이면 보입니다 — 2026년 10월부터 매일 자동 기록이 남기고 있습니다.</p>`;
  const main=mode==='money'?`<section class="cb-panel pro-p pro-c12" data-k="main">${cbProHead(`같은 날 같은 돈을 지수에 넣었다면${moneyNote}`,`${moneyLegend}${modeSeg}`)}
    ${moneyBody}</section>`:`<section class="cb-panel pro-p pro-c12" data-k="main">${cbProHead(mode==='real'?'누적 수익률 · 넣은 돈 뺀 값':'지금 보유 종목을 그대로 들고 있었다면',
      `${mode==='real'?legend:tfSeg}${modeSeg}`, mode==='real'?'실제로 가졌던 종목·금액의 기록입니다. 넣은 돈은 빼고 잽니다. 위 숫자 카드와 같은 값입니다.':'지금 보유 종목을 그 기간 내내 들고 있었다고 가정한 수익률(백캐스트)입니다. 실제 매매·입금은 반영하지 않습니다. 위 숫자 카드는 실제 기록이라 이 그래프와 다릅니다.')}
    ${mode==='real'?realBody:holdBody}</section>`;
  const mrows=cbPerfMonthTable(ownerF,todayKey);
  const months=`<section class="cb-panel pro-p pro-c8" data-k="months">${cbProHead('월별 수익률','넣은 돈 뺀 값 · 진할수록 크게 움직인 달','달마다 \'값 변동 ÷ (월초 + 넣은 돈의 절반)\'입니다. 연간은 그해 달들을 이어 곱했습니다. 기록 없는 달은 비워 둡니다.')}${cbPerfMonthTableHtml(mrows)}</section>`;
  const prow=ownerF?cbAllRows().filter(r=>r.i.owner===ownerF):cbAllRows();
  const attr=`<section class="cb-panel pro-p pro-c4" data-k="attr">${cbProHead('손익 기여','자산군별 · 매입 이후','어느 자산군이 전체 평가손익을 몇 %p 만들었는지입니다. 막대 길이는 가장 큰 자산군 기준.')}${cbPerfAttributionHtml(cbPerfAttribution(prow))}</section>`;
  const flowSeries=typeof reportFlowSeries==='function'?reportFlowSeries(reportTimeline(ownerF,todayKey),ownerF,reportLastYms(todayKey,6)):[];
  const flow=`<section class="cb-panel pro-p pro-c8" data-k="flow">${cbProHead('넣은 돈과 값 변동','최근 6개월 · 월말 기록','달마다 투자자산 변화를 \'새로 넣은 돈(산 값·판 값)\'과 \'값이 오르내린 몫\'으로 나눴습니다. 수익률이 아닙니다.')}${reportFlowChartHtml(flowSeries,{compact:true})}</section>`;
  // 머리줄은 숫자 카드의 기준만 적는다(카드는 늘 실제 기록) — 그래프 보기를 바꿔도 카드 기준은 그대로다
  cbSetHead(`실제 기록 · 넣은 돈을 뺀 시간가중 · <span data-tip="S&P 500(^GSPC)·KOSPI(^KS11) 실지수와 견줍니다. 전일 확정 종가 기준입니다.">전일 종가 기준</span>`, cbOwnerBtns(_cbTwrOwner,'cbTwrOwner'));
  el.classList.add('pro','pro-perf');
  el.innerHTML = kpis+main+months+attr+flow+cbMonthStepsHtml()+cbFxEffectCardHtml()+(typeof finInvestTrendCard==='function'?finInvestTrendCard():'');
  if(typeof cbChartFit==='function') cbChartFit(el);
  if(typeof finNwChartFit==='function') finNwChartFit(el);
  cbScrollChartsToLatest(el);
}
// ── 환율 효과(2026-11-25 시안) — 외화 주식의 원화 손익 = 평가손익(보유 목록과 같은 값) + 환율 효과 ──
// 보유 목록의 평가손익은 매입금액도 '오늘 환율'로 바꿔 계산해 환율로 번(잃은) 돈이 빠져 있다. 매수 평균 환율(avgFx)을 적은 종목만
// 환율 효과 = 수량 × 평균단가 × (오늘 환율 − 매수 환율) 을 더해 원화로 실제 늘어난 돈을 보인다. 평가손익 숫자 자체는 바꾸지 않는다.
function cbFxEffectRows(items){
  return (items||[]).filter(i=>i&&i.grp==='주식'&&!i.costUnknown&&(Number(i.qty)||0)>0&&String(i.cur||'KRW').toUpperCase()!=='KRW')
    .map(i=>{
      const gain=assetGainKRW(i), fx0=Number(i.avgFx)>0?Number(i.avgFx):null, now=curRate(i.cur);
      const fx=fx0==null?null:(Number(i.qty)||0)*assetAvgNative(i)*(now-fx0);
      return {i, gain, fx0, now, fx, total:fx==null?null:gain+fx};
    })
    .sort((a,b)=>(b.fx!=null)-(a.fx!=null)||Math.abs(b.total??b.gain)-Math.abs(a.total??a.gain));
}
function cbFxEffectCardHtml(){
  const rows=cbFxEffectRows(pfolioData);
  if(!rows.length) return '';
  const known=rows.filter(r=>r.fx!=null), missing=rows.length-known.length;
  const sum=k=>known.reduce((s,r)=>s+r[k],0);
  const g=sum('gain'), f=sum('fx'), t=g+f;
  const sgn=v=>(v>0?'+':v<0?'−':'')+cbKrw(Math.abs(v));
  const fxTxt=(r)=>{ const u=avgFxUnitOf(r.i.cur), fmt=v=>(v*u).toLocaleString('ko-KR',{maximumFractionDigits:u>1?2:1}); return `${fmt(r.fx0)} → ${fmt(r.now)}`; };
  const max=Math.max(1,...known.map(r=>Math.abs(r.gain)+Math.abs(r.fx)));
  const seg=(v,cls)=>v?`<i class="${cls}${v<0?' is-neg':''}" style="width:${(Math.abs(v)/max*100).toFixed(1)}%"></i>`:'';
  return `<div class="cb-panel cb-fx-card">
    <div class="cb-fx-head"><div class="cb-panel-title"><span data-tip="보유 목록 평가손익은 매입금액도 오늘 환율로 바꿔 환율 몫이 빠져 있습니다. 매수 평균 환율을 적은 종목만 그 몫을 따로 셉니다.">환율 효과</span> <small>· 외화 주식 · 원화로 본 손익 = 평가손익 + 환율 효과</small>${cbNoteBtn('fx-note','<p>엔화는 100엔당 원으로 적습니다.</p><p>매수·매도 창으로 더 산 몫은 입력한 날의 환율로 평균을 냅니다.</p><p>해외주식 양도세는 거래한 날의 환율로 계산합니다. 그래서 이 숫자와 다를 수 있습니다.</p>')}</div></div>
    ${known.length?`<div class="cb-fx-sum">
      <div><small>평가손익 <em>보유 목록과 같은 값</em></small><b style="${cbGainStyle(g)}">${sgn(g)}</b></div>
      <span class="cb-fx-op">+</span>
      <div><small>환율 효과 <em>매수 때보다 환율 변화</em></small><b style="${cbGainStyle(f)}">${sgn(f)}</b></div>
      <span class="cb-fx-op">=</span>
      <div><small>원화로 본 손익</small><b style="${cbGainStyle(t)}">${sgn(t)}</b></div>
    </div>
    <div class="cb-fx-list">
      <div class="cb-fx-row cb-fx-rhead" aria-hidden="true"><span>소유주</span><span>종목</span><span>매수 → 오늘 환율</span><span class="cb-fx-bars-h"><i class="price"></i>주가 <i class="fx"></i>환율</span><span class="r">평가손익</span><span class="r">환율 효과</span><span class="r">합계</span></div>
      ${known.map(r=>`<div class="cb-fx-row">
        <span>${cbOwnerTag(r.i.owner)}</span>
        <span class="cb-fx-name" title="${cbEsc(r.i.name||r.i.tkr)}">${cbFlagCell({cls:cbCls(r.i),i:r.i},22,13)}${cbEsc(cbCls(r.i)==='us'?cbStrip(r.i.tkr):(r.i.name||r.i.tkr))}</span>
        <span class="cb-num cb-fx-rate">${fxTxt(r)}</span>
        <span class="cb-fx-bars">${seg(r.gain,'price')}${seg(r.fx,'fx')}</span>
        <span class="cb-num r" style="${cbGainStyle(r.gain)}">${sgn(r.gain)}</span>
        <span class="cb-num r" style="${cbGainStyle(r.fx)}">${sgn(r.fx)}</span>
        <b class="cb-num r" style="${cbGainStyle(r.total)}">${sgn(r.total)}</b>
      </div>`).join('')}
    </div>`:`<p class="cb-fx-empty">매수 평균 환율을 적은 외화 주식이 없습니다${missing?`(미입력 ${missing}종목)`:''}. 보유 목록에서 종목을 ✎ 수정해 '매수 평균 환율'을 적으면 여기서 나눠 보입니다.</p>`}
    ${missing&&known.length?`<p class="cb-fx-note">매수 환율 미입력 ${missing}종목은 합계에서 뺐습니다 — 보유 목록 ✎ 수정에서 적을 수 있습니다.</p>`:''}
  </div>`;
}
// 휴대폰은 그래프를 옆으로 밀어 본다 — 처음에는 가장 궁금한 최신 구간(오른쪽 끝, 선 끝 이름표)을 보여 준다.
// 넓은 화면은 넘치지 않으므로(scrollWidth == clientWidth) 아무 일도 하지 않는다.
function cbScrollChartsToLatest(root){
  // 휴대폰은 월별 수익률 표도 최근 달이 보이게(2026-12-18 — 1월부터 그리면 기록이 있는 7월 뒤가 화면 밖이었다). 연도 칸은 밀리지 않는 따로 표다.
  const phone=typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(max-width:768px)').matches;
  (root||document).querySelectorAll(phone?'.cb-chart-scroll,.pro-heat-scroll':'.cb-chart-scroll').forEach(box=>{
    if (box.scrollWidth > box.clientWidth + 1) box.scrollLeft = box.scrollWidth;
  });
  // 월별 표 왼쪽 끝에 반쯤 걸린 달은 옅게 사라지게(밀어 둔 표라는 표시) — 처음 달까지 밀면 끈다(사이드바 메뉴 fade 와 같은 방식)
  if (phone) (root||document).querySelectorAll('.pro-heat-scroll').forEach(box=>{
    const sync=()=>box.classList.toggle('is-cut', box.scrollLeft>1);
    sync(); box.addEventListener('scroll', sync, {passive:true});
  });
}
function cbPerfTf(t){ _cbPerfTf = t; cbRenderPerf(); cbRestoreFilterFocus('cb-perf2','data-perf-tf',t); }
// 소유주/벤치마크 카드·범례·표 행 클릭 → 해당 라인 강조 (재클릭 시 해제)
function cbPerfSelToggle(k){ _cbPerfSel = (_cbPerfSel===k ? null : k); cbRenderPerf(); }
function _cbPerfTipEl(){
  let t = document.getElementById('cb-perf-tip');
  if(!t){
    t = document.createElement('div'); t.id = 'cb-perf-tip'; t.className = 'cb-chart-tip';
    t.style.cssText = 'position:fixed;z-index:9999;display:none;pointer-events:none;color:var(--tiptx);border:1px solid var(--tipbd);border-radius:var(--r-md);font-size:var(--fs-cap);min-width:150px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;box-sizing:border-box;letter-spacing:0';
    document.body.appendChild(t);
  }
  return t;
}
// 성과 표의 선택 기간 막대 — 가운데가 0, 오른쪽 이익·왼쪽 손실. 길이는 표 안 최대 절댓값 대비(새 계산 없이 표의 값만 쓴다).
function cbPerfBarHtml(v, maxAbs, color){
  if (v==null || !Number.isFinite(Number(v))) return '<span class="cb-perf-bar" aria-hidden="true"></span>';
  const half = Math.min(50, Math.abs(v)/(maxAbs||1)*50);
  const left = v>=0 ? 50 : 50-half;
  return `<span class="cb-perf-bar" aria-hidden="true"><i style="left:${left.toFixed(2)}%;width:${half.toFixed(2)}%;background:${color}"></i></span>`;
}
function cbPerfHover(ev, idx){
  const d = window._cbPerfHover; if(!d) return;
  // 구간을 끄는 동안은 그날 말풍선을 닫는다(구간 상자를 가렸다)
  if (typeof _cbRangeDrag!=='undefined' && _cbRangeDrag){ cbPerfHide(); return; }
  const t = _cbPerfTipEl();
  const body = d.entities.map(e=>{
    const v = (d.data[e.key]||[])[idx];
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:18px;padding:1.5px 0">
      <span style="display:flex;align-items:center;gap:5px;color:var(--mut)">${cbPerfSwatch(e,13)}${cbEsc(e.label)}</span>
      <span class="cb-num" style="font-weight:700;${v==null?'color:var(--lab)':cbUpDn(v)}">${v==null?'—':(v>=0?'+':'')+Number(v).toFixed(1)+'%'}</span></div>`;
  }).join('');
  t.innerHTML = `<div style="font-size:var(--fs-cap);color:var(--lab);margin-bottom:5px;font-weight:700">${cbEsc(d.labels[idx]||'')}</div>${body}<p class="pro-xh-foot">누른 채 끌면 구간</p>`;
  t.style.display = 'block';
  const r = t.getBoundingClientRect(); const pad = 16;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - pad;
  if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - pad;
  // 설명 상자가 차트 카드 밖으로 삐져나오지 않게 카드 안쪽에 가둔다(2026-12-07 Eddie '카드 모양보다 더 크게 튀어나온다').
  const card = (document.getElementById('cb-perf-guide')||{}).closest ? document.getElementById('cb-perf-guide').closest('.cb-panel') : null;
  if (card) {
    const c = card.getBoundingClientRect(), m = 8;
    x = Math.min(x, c.right - m - r.width);  x = Math.max(x, c.left + m);
    y = Math.min(y, c.bottom - m - r.height); y = Math.max(y, c.top + m);
  }
  t.style.left = Math.max(8, x) + 'px';
  t.style.top = Math.max(8, y) + 'px';
  const g = document.getElementById('cb-perf-guide');
  if (g){ const N = d.labels.length; g.style.left = (N>1 ? idx/(N-1)*100 : 50) + '%'; g.style.display = 'block'; }
}
function cbPerfHide(){
  const t = document.getElementById('cb-perf-tip'); if(t) t.style.display = 'none';
  const g = document.getElementById('cb-perf-guide'); if(g) g.style.display = 'none';
}

// ── 진짜 내 수익률 카드(2026-11-25 시안) ──
// 계산은 reportTwrSeries(workspace-pages.js). 비교 지수는 같은 달의 월말 값으로 월 수익률을 만든다(benchData['1Y']).
// benchData 의 날짜는 'MM/DD'(연도 없음)라 끝에서부터 거꾸로 읽으며 달이 커지면 한 해 앞으로 본다.
let _cbTwrOwner='전체';
function cbBenchMonthEnds(sel, todayKey){
  const labels=(sel&&sel.labels)||[], out={};
  if(!labels.length) return out;
  const today=String(todayKey||finLocalDateKey(new Date()));
  let y=Number(today.slice(0,4)), lastM=Number(String(labels[labels.length-1]).slice(0,2));
  if(lastM>Number(today.slice(5,7))) y--;
  const yms=Array(labels.length); let m0=lastM;
  for(let i=labels.length-1;i>=0;i--){ const m=Number(String(labels[i]).slice(0,2)); if(m>m0) y--; m0=m; yms[i]=`${y}-${String(m).padStart(2,'0')}`; }
  ['S&P 500','KOSPI','USD/KRW'].forEach(k=>{
    const arr=(sel.data||{})[k]||[], ends={};
    yms.forEach((ym,i)=>{ if(Number.isFinite(arr[i])) ends[ym]=arr[i]; });
    out[k]=ends;
  });
  return out;
}
function cbBenchMonthReturn(ends, ym){
  const a=ends&&ends[reportPrevYm(ym)], b=ends&&ends[ym];
  return Number.isFinite(a)&&Number.isFinite(b)?(1+b/100)/(1+a/100)-1:null;
}
function cbTwrOwner(o){ _cbTwrOwner=(o&&o!=='전체'&&_cbTwrOwner!==o)?o:'전체'; _cbPerfSel=null; cbRenderPerf(); cbRestoreFilterFocus('page-head','data-owner',_cbTwrOwner); }
// 이번 달 계단(2026-12-06 사용자 결정) — '넣은 돈 vs 값이 오른 몫' 막대(reportFlowSeries)와 같은 나눗셈(reportHoldingDiff)을
// 이번 달 하나만 계단으로 펼친다: 지난달 말 투자자산 → + 넣은 돈 → + 값 변동 → 오늘. 새 계산 없음 — 합이 오늘 금액과 같다.
// 지난달 말 종목 기록(월말 보관)이 없으면 그리지 않는다(지어내지 않음). 배당은 따로 나누지 않는다(받은 배당은 현금 기록에 섞여 있다).
function cbMonthSteps(ownerF, todayKey){
  if(typeof reportTimeline!=='function'||typeof reportHoldingDiff!=='function') return null;
  const ym=String(todayKey).slice(0,7), prevYm=reportPrevYm(ym), tl=reportTimeline(ownerF,todayKey);
  const cur=tl.find(m=>m.ym===ym), prev=tl.find(m=>m.ym===prevYm);
  const d=cur&&prev&&cur.entry&&prev.entry?reportHoldingDiff(prev.entry.holdings,cur.entry.holdings,ownerF):null;
  if(!d) return {ym, prevYm, none:true};
  return {ym, prevYm, start:d.prevTotal, flow:d.flow, market:d.market, end:d.curTotal};
}
// 계단 그림 — 칸의 실제 폭(fitW)으로 그린다(2026-12-18): 예전 440 좌표를 1280px 창의 292px 칸에 줄이면 글자가 8px,
// 1024px 창의 755px 칸에 늘리면 21px 였다. 처음엔 440 으로 그리고 넣은 뒤 cbChartFit 이 칸 폭을 재서 다시 그린다.
// 막대 폭은 폭 비율(48~96px), 높이는 폭이 440 보다 좁으면 비율대로 줄인다(170 아래로는 안 줄임). 이름표가 막대 칸보다 길면 두 줄로,
// 값 글자가 옆 막대 값과 겹치면 움직임 막대(넣은 돈·값 변동)의 값을 막대 아래로 내린다(글자 폭은 글자 수로 넉넉히 어림 — 굵은 숫자 0.68em·한글 1em).
function cbMonthStepsSvg(st, m0, fitW){
  const W=fitW>0?Math.round(fitW):440, H=W>=440?230:Math.max(170,Math.round(230*W/440));
  const steps=[{k:'base',lab:`${m0}월 말 투자자산`,v:st.start},{k:'in',lab:st.flow>=0?'넣은 돈':'뺀 돈',v:st.flow},{k:'mk',lab:st.market>=0?'값이 오른 몫':'값이 내린 몫',v:st.market},{k:'base',lab:'오늘',v:st.end}];
  let run=0; const bars=steps.map(x=>{ if(x.k==='base'){ run=x.v; return {...x,a:0,b:x.v}; } const a=run; run+=x.v; return {...x,a,b:run}; });
  const tw=(t,px)=>[...String(t)].reduce((a,c)=>a+(/[가-힣]/.test(c)?1:/[0-9₩$+−-]/.test(c)?0.68:0.32)*px,0);
  const bw=Math.round(Math.max(48,Math.min(96,74*W/440))), gap=(W-40-bw*bars.length)/(bars.length-1), slot=bw+gap;
  // 이름표 — 막대 칸(slot)보다 길면 두 줄. 긴 줄이 가장 짧아지는 띄어쓰기에서 나눈다('11월 말 / 투자자산'·'값이 / 오른 몫')
  const labLines=bars.map(b=>{ const t=b.lab; if(tw(t,12)<=slot-6||t.indexOf(' ')<0) return [t];
    let best=null; [...t].forEach((c,i)=>{ if(c!==' ') return; const L=[t.slice(0,i),t.slice(i+1)], m=Math.max(tw(L[0],12),tw(L[1],12)); if(!best||m<best.m) best={L,m}; });
    return best.L; });
  const two=labLines.some(l=>l.length>1), top=30, bot=H-(two?42:28);
  const vals=bars.flatMap(b=>b.k==='base'?[b.b]:[b.a,b.b]), hi=Math.max(...vals), lo0=Math.min(...vals), span=Math.max(hi-lo0, Math.abs(hi)*0.02, 1);
  const lo=Math.max(0, lo0-span*0.9);   // 막대 바닥은 0원이 아니다 — 변화가 보이게 아래를 잘랐다(그렇게 적는다)
  const Y=v=>top+(hi+span*0.08-v)/(hi+span*0.08-lo)*(bot-top), X=k=>20+k*slot;
  const cls=b=>b.k==='base'?'is-base':b.k==='in'?(b.v>=0?'is-in':'is-out'):(b.v>=0?'is-up':'is-dn');
  const lab=b=>b.k==='base'?cbDisp(b.v):`${b.v>=0?'+':'−'}${shortWon(Math.abs(b.v))}`;
  // 값 글자 자리 — 막대 위(가운데, 칸 양끝 안으로). 움직임 막대 값이 옆 막대 값과 같은 높이에서 겹치면 막대 아래로.
  const tag=bars.map((b,k)=>{ const t=lab(b), w=tw(t,13), cx=X(k)+bw/2, x=Math.max(w/2+2,Math.min(W-w/2-2,cx)); return {t,w,x,y:Y(Math.max(b.a,b.b))-8}; });
  const hit=(p,q)=>Math.abs(p.y-q.y)<15&&Math.abs(p.x-q.x)<(p.w+q.w)/2+8;
  bars.forEach((b,k)=>{ if(b.k==='base') return; if((k>0&&hit(tag[k],tag[k-1]))||(k<bars.length-1&&hit(tag[k],tag[k+1]))) tag[k].y=Y(Math.min(b.a,b.b))+16; });
  const g=bars.map((b,k)=>{
    const y1=Y(Math.max(b.a,b.b)), y2=b.k==='base'?bot:Y(Math.min(b.a,b.b)), x=X(k), cx=(x+bw/2).toFixed(1);
    const link=k<bars.length-1?`<line x1="${(x+bw).toFixed(1)}" x2="${(x+bw+gap).toFixed(1)}" y1="${Y(b.b).toFixed(1)}" y2="${Y(b.b).toFixed(1)}" class="cb-step-link"/>`:'';
    const ll=labLines[k], ly=H-6-(ll.length-1)*14;
    return `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw}" height="${Math.max(2,y2-y1).toFixed(1)}" rx="4" class="cb-step-bar ${cls(b)}"><title>${b.lab} ${lab(b)}</title></rect>`
      +`<text x="${tag[k].x.toFixed(1)}" y="${tag[k].y.toFixed(1)}" text-anchor="middle" class="cb-step-val">${tag[k].t}</text>`
      +`<text x="${cx}" y="${ly}" text-anchor="middle" class="cb-step-lab">${ll.map((t,j)=>`<tspan x="${cx}"${j?' dy="14"':''}>${t}</tspan>`).join('')}</text>`+link;
  }).join('');
  if(typeof window!=='undefined') (window._cbSvgFit=window._cbSvgFit||{}).steps={W, redraw:w=>cbMonthStepsSvg(st,m0,w)};
  return `<svg viewBox="0 0 ${W} ${H}" class="cb-step-svg" data-fit="steps" role="img" aria-label="${m0}월 말 ${cbDisp(st.start)}에서 넣은 돈 ${lab(bars[1])}, 값 변동 ${lab(bars[2])}로 오늘 ${cbDisp(st.end)}">${g}</svg>`;
}
function cbMonthStepsHtml(){
  const ownerF=_cbTwrOwner==='전체'?null:_cbTwrOwner, todayKey=finLocalDateKey(new Date());
  const st=cbMonthSteps(ownerF,todayKey);
  if(!st) return '';
  const m0=Number(st.prevYm.slice(5)), m1=Number(st.ym.slice(5)), who=ownerF?cbEsc(ownerF):'가구 전체';
  const head=cbProHead(`${m1}월 계단`,`${m1}월 1일 ~ 오늘 · ${who}`,'지난달 말 투자자산 → 넣은 돈 → 값 변동 → 오늘. 왼쪽 막대의 이번 달을 계단으로 펼친 것입니다.');
  if(st.none) return `<section class="cb-panel pro-p pro-c4 cb-step-card" data-k="steps">${head}<p class="pro-empty">${m0}월 말 종목 기록이 있어야 나눌 수 있습니다 — 매일 자동 기록이 월말 보관을 남깁니다.</p></section>`;
  const ch=st.end-st.start, tot=Math.abs(st.flow)+Math.abs(st.market);
  const share=v=>tot>0?Math.round(Math.abs(v)/tot*100):0;
  return `<section class="cb-panel pro-p pro-c4 cb-step-card" data-k="steps">${head}
    <div class="cb-step-grid">${cbMonthStepsSvg(st,m0)}
      <div class="cb-step-side"><div>${ch>=0?'늘어난':'줄어든'} 금액 <b class="cb-num" style="${cbUpDn(ch)}">${cbSignDisp(ch)}</b></div>
        <div>움직임 중 ${st.flow>=0?'넣은 돈':'뺀 돈'} <b class="cb-num">${share(st.flow)}%</b> · ${st.market>=0?'값이 오른 몫':'값이 내린 몫'} <b class="cb-num">${share(st.market)}%</b></div>
        <small>넣은 돈 = 수량이 바뀐 만큼(현금 포함, 받은 배당도 섞임) · 수익률 아님 · 막대 바닥은 0원 아님</small></div></div></section>`;
}
