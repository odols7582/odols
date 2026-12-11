import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './style.css'
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth'
import {
  doc, getDoc, collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore'
import { auth, db, configMissing, USE_EMULATOR } from './firebase.js'
import { logAccess, logLoginFail, logActivity } from './audit.js'
import {
  addDays, eventsOn, viewOn, todayKST, ymdOf, weekdayOf, daysInMonth, remindAtOf, lockReason, validate,
  REMIND_TIMED, REMIND_ALLDAY,
} from './logic.js'

const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const $app = document.getElementById('app')
const $modal = document.getElementById('modal')
const $toast = document.getElementById('toast')

const today = todayKST()
const state = {
  ready: false, user: null, profile: null,
  work: [], personal: [], loaded: { work: false, personal: false },
  y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)), selected: today,
  show: { 업무: true, 개인: true },
  online: navigator.onLine, loginError: '', loginEmail: '', loginBusy: false, dataError: '',
}
let unsubs = []

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const allEvents = () => [...state.work, ...state.personal].filter((e) => state.show[e.category])
const cls = (e) => (e.category === '업무' ? 'work' : 'personal')

function toast(msg, ms = 3200) {
  $toast.textContent = msg
  $toast.classList.add('on')
  clearTimeout(toast.t)
  toast.t = setTimeout(() => $toast.classList.remove('on'), ms)
}

// ── 데이터 ──
const normalize = (d) => {
  const x = d.data()
  return {
    id: d.id, title: x.title ?? '', category: x.category ?? '개인', date: x.date, endDate: x.endDate || x.date,
    allDay: !!x.allDay, time: x.time || '', endTime: x.endTime || '', location: x.location || '', memo: x.memo || '',
    ownerUid: x.ownerUid, ownerName: x.ownerName || '', remind: x.remind ?? -1, remindAt: x.remindAt ?? 0,
    repeat: x.repeat || '', repeatUntil: x.repeatUntil || '',
  }
}

function subscribe() {
  const uid = state.user.uid
  // 날짜 조건 없이 구독한다: date 는 첫 회차 시작일이라 범위 조건을 걸면 반복·여러 날 일정이 빠진다 (인트라넷과 동일).
  const queries = {
    work: query(collection(db, 'events'), where('category', '==', '업무')),
    personal: query(collection(db, 'events'), where('ownerUid', '==', uid), where('category', '==', '개인')),
  }
  unsubs = Object.entries(queries).map(([key, q]) =>
    onSnapshot(q,
      (snap) => {
        state[key] = snap.docs.map(normalize)
        state.loaded[key] = true
        state.dataError = ''
        render()
      },
      (err) => {
        console.error(key, err)
        state.dataError = err.code === 'permission-denied'
          ? '일정을 볼 권한이 없습니다. 인트라넷의 일정관리 메뉴 권한을 확인하십시오.'
          : '일정을 불러오지 못했습니다. 잠시 후 다시 시도하십시오.'
        render()
      }),
  )
}
const unsubscribe = () => { unsubs.forEach((u) => u()); unsubs = [] }

async function startSession(user) {
  const snap = await getDoc(doc(db, 'users', user.uid)).catch(() => null)
  const p = snap?.exists() ? snap.data() : null
  if (!p || p.active === false) {
    await signOut(auth)
    state.loginError = '인트라넷 직원 계정이 아니거나 사용이 중지된 계정입니다.'
    return
  }
  state.user = user
  state.profile = { name: p.name || user.email }
  state.loaded = { work: false, personal: false }
  subscribe()
}

// ── 화면 ──
function render() {
  if (configMissing.length) { $app.innerHTML = configScreen(); return }
  if (!state.ready) { $app.innerHTML = '<div class="center muted">불러오는 중…</div>'; return }
  $app.innerHTML = state.user ? mainScreen() : loginScreen()
}

const configScreen = () => `
  <div class="center"><div class="card narrow">
    <h1>설정이 필요합니다</h1>
    <p class="muted">Firebase 웹앱 설정값이 없습니다. <code>.env.example</code> 을 <code>.env.local</code> 로 복사해 값을 채우십시오.</p>
    <p class="muted small">누락: ${configMissing.map(esc).join(', ')}</p>
  </div></div>`

