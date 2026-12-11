// 인트라넷 접속·작업 기록 함수(onCall, asia-northeast3) 호출. 실패해도 일정 기능에는 영향이 없다.
// 형식은 인트라넷 회신(2026-12-11)으로 확정됨. 형식이 틀리면 서버가 invalid-argument 로 거부하고 아무것도 기록하지 않는다.
//
// 켜짐 여부 (VITE_ENABLE_AUDIT): 운영 기본 켜짐 / 'false' 로 끔 / 에뮬레이터는 기본 꺼짐('force' 로 강제)
import { httpsCallable } from 'firebase/functions'
import { functions, USE_EMULATOR } from './firebase.js'

const flag = import.meta.env.VITE_ENABLE_AUDIT
const enabled = flag === 'force' || (flag !== 'false' && !USE_EMULATOR)

// 항상 resolve 하는 Promise 를 돌려준다 (로그아웃 직전 호출을 기다릴 수 있게)
const call = (name, data) => {
  if (!enabled || !functions) return Promise.resolve()
  return httpsCallable(functions, name)(data).then(() => {}, (e) => console.warn(`[audit] ${name} 실패`, e?.code || e))
}

// 관리자 화면 사유 칸에 보여 인트라넷 접속과 구별된다 (출처 칸은 따로 없음)
const ACCESS_REASON = '일정관리 웹앱'

// 접속 기록. kind: 'login' | 'logout'. logout 은 signOut 전에 호출해야 한다 (뒤에 호출하면 unauthenticated 로 기록 안 됨)
export const logAccess = (kind) => call('logAccess', { kind, reason: ACCESS_REASON })

// 로그인 실패 기록 (로그인 전이라 인증 없이 호출. 서버가 IP 당 1분 20회로 제한)
export const logLoginFail = (email, code) => call('logAccess', { kind: 'login-fail', email, reason: code })

// 작업 기록. action: 'create' | 'update' | 'delete' (영문만). Firestore 쓰기가 끝난 뒤, 한 동작에 한 번만 호출한다.
// 등록·수정은 서버가 문서 제목을 직접 읽고, 삭제일 때만 보낸 label 을 쓴다. fields(바뀐 칸 이름, 최대 20개)는 생략 가능.
export const logActivity = (action, id, label, fields) =>
  call('logActivity', { action, path: 'events', id, label, ...(fields ? { fields } : {}) })
