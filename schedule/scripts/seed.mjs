// 로컬 에뮬레이터 시험 데이터 (운영과 무관). 사용: npm run emulators → npm run seed
// 이름·제목은 모두 가칭입니다.
const AUTH = 'http://127.0.0.1:9099', FS = 'http://127.0.0.1:8080', PROJECT = 'demo-eeumdot'
const base = `${FS}/v1/projects/${PROJECT}/databases/(default)/documents`
const H = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' } // 에뮬레이터에서 규칙 우회

const val = (v) =>
  typeof v === 'string' ? { stringValue: v }
  : typeof v === 'boolean' ? { booleanValue: v }
  : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === 'number' ? { doubleValue: v }
  : v instanceof Date ? { timestampValue: v.toISOString() }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } }
const body = (o) => JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, x]) => [k, val(x)])) })

async function signUp(email, password) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const j = await r.json()
  if (!j.localId) throw new Error(`signUp 실패: ${JSON.stringify(j)}`)
  return j.localId
}
const put = (path, o) => fetch(`${base}/${path}`, { method: 'PATCH', headers: H, body: body(o) }).then((r) => r.ok || Promise.reject(new Error(r.status)))

const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
const add = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

const alice = await signUp('alice@example.test', 'test1234')
const bob = await signUp('bob@example.test', 'test1234')
const eve = await signUp('eve@example.test', 'test1234') // 비활성 직원
await put(`users/${alice}`, { name: '김가칭', email: 'alice@example.test', role: 'sales', active: true })
await put(`users/${bob}`, { name: '이가칭', email: 'bob@example.test', role: 'sales', active: true })
await put(`users/${eve}`, { name: '박가칭', email: 'eve@example.test', role: 'sales', active: false })

const ev = (o) => ({
  title: '', category: '개인', date: today, endDate: today, allDay: false, time: '10:00', endTime: '', location: '', memo: '',
  merchantId: '', merchantName: '', ownerUid: alice, ownerName: '김가칭', remind: -1, remindAt: 0, notified: false,
  repeat: '', repeatUntil: '', repeatAt: 0, createdBy: alice, createdAt: new Date(), updatedAt: new Date(), ...o,
})
const events = [
  ev({ title: '주간 회의', category: '업무', ownerUid: bob, ownerName: '이가칭', createdBy: bob, time: '09:30', endTime: '10:30', location: '3층 회의실', repeat: 'week', date: add(today, -14), endDate: add(today, -14) }),
  ev({ title: '거래처 방문(가칭 A상사)', category: '업무', ownerUid: bob, ownerName: '이가칭', createdBy: bob, time: '14:00', endTime: '15:30', date: add(today, 1), endDate: add(today, 1) }),
  ev({ title: '전사 워크숍', category: '업무', ownerUid: bob, ownerName: '이가칭', createdBy: bob, allDay: true, time: '', date: add(today, 2), endDate: add(today, 4) }),
  ev({ title: '치과 예약', time: '18:30', endTime: '19:30', location: '가칭치과', remind: 30, remindAt: Date.parse(`${today}T18:00:00+09:00`) }),
  ev({ title: '월간 마감 점검', repeat: 'month', date: add(today, -40), endDate: add(today, -40) }),
  ev({ title: '[메모] 가칭 B거래처 통화', time: '16:00', date: add(today, 1), endDate: add(today, 1) }),
  ev({ title: '이가칭의 개인 일정(보이면 안 됨)', ownerUid: bob, ownerName: '이가칭', createdBy: bob, time: '11:00' }),
]
for (const e of events) {
  const r = await fetch(`${base}/events`, { method: 'POST', headers: H, body: body(e) })
  if (!r.ok) throw new Error(`events 시드 실패 ${r.status}`)
}
console.log('시드 완료: alice@example.test / bob@example.test / eve@example.test(비활성), 비밀번호 test1234')