const loginScreen = () => `
  <div class="center"><form class="card narrow" id="login">
    <h1>일정관리</h1>
    <p class="muted">인트라넷 계정으로 로그인하십시오.</p>
    <label>이메일<input name="email" type="email" autocomplete="username" required value="${esc(state.loginEmail)}" ${state.loginEmail ? '' : 'autofocus'} /></label>
    <label>비밀번호<input name="password" type="password" autocomplete="current-password" required ${state.loginEmail ? 'autofocus' : ''} /></label>
    ${state.loginError ? `<p class="err" role="alert">${esc(state.loginError)}</p>` : ''}
    <button class="btn primary block" ${state.loginBusy ? 'disabled' : ''}>${state.loginBusy ? '로그인 중…' : '로그인'}</button>
    ${USE_EMULATOR ? '<p class="muted small">에뮬레이터 모드</p>' : ''}
  </form></div>`

function mainScreen() {
  const { y, m } = state
  const loading = !(state.loaded.work && state.loaded.personal) && !state.dataError
  return `
  <header class="top">
    <div class="nav">
      <button class="icon" data-act="prev" aria-label="이전 달">‹</button>
      <h1>${y}년 ${m}월</h1>
      <button class="icon" data-act="next" aria-label="다음 달">›</button>
      <button class="btn small" data-act="today">오늘</button>
    </div>
    <div class="who">
      ${state.online ? '' : '<span class="chip warn">오프라인</span>'}
      <span class="muted small">${esc(state.profile.name)}</span>
      <button class="btn small" data-act="logout">로그아웃</button>
    </div>
  </header>
  <div class="filters">
    <button class="filter work ${state.show.업무 ? 'on' : ''}" data-filter="업무" aria-pressed="${state.show.업무}"><i></i>업무</button>
    <button class="filter personal ${state.show.개인 ? 'on' : ''}" data-filter="개인" aria-pressed="${state.show.개인}"><i></i>개인</button>
    ${loading ? '<span class="muted small">동기화 중…</span>' : ''}
  </div>
  ${state.dataError ? `<p class="banner err" role="alert">${esc(state.dataError)}</p>` : ''}
  <main class="layout">
    ${monthGrid()}
    ${agenda()}
  </main>
  <button class="fab" data-act="new" aria-label="일정 추가">＋</button>`
}

