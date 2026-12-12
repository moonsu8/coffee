import { describe, expect, it } from 'vitest'
import type { Member, Purchase } from '../types'
import { computeFairness } from './fairness'
import { buildSettleText, settleUp } from './settle'

const members: Member[] = [
  { id: 'a', name: '가람', order: 1 },
  { id: 'b', name: '나래', order: 2 },
  { id: 'c', name: '다온', order: 3 },
]
const detail = (total: number, lines: [string, number][], buyer = 'b'): Purchase => ({
  date: '2026-12-11',
  memberId: buyer,
  pricing: { mode: 'detail', total, lines: lines.map(([memberId, price]) => ({ memberId, menu: '아메리카노', temp: 'ice', price })) },
})

describe('심부름 정산', () => {
  it('상세: 사 온 사람을 뺀 각자의 메뉴 값, 멤버 순서대로', () => {
    expect(settleUp(detail(11000, [['c', 2000], ['a', 4500], ['b', 4500]]), members)).toEqual([
      { memberId: 'a', amount: 4500 },
      { memberId: 'c', amount: 2000 },
    ])
  })
  it('영수증 할인은 가격 비율대로 나누고 끝전은 사 온 사람이 부담한다', () => {
    const p = detail(10000, [['a', 4000], ['b', 4000], ['c', 4000]])
    const dues = settleUp(p, members)!
    expect(dues).toEqual([
      { memberId: 'a', amount: 3333 },
      { memberId: 'c', amount: 3333 },
    ])
    expect(10000 - dues.reduce((s, d) => s + d.amount, 0)).toBe(3334)
  })
  it('커피 수지의 "마신 돈"과 같은 규칙이다 (사 온 사람 제외)', () => {
    const p = detail(10001, [['a', 4100], ['b', 5200], ['c', 3300]])
    const rows = computeFairness(members, [p]).rows
    for (const d of settleUp(p, members)!) expect(d.amount).toBe(rows.find((r) => r.memberId === d.memberId)!.consumed)
  })
  it('간단: 총액을 마신 사람에게 똑같이', () => {
    const p: Purchase = { date: '2026-12-11', memberId: 'a', pricing: { mode: 'simple', total: 9000, participants: ['a', 'b', 'c'] } }
    expect(settleUp(p, members)).toEqual([
      { memberId: 'b', amount: 3000 },
      { memberId: 'c', amount: 3000 },
    ])
  })
  it('한 사람의 줄이 둘이면 합치고, 0원인 사람은 뺀다', () => {
    expect(settleUp(detail(6000, [['a', 2000], ['a', 4000], ['c', 0]]), members)).toEqual([{ memberId: 'a', amount: 6000 }])
  })
  it('금액이 없으면 null, 사 온 사람 혼자면 빈 목록', () => {
    expect(settleUp({ date: '2026-12-11', memberId: 'a' }, members)).toBeNull()
    expect(settleUp(detail(4500, [['b', 4500]]), members)).toEqual([])
  })
})

describe('정산 문구', () => {
  const base = { prefix: '☕', groupName: '커피 심부름', date: '2026-12-11', buyerId: 'b', members }
  const dues = [
    { memberId: 'a', amount: 4500 },
    { memberId: 'c', amount: 2000 },
  ]
  it('"B님에게 보낼 돈: A 4,500원 · C 2,000원" 형태', () => {
    expect(buildSettleText({ ...base, dues })).toBe('☕ 12/11(금) 커피 심부름\n나래님에게 보낼 돈: 가람 4,500원 · 다온 2,000원')
  })
  it('송금 링크를 붙이면 한 줄 추가, 보낼 돈이 없으면 붙이지 않는다', () => {
    expect(buildSettleText({ ...base, dues, payLink: 'https://example.com/x' }).split('\n')[2]).toBe('송금: https://example.com/x')
    expect(buildSettleText({ ...base, dues: [], payLink: 'https://example.com/x' })).toBe('☕ 12/11(금) 커피 심부름\n나래님에게 보낼 돈이 없어요')
  })
  it('탈퇴한 멤버는 이름 대신 "탈퇴한 멤버"', () => {
    expect(buildSettleText({ ...base, dues: [{ memberId: 'gone', amount: 1000 }] })).toContain('탈퇴한 멤버 1,000원')
  })
})
