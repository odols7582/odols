// 인트라넷 작업 기록 함수(onCall, asia-northeast3) 호출. 실패해도 일정 기능에는 영향이 없다.
// 요청 형식은 인트라넷 회신의 한 줄 설명만 있어 확인이 필요하므로 기본은 꺼져 있다 (VITE_ENABLE_AUDIT=true 로 켠다).
import { httpsCallable } from 'firebase/functions'
import { functions } from './firebase.js'

const enabled = import.meta.env.VITE_ENABLE_AUDIT === 'true'
const call = (name, data) => {
  if (!enabled || !functions) return
  httpsCallable(functions, name)(data).catch((e) => console.warn(`[audit] ${name} 실패`, e?.code || e))
}

export const logAccess = (action) => call('logAccess', { action }) // 'login' | 'logout' — 형식 확인 필요
// action: 'create' | 'update' | 'delete' — 값 확인 필요
export const logActivity = (action, id, label, fields) =>
  call('logActivity', { action, path: 'events', id, label, ...(fields ? { fields } : {}) })