function monthGrid() {
  const { y, m } = state
  const first = ymdOf(y, m, 1)
  const start = addDays(first, -weekdayOf(first))
  const rows = Math.ceil((weekdayOf(first) + daysInMonth(y, m)) / 7)
  const list = allEvents()
  let cells = ''
  for (let i = 0; i < rows * 7; i++) {
    const day = addDays(start, i)
    const dow = i % 7
    const evs = eventsOn(day, list)
    const chips = evs.slice(0, 3).map((e) => `<span class="ev ${cls(e)}">${esc(e.title)}</span>`).join('')
    const more = evs.length > 3 ? `<span class="more">+${evs.length - 3}</span>` : ''
    const out = day.slice(0, 7) !== first.slice(0, 7)
    cells += `<button class="cell ${out ? 'out' : ''} ${day === today ? 'today' : ''} ${day === state.selected ? 'sel' : ''} ${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}"
      data-day="${day}" aria-label="${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일, 일정 ${evs.length}건">
      <span class="num">${Number(day.slice(8))}</span>${chips}${more}</button>`
  }
  return `<section class="cal" aria-label="월간 달력">
    <div class="dow">${WEEK.map((w, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</span>`).join('')}</div>
    <div class="grid" style="--rows:${rows}">${cells}</div></section>`
}

function timeLabel(e) {
  if (e.date !== e.endDate) {
    const d = (s) => `${Number(s.slice(5, 7))}.${Number(s.slice(8))}`
    return `${d(e.date)} – ${d(e.endDate)}`
  }
  if (e.allDay) return '종일'
  return e.time + (e.endTime ? ` – ${e.endTime}` : '')
}

function agenda() {
  const day = state.selected
  const evs = eventsOn(day, allEvents())
  const [, mm, dd] = day.split('-').map(Number)
  const items = evs.map((raw) => {
    const e = viewOn(raw, day)
    return `<li><button class="item ${cls(e)}" data-id="${esc(e.id)}" data-day="${day}">
      <span class="bar"></span>
      <span class="t">${esc(timeLabel(e))}</span>
      <span class="body"><b>${esc(e.title)}</b>${e.location ? `<small>${esc(e.location)}</small>` : ''}</span>
      <span class="chip ${cls(e)}">${esc(e.category)}</span>
    </button></li>`
  }).join('')
  return `<section class="agenda" aria-label="선택한 날의 일정">
    <h2>${mm}월 ${dd}일 ${WEEK[weekdayOf(day)]}요일 ${day === today ? '<span class="chip">오늘</span>' : ''}</h2>
    ${items ? `<ul>${items}</ul>` : '<p class="muted empty">일정이 없습니다.</p>'}
  </section>`
}

// ── 모달 ──
const closeModal = () => { $modal.innerHTML = ''; document.body.classList.remove('lock') }
function openModal(html) {
  $modal.innerHTML = `<div class="backdrop" data-act="close"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`
  document.body.classList.add('lock')
  $modal.querySelector('input,select,button.btn')?.focus()
}

function openDetail(id, day) {
  const raw = [...state.work, ...state.personal].find((e) => e.id === id)
  if (!raw) return
  const e = viewOn(raw, day)
  const lock = lockReason(raw, state.user.uid)
  const remindText = raw.remind < 0 ? '없음' : (raw.allDay ? REMIND_ALLDAY : REMIND_TIMED).find(([v]) => v === raw.remind)?.[1] ?? `${raw.remind}분 전`
  const rep = { week: '매주', month: '매월', year: '매년' }[raw.repeat]
  openModal(`
    <div class="sheet-h"><span class="chip ${cls(e)}">${esc(e.category)}</span><button class="icon" data-act="close" aria-label="닫기">✕</button></div>
    <h2>${esc(e.title)}</h2>
    <dl>
      <dt>일시</dt><dd>${esc(e.date)}${e.endDate !== e.date ? ` ~ ${esc(e.endDate)}` : ''} · ${e.allDay ? '종일' : esc(e.time + (e.endTime ? ` – ${e.endTime}` : ''))}${rep ? ` · ${rep} 반복${raw.repeatUntil ? ` (${esc(raw.repeatUntil)}까지)` : ''}` : ''}</dd>
      ${e.location ? `<dt>장소</dt><dd>${esc(e.location)}</dd>` : ''}
      ${e.memo ? `<dt>메모</dt><dd class="pre">${esc(e.memo)}</dd>` : ''}
      <dt>알림</dt><dd>${esc(remindText)}</dd>
      ${e.ownerName ? `<dt>등록</dt><dd>${esc(e.ownerName)}</dd>` : ''}
    </dl>
    ${lock ? `<p class="muted small">${esc(lock)}</p>` : `
    <div class="actions">
      <button class="btn danger" data-act="delete" data-id="${esc(e.id)}">삭제</button>
      <button class="btn primary" data-act="edit" data-id="${esc(e.id)}">수정</button>
    </div>`}`)
}

function remindOptions(allDay, selected) {
  const opts = allDay ? REMIND_ALLDAY : REMIND_TIMED
  const val = opts.some(([v]) => v === selected) ? selected : -1
  return opts.map(([v, l]) => `<option value="${v}" ${v === val ? 'selected' : ''}>${l}</option>`).join('')
}

function openForm(id) {
  const ev = id ? state.personal.find((e) => e.id === id) : null
  const f = ev ?? { title: '', date: state.selected, endDate: state.selected, allDay: false, time: '09:00', endTime: '', location: '', memo: '', remind: -1 }
  openModal(`
    <form id="evform" data-id="${esc(id || '')}" novalidate>
      <div class="sheet-h"><h2>${ev ? '일정 수정' : '개인 일정 추가'}</h2><button type="button" class="icon" data-act="close" aria-label="닫기">✕</button></div>
      <label>제목<input name="title" maxlength="100" value="${esc(f.title)}" required /></label>
      <label class="check"><input name="allDay" type="checkbox" ${f.allDay ? 'checked' : ''} /> 종일</label>
      <div class="row">
        <label>시작일<input name="date" type="date" value="${esc(f.date)}" required /></label>
        <label class="t">시작 시각<input name="time" type="time" value="${esc(f.time)}" ${f.allDay ? 'disabled' : ''} /></label>
      </div>
      <div class="row">
        <label>종료일<input name="endDate" type="date" value="${esc(f.endDate)}" required /></label>
        <label class="t">종료 시각<input name="endTime" type="time" value="${esc(f.endTime)}" ${f.allDay ? 'disabled' : ''} /></label>
      </div>
      <label>장소<input name="location" value="${esc(f.location)}" /></label>
      <label>메모<textarea name="memo" rows="3">${esc(f.memo)}</textarea></label>
      <label>알림<select name="remind">${remindOptions(f.allDay, f.remind)}</select></label>
      <p class="err" id="formerr" role="alert"></p>
      <div class="actions">
        <button type="button" class="btn" data-act="close">취소</button>
        <button class="btn primary">${ev ? '저장' : '추가'}</button>
      </div>
    </form>`)
}

// ── 저장 / 삭제 ──
function readForm(form) {
  const v = new FormData(form)
  return {
    title: v.get('title') || '', allDay: form.allDay.checked, date: v.get('date') || '', endDate: v.get('endDate') || '',
    time: v.get('time') || '', endTime: v.get('endTime') || '', location: (v.get('location') || '').trim(),
    memo: (v.get('memo') || '').trim(), remind: Number(v.get('remind')),
  }
}

function saveEvent(form) {
  const f = readForm(form)
  const err = validate(f)
  if (err) { form.querySelector('#formerr').textContent = err; return }
  const id = form.dataset.id
  const fields = {
    title: f.title.trim(), date: f.date, endDate: f.endDate, allDay: f.allDay,
    time: f.allDay ? '' : f.time, endTime: f.allDay ? '' : f.endTime,
    location: f.location, memo: f.memo, remind: f.remind,
    remindAt: remindAtOf({ date: f.date, time: f.allDay ? '' : f.time, allDay: f.allDay, remind: f.remind }),
    updatedAt: serverTimestamp(),
  }
  closeModal()
  state.selected = f.date
  state.y = Number(f.date.slice(0, 4)); state.m = Number(f.date.slice(5, 7))
  render()

  // 오프라인이면 서버 응답이 오래 걸리므로 기다리지 않고 닫는다. 결과는 알림으로 알린다.
  if (id) {
    const old = state.personal.find((e) => e.id === id)
    // remindAt 이 바뀔 때만 notified 를 되돌린다 (서버가 보낸 알림 표시를 지우지 않기 위해)
    if (!old || old.remindAt !== fields.remindAt) fields.notified = false
    updateDoc(doc(db, 'events', id), fields)
      .then(() => logActivity('update', id, fields.title))
      .catch((e) => toast(failText('수정', e)))
  } else {
    addDoc(collection(db, 'events'), {
      ...fields, category: '개인', merchantId: '', merchantName: '',
      ownerUid: state.user.uid, ownerName: state.profile.name, createdBy: state.user.uid,
      notified: false, repeat: '', repeatUntil: '', repeatAt: 0, createdAt: serverTimestamp(),
    })
      .then((ref) => logActivity('create', ref.id, fields.title))
      .catch((e) => toast(failText('등록', e)))
  }
}

const failText = (what, e) =>
  e?.code === 'permission-denied' ? `${what}할 권한이 없습니다.` : `${what}하지 못했습니다. 연결을 확인하십시오.`

function removeEvent(id) {
  const e = state.personal.find((x) => x.id === id)
  if (!e || lockReason(e, state.user.uid)) return
  if (!confirm(`"${e.title}" 일정을 삭제하시겠습니까?`)) return
  closeModal()
  deleteDoc(doc(db, 'events', id))
    .then(() => logActivity('delete', id, e.title))
    .catch((err) => toast(failText('삭제', err)))
}

// ── 이벤트 ──
function shiftMonth(d) {
  let m = state.m + d, y = state.y
  if (m < 1) { m = 12; y-- } else if (m > 12) { m = 1; y++ }
  state.y = y; state.m = m
  state.selected = today.slice(0, 7) === `${y}-${String(m).padStart(2, '0')}` ? today : ymdOf(y, m, 1)
}

document.addEventListener('click', (ev) => {
  const t = ev.target.closest('[data-act],[data-day],[data-id],[data-filter]')
  if (!t) return
  if (t.dataset.act === 'close') { if (ev.target === t || t.tagName === 'BUTTON') closeModal(); return }
  if (t.dataset.filter) { state.show[t.dataset.filter] = !state.show[t.dataset.filter]; render(); return }
  switch (t.dataset.act) {
    case 'prev': shiftMonth(-1); return render()
    case 'next': shiftMonth(1); return render()
    case 'today': state.y = Number(today.slice(0, 4)); state.m = Number(today.slice(5, 7)); state.selected = today; return render()
    case 'new': return openForm()
    case 'edit': return openForm(t.dataset.id)
    case 'delete': return removeEvent(t.dataset.id)
    case 'logout': // 로그아웃하면 인증이 사라져 기록이 실패하므로 전송을 (최대 1.5초) 기다린다
      return Promise.race([logAccess('logout'), new Promise((r) => setTimeout(r, 1500))]).then(() => signOut(auth))
  }
  if (t.classList.contains('item')) return openDetail(t.dataset.id, t.dataset.day)
  if (t.classList.contains('cell')) {
    state.selected = t.dataset.day
    const [y, m] = t.dataset.day.split('-').map(Number)
    state.y = y; state.m = m
    render()
  }
})

document.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  if (ev.target.id === 'evform') return saveEvent(ev.target)
  if (ev.target.id === 'login') {
    const v = new FormData(ev.target)
    state.loginBusy = true; state.loginError = ''; render()
    const email = String(v.get('email')).trim()
    state.loginEmail = email
    try {
      await signInWithEmailAndPassword(auth, email, String(v.get('password')))
      logAccess('login')
      state.loginEmail = '' // 공용 PC 를 위해 로그아웃 후에는 이메일을 남기지 않는다
    } catch (e) {
      logLoginFail(email, String(e.code || 'unknown'))
      state.loginError = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(e.code)
        ? '이메일 또는 비밀번호가 올바르지 않습니다.'
        : e.code === 'auth/too-many-requests' ? '시도 횟수가 많습니다. 잠시 후 다시 시도하십시오.'
        : e.code === 'auth/user-disabled' ? '사용이 중지된 계정입니다.' : '로그인하지 못했습니다. 연결을 확인하십시오.'
    }
    state.loginBusy = false; render()
  }
})

// 종일 토글: 시각 입력과 알림 선택지 갱신
document.addEventListener('change', (ev) => {
  const form = ev.target.closest('#evform')
  if (!form || ev.target.name !== 'allDay') return
  const all = form.allDay.checked
  form.time.disabled = form.endTime.disabled = all
  form.remind.innerHTML = remindOptions(all, Number(form.remind.value))
})
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && $modal.firstChild) closeModal() })
addEventListener('online', () => { state.online = true; render() })
addEventListener('offline', () => { state.online = false; render() })

// ── 시작 ──
if (!configMissing.length) {
  onAuthStateChanged(auth, async (user) => {
    unsubscribe(); closeModal()
    state.user = null; state.profile = null; state.work = []; state.personal = []; state.dataError = ''
    if (user) await startSession(user)
    state.ready = true
    render()
  })
} else {
  state.ready = true
  render()
}
render()
