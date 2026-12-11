// 인트라넷 작업 기록 함수(onCall, asia-northeast3) 호출. 실패해도 일정 기능에는 영향이 없다.
// 요청 형식은 인트라넷 회신의 한 줄 설명만 있어 확인이 필요하므로 기본은 꺼져 있다 (VITE_ENABLE_AUDIT=true 로 켠다).
import { httpsCallable } from 'firebase/functions'
import { functions } from './firebase.js'

const enabled = import.meta.env.VITE_ENABLE_AUDIT === 'true'
// 항상 resolve 하는 Promise 를 돌려준다 (로그아웃 직전 호출을 기다릴 수 있게)
const call = (name, data) => {
  if (!enabled || !functions) return Promise.resolve()
  return httpsCallable(functions, name)(data).then(() => {}, (e) => console.warn(`[audit] ${name} 실패`, e?.code || e))
}

// 인트라넷 회신: 접속 기록의 login/logout 에는 reason 을 넣는다. 관리자 화면의 사유 칸에 보여 인트라넷 접속과 구별된다.
// (출처 칸은 따로 없음.) 로그인/로그아웃을 가리키는 필드명(action)은 확인 필요.
const ACCESS_REASON = '일정관리 웹앱'
export const logAccess = (action) => call('logAccess', { action, reason: ACCESS_REASON }) // 'login' | 'logout'
// 작업 기록은 인트라넷과 구별하지 않는다(회신). action 값(create/update/delete)은 확인 필요.
export const logActivity = (action, id, label, fields) =>
  call('logActivity', { action, path: 'events', id, label, ...(fields ? { fields } : {}) })
