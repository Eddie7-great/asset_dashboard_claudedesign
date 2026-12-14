// 화면 검수용 '큰 금액' 예시 — fixture.mjs 와 같되 종목 하나가 1~3억(9자리), 수량 1,000주 넘음, 백만 원대 주가(SK하이닉스 2026-12 실제 약 125만 원).
// 보유 표 숫자 칸이 '…'로 잘리지 않는지 본다(2026-12-13 '1,200 주'·'₩1,120,000'·'+ ₩144,072,000' 이 잘렸다).
import * as base from './fixture.mjs'
const SCALE = { '360750': 40, BTC: 12, NVDA: 30, '005930': 25 }
export const assets = base.assets.map(a => {
  const k = String(a.tkr || '')
  let o = SCALE[k] ? { ...a, qty: +(a.qty * SCALE[k]).toFixed(8) } : a
  if (k === '000660') o = { ...o, avgP: 1120000, curP: 1253000, prevP: 1268000 }
  return o
})
export const ext = base.ext
export const benchFor = base.benchFor
export const divFor = base.divFor
export const ohlcvFor = base.ohlcvFor
