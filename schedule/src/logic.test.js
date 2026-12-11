import test from 'node:test'
import assert from 'node:assert/strict'
import { occurrenceDate, occurrenceOn, eventsOn, viewOn, lockReason, validate, addDays } from './logic.js'

test('월 반복: 31일은 짧은 달 마지막 날로 이동', () => {
  assert.equal(occurrenceDate('2026-01-31', 'month', 1), '2026-02-28')
  assert.equal(occurrenceDate('2026-01-31', 'month', 2), '2026-03-31')
  assert.equal(occurrenceDate('2026-01-31', 'month', 3), '2026-04-30')
})
test('연 반복: 2/29 는 평년에 2/28', () => {
  assert.equal(occurrenceDate('2024-02-29', 'year', 1), '2025-02-28')
  assert.equal(occurrenceDate('2024-02-29', 'year', 4), '2028-02-29')
})
test('주 반복 + repeatUntil', () => {
  const e = { date: '2026-12-01', endDate: '2026-12-01', repeat: 'week', repeatUntil: '2026-12-15' }
  assert.equal(occurrenceOn(e, '2026-12-08'), '2026-12-08')
  assert.equal(occurrenceOn(e, '2026-12-15'), '2026-12-15')
  assert.equal(occurrenceOn(e, '2026-12-22'), '')
  assert.equal(occurrenceOn(e, '2026-12-09'), '')
})
test('여러 날 일정은 범위 전체 날짜에 걸침', () => {
  const e = { date: '2026-12-10', endDate: '2026-12-12', repeat: '' }
  assert.equal(occurrenceOn(e, '2026-12-11'), '2026-12-10')
  assert.equal(occurrenceOn(e, '2026-12-13'), '')
})
test('viewOn: 회차 날짜로 치환', () => {
  const e = { date: '2026-12-01', endDate: '2026-12-02', repeat: 'week', repeatUntil: '' }
  const v = viewOn(e, '2026-12-09')
  assert.equal(v.date, '2026-12-08')
  assert.equal(v.endDate, '2026-12-09')
})
test('eventsOn: 종일 먼저, 시간순', () => {
  const list = [
    { title: 'b', date: '2026-12-11', endDate: '2026-12-11', allDay: false, time: '14:00' },
    { title: 'a', date: '2026-12-11', endDate: '2026-12-11', allDay: false, time: '09:00' },
    { title: 'z', date: '2026-12-11', endDate: '2026-12-11', allDay: true, time: '' },
  ]
  assert.deepEqual(eventsOn('2026-12-11', list).map((e) => e.title), ['z', 'a', 'b'])
})
test('lockReason: 인트라넷 사본만 잠김', () => {
  assert.ok(lockReason({ source: 'intranet' }))
  assert.equal(lockReason({ source: 'app' }), '')
})
test('validate', () => {
  const ok = { title: '치과', date: '2026-12-11', endDate: '2026-12-11', allDay: false, time: '10:00', endTime: '11:00', repeat: '', repeatUntil: '' }
  assert.equal(validate(ok), '')
  assert.ok(validate({ ...ok, title: ' ' }))
  assert.ok(validate({ ...ok, title: 'x'.repeat(101) }))
  assert.ok(validate({ ...ok, endDate: '2026-12-10' }))
  assert.ok(validate({ ...ok, time: '' }))
  assert.ok(validate({ ...ok, endTime: '09:00' }))
  assert.equal(validate({ ...ok, allDay: true, time: '', endTime: '' }), '')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})
test('validate: 반복', () => {
  const ok = { title: '약', date: '2026-12-11', endDate: '2026-12-11', allDay: true, time: '', endTime: '', repeat: 'week', repeatUntil: '' }
  assert.equal(validate(ok), '')
  assert.ok(validate({ ...ok, endDate: '2026-12-17' }), '주 반복인데 7일 길이는 겹침')
  assert.equal(validate({ ...ok, endDate: '2026-12-16' }), '')
  assert.ok(validate({ ...ok, repeatUntil: '2026-12-01' }))
  assert.equal(validate({ ...ok, repeat: 'month', endDate: '2026-12-20' }), '')
})
