// 화면 검수용 '처음 쓰는 사람' 예시 — 보유·기록이 하나도 없다. 지어낸 숫자(리스크 60점·'매입 1원' 등)가 나오지 않는지 본다.
export const assets = []
export const ext = { cfData: [], autoTransferData: [], netWorthHistory: [], monthlyPLData: [], goalData: [], cfDeletedKeys: [], cashTargetMonths: 6 }
export const benchFor = () => ({ success: false })
export const divFor = () => ({ success: true, result: {}, verifiedTickers: [] })
