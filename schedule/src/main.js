import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import './style.css'
import {
  signInWithEmailAndPassword, onAuthStateChanged, signOut, EmailAuthProvider, reauthenticateWithCredential, updatePassword,
} from 'firebase/auth'
import {
  doc, getDoc, collection, onSnapshot, addDoc, updateDoc, deleteDoc, serverTimestamp,
} from 'firebase/firestore'
import { auth, db, configMissing, USE_EMULATOR } from './firebase.js'
import {
  addDays, eventsOn, viewOn, todayKST, ymdOf, weekdayOf, daysInMonth, lockReason, validate, REPEAT_LABEL,
} from './logic.js'

const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const $app = document.getElementById('app')
const $modal = document.getElementById('modal')
const $toast = document.getElementById('toast')

const today = todayKST()
const state = {
  ready: false, user: null, profile: null,
  intranet: [], mine: [], loaded: { intranet: false, mine: false },
  y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)), selected: today,
  show: { intranet: true, app: true },
  online: navigator.onLine, menu: false, loginError: '', loginEmail: '', loginBusy: false, dataError: '',
}
let unsubs = []

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
// 인트라넷 사본(source 'intranet')과 웹앱 자체 일정(source 'app')을 한 목록으로 다룬다
const allEvents = () => [...state.intranet, ...state.mine].filter((e) => state.show[e.source])
const find = (key) => allEvents().find((e) => e.key === key) ?? [...state.intranet, ...state.mine].find((e) => e.key === key)

function toast(msg, ms = 3200) {
  $toast.textContent = msg
  $toast.classList.add('on')
  clearTimeout(toast.t)
  toast.t = setTimeout(() => $toast.classList.remove('on'), ms)
}

// ── 데이터 ──
const normalize = (d, source) => {
  const x = d.data()
  return {
    key: `${source}:${d.id}`, id: d.id, source, title: x.title ?? '', category: x.category || '',
    date: x.date, endDate: x.endDate || x.date, allDay: !!x.allDay, time: x.time || '', endTime: x.endTime || '',
    location: x.location || '', memo: x.memo || '', createdBy: x.createdBy || '', createdByName: x.createdByName || '',
    repeat: x.repeat || '', repeatUntil: x.repeatUntil || '',
  }
}

function subscribe() {
  // 두 컬렉션 모두 작다(사용자 2명). 날짜 조건 없이 구독해 반복·여러 날 일정이 빠지지 않게 한다.
  const sources = { intranet: 'intranet', mine: 'events' }
  unsubs = Object.entries(sources).map(([key, name]) =>
    onSnapshot(collection(db, name),
      (snap) => {
        state[key] = snap.docs.map((d) => normalize(d, key === 'intranet' ? 'intranet' : 'app'))
        state.loaded[key] = true
        state.dataError = ''
        render()
      },
      (err) => {
        console.error(name, err)
        state.dataError = err.code === 'permission-denied'
          ? '일정을 볼 권한이 없습니다. 사용 등록된 계정인지 확인하십시오.'
          : '일정을 불러오지 못했습니다. 잠시 후 다시 시도하십시오.'
        render()
      }),
  )
}
const unsubscribe = () => { unsubs.forEach((u) => u()); unsubs = [] }

