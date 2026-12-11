// 인트라넷 src/schedule/scheduleLogic.ts 를 그대로 이식한 반복 회차 계산 (타입만 제거).
// 인트라넷 사본과 웹앱 자체 일정이 같은 규칙으로 펼쳐진다.
// 그 달에 없는 날(31일, 2월 29일)은 그 달 마지막 날로 이동한다 (RFC 5545 RRULE 과 다름).

const pad2 = (n) => String(n).padStart(2, '0')
const utc = (ymd) => Date.parse(`${ymd}T00:00:00Z`)
export const addDays = (ymd, n) => new Date(utc(ymd) + n * 86_400_000).toISOString().slice(0, 10)
export const daysBetween = (from, to) => Math.round((utc(to) - utc(from)) / 86_400_000)

// k번째 회차의 시작일 (0 = 처음 날짜)
export function occurrenceDate(date, repeat, k) {
  if (!repeat || k === 0) return date
  if (repeat === 'week') return addDays(date, 7 * k)
  const [y, m, d] = date.split('-').map(Number)
  const months = m - 1 + (repeat === 'month' ? k : 12 * k)
  const year = y + Math.floor(months / 12)
  const month = months % 12
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
  return `${year}-${pad2(month + 1)}-${pad2(Math.min(d, last))}`
}

// 그날을 덮는 회차의 시작일. 없으면 ''
export function occurrenceOn(e, day) {
  const end = e.endDate || e.date
  if (!e.repeat) return e.date <= day && day <= end ? e.date : ''
  if (day < e.date) return ''
  const span = Math.max(0, daysBetween(e.date, end))
  const years = Number(day.slice(0, 4)) - Number(e.date.slice(0, 4))
  const near =
    e.repeat === 'week'
      ? Math.floor(daysBetween(e.date, day) / 7)
      : e.repeat === 'month'
        ? years * 12 + Number(day.slice(5, 7)) - Number(e.date.slice(5, 7))
        : years
  for (let k = near; k >= Math.max(0, near - 2); k--) {
    const start = occurrenceDate(e.date, e.repeat, k)
    if (e.repeatUntil && start > e.repeatUntil) continue
    if (start <= day && day <= addDays(start, span)) return start
  }
  return ''
}

// 화면에 보여 줄 때 쓰는 그 회차의 날짜 (저장·고치기에는 원래 일정을 쓴다)
export function viewOn(e, day) {
  const start = e.repeat ? occurrenceOn(e, day) : ''
  if (!start) return e
  return { ...e, date: start, endDate: addDays(start, Math.max(0, daysBetween(e.date, e.endDate || e.date))) }
}

// 그날에 걸친 일정 (여러 날·반복 일정 포함). 종일 먼저, 그다음 시간 순
export const eventsOn = (day, list) =>
  list
    .filter((e) => !!occurrenceOn(e, day))
    .sort(
      (a, b) =>
        Number(b.allDay) - Number(a.allDay) ||
        (a.time || '').localeCompare(b.time || '') ||
        a.title.localeCompare(b.title),
    )

// ── 웹앱 전용 보조 함수 ──

// 한국 시간 기준 오늘 (YYYY-MM-DD)
export const todayKST = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
export const ymdOf = (y, m, d) => `${y}-${pad2(m)}-${pad2(d)}`
export const weekdayOf = (ymd) => new Date(utc(ymd)).getUTCDay()
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()

// 한 번의 길이(일)가 이 값보다 짧아야 회차끼리 겹치지 않는다 (인트라넷과 동일)
export const REPEAT_SPAN_LIMIT = { week: 7, month: 28, year: 365 }
export const REPEAT_LABEL = { week: '매주', month: '매월', year: '매년' }

// 인트라넷 사본은 읽기 전용, 웹앱 자체 일정은 두 사용자가 모두 수정할 수 있다. 수정 불가 이유를 돌려준다
export const lockReason = (e) => (e.source === 'intranet' ? '인트라넷 일정은 인트라넷에서만 수정할 수 있습니다.' : '')

// 입력값 검사. 문제가 있으면 안내 문구를 돌려준다 (firestore.rules okEvent 와 같은 조건)
export function validate(f) {
  const title = (f.title || '').trim()
  if (!title) return '제목을 입력하십시오.'
  if (title.length > 100) return '제목은 100자 이하로 입력하십시오.'
  if (!f.date || !f.endDate) return '날짜를 입력하십시오.'
  if (f.endDate < f.date) return '종료일은 시작일 이후여야 합니다.'
  if (!f.allDay) {
    if (!f.time) return '시작 시각을 입력하십시오.'
    if (f.endTime && f.endDate === f.date && f.endTime <= f.time) return '종료 시각은 시작 시각보다 늦어야 합니다.'
  }
  if (f.repeat) {
    if (daysBetween(f.date, f.endDate) + 1 >= REPEAT_SPAN_LIMIT[f.repeat])
      return `${REPEAT_LABEL[f.repeat]} 반복 일정은 하루 길이가 ${REPEAT_SPAN_LIMIT[f.repeat] - 1}일 이하여야 합니다.`
    if (f.repeatUntil && f.repeatUntil < f.date) return '반복 종료일은 시작일 이후여야 합니다.'
  }
  return ''
}
