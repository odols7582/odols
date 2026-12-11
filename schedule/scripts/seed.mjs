// 로컬 에뮬레이터 시험 데이터 (운영과 무관). 사용: npm run emulators → npm run seed
// 이름·제목은 모두 가칭입니다.
import { signUp, adminPut, todayKST, add } from './emu.mjs'

const today = todayKST()
const alice = await signUp('alice@example.test', 'test1234') // 사용자 1 (인트라넷 직원 역할)
const bob = await signUp('bob@example.test', 'test1234')     // 사용자 2
await signUp('eve@example.test', 'test1234')                 // 사용 등록되지 않은 계정 (members 문서 없음)
await adminPut('members', { name: '김가칭' }, alice.uid)
await adminPut('members', { name: '이가칭' }, bob.uid)

const mine = (o) => ({
  title: '', date: today, endDate: today, allDay: false, time: '10:00', endTime: '', location: '', memo: '',
  repeat: '', repeatUntil: '', createdBy: alice.uid, createdByName: '김가칭', createdAt: new Date(), updatedAt: new Date(), ...o,
})
await adminPut('events', mine({ title: '저녁 약속', time: '19:00', endTime: '21:00', location: '가칭식당' }))
await adminPut('events', mine({ title: '주말 장보기', createdBy: bob.uid, createdByName: '이가칭', allDay: true, time: '', date: add(today, 1), endDate: add(today, 1) }))
await adminPut('events', mine({ title: '가족 여행', allDay: true, time: '', date: add(today, 3), endDate: add(today, 5) }))
await adminPut('events', mine({ title: '월세 이체', allDay: true, time: '', date: add(today, -20), endDate: add(today, -20), repeat: 'month' }))

// 인트라넷이 보내 주는 읽기 전용 사본 (서버가 Admin 권한으로 씀). 허용 필드만 포함
const mirror = (o) => ({
  title: '', category: '업무', date: today, endDate: today, allDay: false, time: '10:00', endTime: '', location: '',
  repeat: '', repeatUntil: '', syncedAt: new Date(), ...o,
})
await adminPut('intranet', mirror({ title: '주간 회의', time: '09:30', endTime: '10:30', location: '3층 회의실', repeat: 'week', date: add(today, -14), endDate: add(today, -14) }), 'ev_weekly')
await adminPut('intranet', mirror({ title: '거래처 방문', time: '14:00', endTime: '15:30', date: add(today, 1), endDate: add(today, 1), location: '외부' }), 'ev_visit')
await adminPut('intranet', mirror({ title: '전사 워크숍', allDay: true, time: '', date: add(today, 2), endDate: add(today, 4) }), 'ev_workshop')
await adminPut('intranet', mirror({ title: '치과 예약', category: '개인', time: '18:30', endTime: '19:30', location: '가칭치과' }), 'ev_dentist')
console.log('시드 완료: alice@example.test(김가칭) / bob@example.test(이가칭) / eve@example.test(미등록), 비밀번호 test1234')