async function startSession(user) {
  // members/{uid} 는 사용 허용 목록이다. 문서가 없으면 로그인해도 데이터에 접근할 수 없다.
  const snap = await getDoc(doc(db, 'members', user.uid)).catch(() => null)
  if (!snap?.exists()) {
    await signOut(auth)
    state.loginError = '사용 등록되지 않은 계정입니다.'
    return
  }
  state.user = user
  state.profile = { name: snap.data().name || user.email }
  state.loaded = { intranet: false, mine: false }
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

const ICON = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>`
const brand = () => `<span class="brand"><span class="logo">${ICON}</span><b>일정관리</b></span>`

const loginScreen = () => `
  <div class="center"><form class="card narrow" id="login">
    <div class="login-brand">${brand()}</div>
    <p class="muted">등록된 계정으로 로그인하십시오.</p>
    <label>이메일<input name="email" type="email" autocomplete="username" required value="${esc(state.loginEmail)}" ${state.loginEmail ? '' : 'autofocus'} /></label>
    <label>비밀번호<input name="password" type="password" autocomplete="current-password" required ${state.loginEmail ? 'autofocus' : ''} /></label>
    ${state.loginError ? `<p class="err" role="alert">${esc(state.loginError)}</p>` : ''}
    <button class="btn primary block" ${state.loginBusy ? 'disabled' : ''}>${state.loginBusy ? '로그인 중…' : '로그인'}</button>
    ${USE_EMULATOR ? '<p class="muted small">에뮬레이터 모드</p>' : ''}
  </form></div>`

function mainScreen() {
  const { y, m } = state
  const loading = !(state.loaded.intranet && state.loaded.mine) && !state.dataError
  const initial = esc([...(state.profile.name || '?')][0])
  const filterBtn = (key, label) =>
    `<button class="filter ${key} ${state.show[key] ? 'on' : ''}" data-filter="${key}" aria-pressed="${state.show[key]}"><i></i>${label}</button>`
  return `
  <div class="shell">
    <header class="topbar">
      ${brand()}
      <div class="topright">
        ${state.online ? '' : '<span class="chip warn">오프라인</span>'}
        ${loading ? '<span class="muted small sync">동기화 중…</span>' : ''}
        <div class="menu-wrap">
          <button class="avatar" data-act="menu" aria-haspopup="menu" aria-expanded="${state.menu}" aria-label="${esc(state.profile.name)} 메뉴">${initial}</button>
          ${state.menu ? `<div class="menu" role="menu">
            <div class="menu-name">${esc(state.profile.name)}</div>
            <button role="menuitem" data-act="password">비밀번호 변경</button>
            <button role="menuitem" data-act="logout">로그아웃</button>
          </div>` : ''}
        </div>
      </div>
    </header>
    <div class="content">
      <aside class="side" aria-label="사이드바">
        <button class="write" data-act="new">＋ 일정쓰기</button>
        ${miniCal()}
        <div class="side-h">내 캘린더</div>
        <button class="check-row intranet ${state.show.intranet ? 'on' : ''}" data-filter="intranet" aria-pressed="${state.show.intranet}"><i></i>인트라넷</button>
        <button class="check-row app ${state.show.app ? 'on' : ''}" data-filter="app" aria-pressed="${state.show.app}"><i></i>우리 일정</button>
      </aside>
      <section class="main">
        <div class="toolbar">
          <button class="btn today" data-act="today">오늘</button>
          <button class="icon" data-act="prev" aria-label="이전 달">‹</button>
          <button class="icon" data-act="next" aria-label="다음 달">›</button>
          <h1>${y}년 ${m}월</h1>
        </div>
        <div class="filters">${filterBtn('intranet', '인트라넷')}${filterBtn('app', '우리 일정')}</div>
        ${state.dataError ? `<p class="banner err" role="alert">${esc(state.dataError)}</p>` : ''}
        ${monthGrid()}
      </section>
      ${agenda()}
    </div>
    <button class="fab" data-act="new" aria-label="일정 추가">＋</button>
  </div>`
}

// 좌측 미니 달력 (큰 화면에서만 보임). 일정이 있는 날은 점으로 표시
function miniCal() {
  const { y, m } = state
  const first = ymdOf(y, m, 1)
  const start = addDays(first, -weekdayOf(first))
  const rows = Math.ceil((weekdayOf(first) + daysInMonth(y, m)) / 7)
  const list = allEvents()
  let cells = ''
  for (let i = 0; i < rows * 7; i++) {
    const day = addDays(start, i)
    const dow = i % 7
    const has = eventsOn(day, list).length > 0
    cells += `<button class="mday ${day.slice(0, 7) !== first.slice(0, 7) ? 'out' : ''} ${day === today ? 'today' : ''} ${day === state.selected ? 'sel' : ''} ${dow === 0 ? 'sun' : dow === 6 ? 'sat' : ''}"
      data-day="${day}" aria-label="${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일">${Number(day.slice(8))}${has ? '<i></i>' : ''}</button>`
  }
  return `<div class="mini" aria-label="미니 달력">
    <div class="mini-h"><button class="icon" data-act="prev" aria-label="이전 달">‹</button><b>${y}.${String(m).padStart(2, '0')}</b><button class="icon" data-act="next" aria-label="다음 달">›</button></div>
    <div class="mini-dow">${WEEK.map((w, i) => `<span class="${i === 0 ? 'sun' : i === 6 ? 'sat' : ''}">${w}</span>`).join('')}</div>
    <div class="mini-grid">${cells}</div></div>`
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
    // 종일·여러 날 일정은 색 막대, 시간 일정은 점 + 제목 (달력 앱의 일반적인 표시)
    const chips = evs.slice(0, 4).map((e) => (e.allDay || e.date !== e.endDate)
      ? `<span class="ev bar ${e.source}">${esc(e.title)}</span>`
      : `<span class="ev dot ${e.source}"><i></i>${esc(e.title)}</span>`).join('')
    const more = evs.length > 4 ? `<span class="more">+${evs.length - 4}</span>` : ''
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

const sourceLabel = (e) => (e.source === 'intranet' ? (e.category ? `인트라넷 ${e.category}` : '인트라넷') : '우리')

function agenda() {
  const day = state.selected
  const evs = eventsOn(day, allEvents())
  const [, mm, dd] = day.split('-').map(Number)
  const items = evs.map((raw) => {
    const e = viewOn(raw, day)
    return `<li><button class="item ${e.source}" data-key="${esc(e.key)}" data-day="${day}">
      <span class="bar"></span>
      <span class="t">${esc(timeLabel(e))}</span>
      <span class="body"><b>${esc(e.title)}</b>${e.location ? `<small>${esc(e.location)}</small>` : ''}</span>
      <span class="chip ${e.source}">${esc(sourceLabel(e))}</span>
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

function openDetail(key, day) {
  const raw = find(key)
  if (!raw) return
  const e = viewOn(raw, day)
  const lock = lockReason(raw)
  const rep = REPEAT_LABEL[raw.repeat]
  openModal(`
    <div class="sheet-h"><span class="chip ${e.source}">${esc(sourceLabel(e))}</span><button class="icon" data-act="close" aria-label="닫기">✕</button></div>
    <h2>${esc(e.title)}</h2>
    <dl>
      <dt>일시</dt><dd>${esc(e.date)}${e.endDate !== e.date ? ` ~ ${esc(e.endDate)}` : ''} · ${e.allDay ? '종일' : esc(e.time + (e.endTime ? ` – ${e.endTime}` : ''))}${rep ? ` · ${rep} 반복${raw.repeatUntil ? ` (${esc(raw.repeatUntil)}까지)` : ''}` : ''}</dd>
      ${e.location ? `<dt>장소</dt><dd>${esc(e.location)}</dd>` : ''}
      ${e.memo ? `<dt>메모</dt><dd class="pre">${esc(e.memo)}</dd>` : ''}
      ${e.createdByName ? `<dt>등록</dt><dd>${esc(e.createdByName)}</dd>` : ''}
    </dl>
    ${lock ? `<p class="muted small">${esc(lock)}</p>` : `
    <div class="actions">
      <button class="btn danger" data-act="delete" data-key="${esc(e.key)}">삭제</button>
      <button class="btn primary" data-act="edit" data-key="${esc(e.key)}">수정</button>
    </div>`}`)
}

function openForm(key) {
  const ev = key ? state.mine.find((e) => e.key === key) : null
  const f = ev ?? { title: '', date: state.selected, endDate: state.selected, allDay: false, time: '09:00', endTime: '', location: '', memo: '', repeat: '', repeatUntil: '' }
  openModal(`
    <form id="evform" data-id="${esc(ev?.id || '')}" novalidate>
      <div class="sheet-h"><h2>${ev ? '일정 수정' : '일정 추가'}</h2><button type="button" class="icon" data-act="close" aria-label="닫기">✕</button></div>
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
      <div class="row">
        <label>반복<select name="repeat">
          ${[['', '없음'], ['week', '매주'], ['month', '매월'], ['year', '매년']].map(([v, l]) => `<option value="${v}" ${v === f.repeat ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label>
        <label class="t">반복 종료일<input name="repeatUntil" type="date" value="${esc(f.repeatUntil)}" ${f.repeat ? '' : 'disabled'} /></label>
      </div>
      <label>장소<input name="location" value="${esc(f.location)}" /></label>
      <label>메모<textarea name="memo" rows="3">${esc(f.memo)}</textarea></label>
      <p class="err" id="formerr" role="alert"></p>
      <div class="actions">
        <button type="button" class="btn" data-act="close">취소</button>
        <button class="btn primary">${ev ? '저장' : '추가'}</button>
      </div>
    </form>`)
}

function openPasswordForm() {
  openModal(`
    <form id="pwform" novalidate>
      <div class="sheet-h"><h2>비밀번호 변경</h2><button type="button" class="icon" data-act="close" aria-label="닫기">✕</button></div>
      <input type="email" name="username" autocomplete="username" value="${esc(state.user.email)}" readonly hidden />
      <label>현재 비밀번호<input name="current" type="password" autocomplete="current-password" required /></label>
      <label>새 비밀번호 (8자 이상)<input name="next" type="password" autocomplete="new-password" required minlength="8" /></label>
      <label>새 비밀번호 확인<input name="confirm" type="password" autocomplete="new-password" required /></label>
      <p class="err" id="formerr" role="alert"></p>
      <div class="actions">
        <button type="button" class="btn" data-act="close">취소</button>
        <button class="btn primary">변경</button>
      </div>
    </form>`)
}

async function changePassword(form) {
  const err = (m) => { form.querySelector('#formerr').textContent = m }
  const { current, next, confirm: again } = Object.fromEntries(new FormData(form))
  if (!current) return err('현재 비밀번호를 입력하십시오.')
  if (String(next).length < 8) return err('새 비밀번호는 8자 이상이어야 합니다.')
  if (next !== again) return err('새 비밀번호 확인이 일치하지 않습니다.')
  if (next === current) return err('현재 비밀번호와 다른 비밀번호를 입력하십시오.')
  const btn = form.querySelector('button.primary')
  btn.disabled = true
  try {
    // 변경 전에 현재 비밀번호로 다시 인증한다 (오래된 로그인으로는 변경할 수 없음)
    await reauthenticateWithCredential(state.user, EmailAuthProvider.credential(state.user.email, String(current)))
    await updatePassword(state.user, String(next))
    closeModal()
    toast('비밀번호를 변경했습니다.')
  } catch (e) {
    btn.disabled = false
    err(['auth/invalid-credential', 'auth/wrong-password'].includes(e.code) ? '현재 비밀번호가 올바르지 않습니다.'
      : e.code === 'auth/weak-password' ? '더 안전한 비밀번호를 입력하십시오.'
      : e.code === 'auth/too-many-requests' ? '시도 횟수가 많습니다. 잠시 후 다시 시도하십시오.'
      : '비밀번호를 변경하지 못했습니다. 연결을 확인하십시오.')
  }
}

// ── 저장 / 삭제 ──
function readForm(form) {
  const v = new FormData(form)
  const repeat = v.get('repeat') || ''
  return {
    title: v.get('title') || '', allDay: form.allDay.checked, date: v.get('date') || '', endDate: v.get('endDate') || '',
    time: v.get('time') || '', endTime: v.get('endTime') || '', location: (v.get('location') || '').trim(),
    memo: (v.get('memo') || '').trim(), repeat, repeatUntil: repeat ? v.get('repeatUntil') || '' : '',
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
    location: f.location, memo: f.memo, repeat: f.repeat, repeatUntil: f.repeatUntil,
    updatedAt: serverTimestamp(),
  }
  closeModal()
  state.selected = f.date
  state.y = Number(f.date.slice(0, 4)); state.m = Number(f.date.slice(5, 7))
  render()

  // 오프라인이면 서버 응답이 오래 걸리므로 기다리지 않고 닫는다. 실패는 알림으로 알린다.
  const write = id
    ? updateDoc(doc(db, 'events', id), fields)
    : addDoc(collection(db, 'events'), {
        ...fields, createdBy: state.user.uid, createdByName: state.profile.name, createdAt: serverTimestamp(),
      })
  write.catch((e) => toast(failText(id ? '수정' : '등록', e)))
}

const failText = (what, e) =>
  e?.code === 'permission-denied' ? `${what}할 권한이 없습니다.` : `${what}하지 못했습니다. 연결을 확인하십시오.`

function removeEvent(key) {
  const e = state.mine.find((x) => x.key === key)
  if (!e) return
  if (!confirm(`"${e.title}" 일정을 삭제하시겠습니까?`)) return
  closeModal()
  deleteDoc(doc(db, 'events', e.id)).catch((err) => toast(failText('삭제', err)))
}

// ── 이벤트 ──
function shiftMonth(d) {
  let m = state.m + d, y = state.y
  if (m < 1) { m = 12; y-- } else if (m > 12) { m = 1; y++ }
  state.y = y; state.m = m
  state.selected = today.slice(0, 7) === `${y}-${String(m).padStart(2, '0')}` ? today : ymdOf(y, m, 1)
}

document.addEventListener('click', (ev) => {
  // 메뉴가 열려 있을 때 메뉴 밖을 누르면 닫는다
  if (state.menu && !ev.target.closest('.menu-wrap')) { state.menu = false; render() }
  const t = ev.target.closest('[data-act],[data-day],[data-key],[data-filter]')
  if (!t) return
  if (t.dataset.act === 'close') { if (ev.target === t || t.tagName === 'BUTTON') closeModal(); return }
  if (t.dataset.filter) { state.show[t.dataset.filter] = !state.show[t.dataset.filter]; render(); return }
  switch (t.dataset.act) {
    case 'prev': shiftMonth(-1); return render()
    case 'next': shiftMonth(1); return render()
    case 'today': state.y = Number(today.slice(0, 4)); state.m = Number(today.slice(5, 7)); state.selected = today; return render()
    case 'new': return openForm()
    case 'edit': return openForm(t.dataset.key)
    case 'delete': return removeEvent(t.dataset.key)
    case 'menu': state.menu = !state.menu; return render()
    case 'password': state.menu = false; render(); return openPasswordForm()
    case 'logout': state.menu = false; return signOut(auth)
  }
  if (t.classList.contains('item')) return openDetail(t.dataset.key, t.dataset.day)
  if (t.classList.contains('cell') || t.classList.contains('mday')) {
    state.selected = t.dataset.day
    const [y, m] = t.dataset.day.split('-').map(Number)
    state.y = y; state.m = m
    render()
  }
})

document.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  if (ev.target.id === 'evform') return saveEvent(ev.target)
  if (ev.target.id === 'pwform') return changePassword(ev.target)
  if (ev.target.id === 'login') {
    const v = new FormData(ev.target)
    const email = String(v.get('email')).trim()
    state.loginEmail = email
    state.loginBusy = true; state.loginError = ''; render()
    try {
      await signInWithEmailAndPassword(auth, email, String(v.get('password')))
      state.loginEmail = '' // 공용 PC 를 위해 로그아웃 후에는 이메일을 남기지 않는다
    } catch (e) {
      state.loginError = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(e.code)
        ? '이메일 또는 비밀번호가 올바르지 않습니다.'
        : e.code === 'auth/too-many-requests' ? '시도 횟수가 많습니다. 잠시 후 다시 시도하십시오.'
        : e.code === 'auth/user-disabled' ? '사용이 중지된 계정입니다.' : '로그인하지 못했습니다. 연결을 확인하십시오.'
    }
    state.loginBusy = false; render()
  }
})

// 종일·반복 토글: 입력칸 활성화 갱신
document.addEventListener('change', (ev) => {
  const form = ev.target.closest('#evform')
  if (!form) return
  if (ev.target.name === 'allDay') form.time.disabled = form.endTime.disabled = form.allDay.checked
  if (ev.target.name === 'repeat') form.repeatUntil.disabled = !form.repeat.value
})
document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return
  if ($modal.firstChild) closeModal()
  else if (state.menu) { state.menu = false; render() }
})
addEventListener('online', () => { state.online = true; render() })
addEventListener('offline', () => { state.online = false; render() })

// ── 시작 ──
if (!configMissing.length) {
  onAuthStateChanged(auth, async (user) => {
    unsubscribe(); closeModal()
    state.user = null; state.profile = null; state.intranet = []; state.mine = []; state.dataError = ''
    if (user) await startSession(user)
    state.ready = true
    render()
  })
} else {
  state.ready = true
  render()
}
render()
