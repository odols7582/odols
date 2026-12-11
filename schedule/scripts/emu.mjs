// 에뮬레이터용 REST 도우미 (시드·규칙 시험 공용). 운영과 무관합니다.
export const AUTH = 'http://127.0.0.1:9099', FS = 'http://127.0.0.1:8080', PROJECT = 'demo-schedule'
export const base = `${FS}/v1/projects/${PROJECT}/databases/(default)/documents`
export const OWNER = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' } // 에뮬레이터에서 규칙 우회

export const val = (v) =>
  typeof v === 'string' ? { stringValue: v }
  : typeof v === 'boolean' ? { booleanValue: v }
  : Number.isInteger(v) ? { integerValue: String(v) }
  : v instanceof Date ? { timestampValue: v.toISOString() }
  : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, val(x)])) } }
export const body = (o) => JSON.stringify({ fields: Object.fromEntries(Object.entries(o).map(([k, x]) => [k, val(x)])) })

export async function signUp(email, password) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  })
  const j = await r.json()
  if (!j.localId) throw new Error(`signUp 실패: ${JSON.stringify(j)}`)
  return { uid: j.localId, token: j.idToken }
}
// 관리자 권한으로 문서 만들기/덮어쓰기 (id 를 주면 PATCH, 없으면 POST)
export async function adminPut(col, o, id) {
  const r = await fetch(`${base}/${col}${id ? `/${id}` : ''}`, { method: id ? 'PATCH' : 'POST', headers: OWNER, body: body(o) })
  if (!r.ok) throw new Error(`${col} 쓰기 실패 ${r.status} ${await r.text()}`)
  return (await r.json()).name.split('/').pop()
}
export const todayKST = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
export const add = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
