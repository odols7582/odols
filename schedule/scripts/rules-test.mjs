// firestore.rules 검증 (에뮬레이터 필요: npm run emulators → npm run seed → npm run test:rules)
import assert from 'node:assert/strict'
import { signUp, base, body, FS, PROJECT, todayKST } from './emu.mjs'

const login = async (email) => {
  const r = await fetch(`http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'test1234', returnSecureToken: true }),
  })
  const j = await r.json(); return { uid: j.localId, token: j.idToken }
}
const call = (token, method, path, o) =>
  fetch(`${base}/${path}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: o ? body(o) : undefined }).then((r) => r.status)

const [alice, bob, eve] = await Promise.all(['alice', 'bob', 'eve'].map((n) => login(`${n}@example.test`)))
const today = todayKST()
const ev = (uid, o = {}) => ({ title: '규칙 시험', date: today, endDate: today, allDay: false, time: '10:00', endTime: '', location: '', memo: '', repeat: '', repeatUntil: '', createdBy: uid, createdByName: '가칭', createdAt: new Date(), updatedAt: new Date(), ...o })
let n = 0
const check = (label, got, want) => { assert.equal(got, want, `${label}: 기대 ${want}, 실제 ${got}`); console.log(`✔ ${++n}. ${label}`) }

// 읽기
check('비로그인: events 읽기 거부', await call(null, 'GET', 'events'), 403)
check('미등록 계정(eve): events 읽기 거부', await call(eve.token, 'GET', 'events'), 403)
check('미등록 계정(eve): intranet 읽기 거부', await call(eve.token, 'GET', 'intranet'), 403)
check('미등록 계정(eve): members 읽기 거부', await call(eve.token, 'GET', `members/${alice.uid}`), 403)
check('등록 계정(alice): events 읽기', await call(alice.token, 'GET', 'events'), 200)
check('등록 계정(alice): intranet 읽기', await call(alice.token, 'GET', 'intranet'), 200)
check('등록 계정: 본인 members 문서 읽기', await call(alice.token, 'GET', `members/${alice.uid}`), 200)
check('등록 계정: 타인 members 문서 읽기 거부', await call(alice.token, 'GET', `members/${bob.uid}`), 403)

// 쓰기: intranet / members 는 클라이언트 쓰기 불가
check('intranet 사본 생성 거부', await call(alice.token, 'POST', 'intranet', ev(alice.uid)), 403)
check('intranet 사본 수정 거부', await call(alice.token, 'PATCH', 'intranet/ev_weekly', { title: '변조' }), 403)
check('intranet 사본 삭제 거부', await call(alice.token, 'DELETE', 'intranet/ev_weekly'), 403)
check('members 문서 생성 거부(스스로 등록 불가)', await call(eve.token, 'PATCH', `members/${eve.uid}`, { name: '침입' }), 403)

// events 생성
check('미등록 계정: events 생성 거부', await call(eve.token, 'POST', 'events', ev(eve.uid)), 403)
check('createdBy 위조 거부', await call(alice.token, 'POST', 'events', ev(bob.uid)), 403)
check('제목 없음 거부', await call(alice.token, 'POST', 'events', ev(alice.uid, { title: '' })), 403)
check('제목 101자 거부', await call(alice.token, 'POST', 'events', ev(alice.uid, { title: 'x'.repeat(101) })), 403)
check('종료일 < 시작일 거부', await call(alice.token, 'POST', 'events', ev(alice.uid, { endDate: '2000-01-01' })), 403)
check('날짜 형식 오류 거부', await call(alice.token, 'POST', 'events', ev(alice.uid, { date: '12/11/2026' })), 403)
check('repeat 값 오류 거부', await call(alice.token, 'POST', 'events', ev(alice.uid, { repeat: 'day' })), 403)
const created = await fetch(`${base}/events`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${alice.token}` }, body: body(ev(alice.uid)) })
check('정상 생성', created.status, 200)
const id = (await created.json()).name.split('/').pop()

// 두 사용자가 함께 관리: 상대방 일정도 수정·삭제 가능, createdBy 는 변경 불가
check('상대(bob)가 alice 일정 수정 가능', await call(bob.token, 'PATCH', `events/${id}?updateMask.fieldPaths=title`, { title: '공동 수정' }), 200)
check('createdBy 변경 거부', await call(bob.token, 'PATCH', `events/${id}?updateMask.fieldPaths=createdBy`, { createdBy: bob.uid }), 403)
check('미등록 계정: 삭제 거부', await call(eve.token, 'DELETE', `events/${id}`), 403)
check('상대(bob)가 alice 일정 삭제 가능', await call(bob.token, 'DELETE', `events/${id}`), 200)
console.log(`\n규칙 시험 ${n}건 통과`)
