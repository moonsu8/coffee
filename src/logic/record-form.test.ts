import { describe, expect, it } from 'vitest'
import { isDateTaken } from './record-form'

const records = [{ date: '2026-12-10' }, { date: '2026-12-12' }]

describe('isDateTaken', () => {
  it('새 기록: 기록이 있는 날짜는 막는다 (오늘 포함)', () => {
    expect(isDateTaken(records, '2026-12-12', null)).toBe(true)
    expect(isDateTaken(records, '2026-12-10', null)).toBe(true)
  })

  it('새 기록: 빈 날짜는 저장할 수 있다', () => {
    expect(isDateTaken(records, '2026-12-11', null)).toBe(false)
  })

  it('수정: 날짜를 그대로 두면 저장할 수 있다', () => {
    expect(isDateTaken(records, '2026-12-12', '2026-12-12')).toBe(false)
  })

  it('수정: 기록이 있는 다른 날짜로는 옮길 수 없다', () => {
    expect(isDateTaken(records, '2026-12-10', '2026-12-12')).toBe(true)
  })

  it('수정: 빈 날짜로는 옮길 수 있다', () => {
    expect(isDateTaken(records, '2026-12-11', '2026-12-12')).toBe(false)
  })
})
