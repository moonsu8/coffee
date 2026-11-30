import { describe, expect, it } from 'vitest'
import { parseAppData } from '../lib/data'
import { serialize } from '../lib/migrate'
import { richCoffeeGroup } from '../lib/testing'
import { SCHEMA_VERSION, type Absence, type Member } from '../types'
import { computeFairness, isValidPricing, upsertPrices } from './fairness'
import { activeLines, buildPricing, detailLines, initPricingForm, manualLines, orderOf, priceInputsOf, setManualOrder, type PricingForm } from './pricing-form'

const members: Member[] = [
  { id: 'c', name: '다온', order: 3 },
  { id: 'a', name: '가람', order: 1 },
  { id: 'b', name: '나래', order: 2 },
]
const absences: Absence[] = [{ id: 'x', memberId: 'c', from: '2026-11-10', to: '2026-11-12' }]
const priceList = upsertPrices(
  [],
  [
    { menu: '아메리카노', temp: 'ice', price: 4500 },
    { menu: '아메리카노', temp: 'hot', price: 4000 },
    { menu: '카페라떼', temp: 'ice', price: 5000 },
  ],
  1,
)
const settings = { buyerRule: 'count' as const, defaultPriceMode: 'detail' as const }
const lines = manualLines(members, [], '2026-11-11')
const start = (): PricingForm => ({ ...initPricingForm({ settings, lines, participantsDefault: ['a', 'b', 'c'], priceList }), mode: 'detail' })
const withRow = (f: PricingForm, id: string, menu: string, price?: string) => {
  const next = setManualOrder(f, lines.find((l) => l.memberId === id)!, { menu }, priceList)
  return price === undefined ? next : { ...next, prices: { ...next.prices, [id]: price } }
}

describe('주문이 없을 때의 상세 입력 줄', () => {
  it('그날 휴가가 아닌 멤버를 멤버 순서대로 만든다 (휴가 마지막 날 포함)', () => {
    expect(manualLines(members, absences, '2026-11-12').map((l) => l.memberId)).toEqual(['a', 'b'])
    expect(manualLines(members, absences, '2026-11-13').map((l) => l.memberId)).toEqual(['a', 'b', 'c'])
    expect(lines.every((l) => l.manual && l.order.menu === '')).toBe(true)
  })
  it("그날 '안 마심'으로 표시한 사람은 뺀다", () => {
    expect(manualLines(members, [], '2026-11-11', ['b']).map((l) => l.memberId)).toEqual(['a', 'c'])
  })
  it('처음 모드는 예전과 같다: 주문이 없으면 상세 기본값이어도 간단에서 시작', () => {
    expect(initPricingForm({ settings, lines, participantsDefault: [], priceList }).mode).toBe('simple')
    expect(initPricingForm({ settings: { buyerRule: 'count', defaultPriceMode: 'none' }, lines, participantsDefault: [], priceList }).mode).toBe('none')
  })
  it('아무것도 입력하지 않으면 저장할 수 없다', () => {
    expect(buildPricing(start(), lines)).toMatchObject({ ok: false, missing: 0, total: 0 })
  })
  it('입력한 사람만 계산에 들어가고, 합계가 총액이 된다', () => {
    const f = withRow(withRow(start(), 'a', '김치찌개', '9000'), 'b', '비빔밥', '10000')
    const b = buildPricing(f, lines)
    expect(b).toMatchObject({ ok: true, sum: 19000, total: 19000, missing: 0 })
    expect(b.pricing!.lines).toEqual([
      { memberId: 'a', menu: '김치찌개', temp: 'ice', price: 9000 },
      { memberId: 'b', menu: '비빔밥', temp: 'ice', price: 10000 },
    ])
    expect(activeLines(f, lines).map((l) => l.memberId)).toEqual(['a', 'b'])
    expect(isValidPricing(b.pricing)).toBe(true)
  })
  it('메뉴만 있거나 가격만 있으면 저장할 수 없다', () => {
    expect(buildPricing(withRow(start(), 'a', '김치찌개'), lines)).toMatchObject({ ok: false, missing: 1 })
    const priceOnly = { ...start(), prices: { a: '9000' } }
    expect(buildPricing(priceOnly, lines)).toMatchObject({ ok: false, missing: 1 })
  })
  it('메뉴 앞뒤 공백은 지우고, 공백뿐인 메뉴는 빈 것으로 본다', () => {
    expect(orderOf(withRow(start(), 'a', '  비빔밥  '), lines[0]).menu).toBe('비빔밥')
    expect(activeLines(withRow(start(), 'a', '   '), lines)).toHaveLength(0)
  })
  it('영수증 총액을 직접 고치면 그 값이 총액', () => {
    const f = { ...withRow(start(), 'a', '비빔밥', '10000'), total: '9000', totalTouched: true }
    expect(buildPricing(f, lines)).toMatchObject({ total: 9000, sum: 10000, ok: true })
  })
})

describe('직접 입력 줄의 가격표 자동 채움', () => {
  it('가격표에 있는 메뉴를 고르면 가격을 채우고, 온도를 바꾸면 따라 바뀐다', () => {
    let f = withRow(start(), 'a', '아메리카노')
    expect(f.prices.a).toBe('4500')
    f = setManualOrder(f, lines[0], { temp: 'hot' }, priceList)
    expect(f.prices.a).toBe('4000')
    f = withRow(f, 'a', '없는 메뉴')
    expect(f.prices.a).toBe('')
  })
  it('직접 고친 가격은 메뉴를 바꿔도 건드리지 않는다', () => {
    const f = withRow(withRow(start(), 'a', '아메리카노', '4800'), 'a', '카페라떼')
    expect(f.prices.a).toBe('4800')
  })
  it('가격표 저장 후보에는 메뉴와 가격이 모두 있는 줄만', () => {
    const f = withRow(withRow(start(), 'a', '콜드브루', '5500'), 'b', '카페라떼', '')
    expect(priceInputsOf(f, lines)).toEqual([{ menu: '콜드브루', temp: 'ice', size: undefined, price: 5500 }])
  })
})

describe('저장·계산은 기존 구조 그대로', () => {
  const pricing = buildPricing(withRow(withRow(start(), 'a', '김치찌개', '9000'), 'b', '비빔밥', '11000'), lines).pricing!

  it('공평성 계산: 낸 돈/마신 돈/차액의 합이 0', () => {
    const r = computeFairness(members, [{ date: '2026-11-11', memberId: 'a', pricing }])
    expect(r.rows.map((x) => [x.memberId, x.paid, x.consumed])).toEqual([
      ['a', 20000, 9000],
      ['b', 0, 11000],
      ['c', 0, 0],
    ])
    expect(r.rows.reduce((s, x) => s + x.balance, 0)).toBe(0)
  })

  it('저장했다가 다시 읽어도 줄이 그대로다 (스키마 변경 없음)', () => {
    const g = richCoffeeGroup()
    const ids = g.members.slice(0, 2).map((m) => m.id)
    const p = { ...pricing, lines: pricing.lines!.map((l, i) => ({ ...l, memberId: ids[i] })) }
    const data = { schemaVersion: SCHEMA_VERSION, updatedAt: 1, groups: [{ ...g, records: [{ date: '2026-11-11', memberId: ids[0], pricing: p }] }] }
    const back = parseAppData(JSON.parse(serialize(data)))
    expect(back.groups[0].records[0].pricing).toEqual(p)
  })
})

describe('주문이 일부만 있는 경우: 휴가가 아닌 멤버 전원', () => {
  const prefilled = [{ memberId: 'b', order: { menu: '아메리카노', temp: 'ice' as const } }]
  const mixed = detailLines({ prefilled, members, absences: [], date: '2026-11-11' })
  const form = (): PricingForm => ({ ...initPricingForm({ settings, lines: mixed, participantsDefault: [], priceList }), mode: 'detail' })

  it('멤버 순서대로: 주문 있는 사람은 미리 채우고 없는 사람은 직접 입력 줄', () => {
    expect(mixed.map((l) => [l.memberId, !!l.manual, l.order.menu])).toEqual([
      ['a', true, ''],
      ['b', false, '아메리카노'],
      ['c', true, ''],
    ])
    expect(form().prices.b).toBe('4500')
  })
  it("휴가자와 '안 마심'은 직접 입력 줄을 만들지 않는다", () => {
    const l = detailLines({ prefilled, members, absences, date: '2026-11-11', skipped: ['a'] })
    expect(l.map((x) => x.memberId)).toEqual(['b'])
  })
  it('주문 있는 사람만으로도 저장되고(나머지는 비워 둠), 직접 입력한 사람은 함께 계산된다', () => {
    expect(buildPricing(form(), mixed).pricing!.lines!.map((l) => l.memberId)).toEqual(['b'])
    let f = setManualOrder(form(), mixed[0], { menu: '카페라떼' }, priceList)
    expect(f.prices.a).toBe('5000')
    const b = buildPricing(f, mixed)
    expect(b).toMatchObject({ ok: true, total: 9500 })
    expect(b.pricing!.lines!.map((l) => [l.memberId, l.menu, l.price])).toEqual([
      ['a', '카페라떼', 5000],
      ['b', '아메리카노', 4500],
    ])
    f = { ...f, prices: { ...f.prices, a: '' } }
    expect(buildPricing(f, mixed)).toMatchObject({ ok: false, missing: 1 })
  })
  it('주문 있는 사람의 가격이 비면 지금처럼 저장할 수 없다', () => {
    const f = { ...form(), prices: { b: '' } }
    expect(buildPricing(f, mixed).ok).toBe(false)
  })
  it('처음 모드는 미리 채운 줄이 있으면 설정값(상세) 그대로', () => {
    expect(initPricingForm({ settings, lines: mixed, participantsDefault: [], priceList }).mode).toBe('detail')
  })
  it('저장된 상세 기록 수정: 저장된 줄 순서·값은 그대로이고 빠진 사람만 뒤에 빈 줄', () => {
    const existing = {
      mode: 'detail' as const,
      total: 9000,
      lines: [
        { memberId: 'c', menu: '카페라떼', temp: 'ice' as const, price: 5000 },
        { memberId: 'gone', menu: '차/티', temp: 'hot' as const, price: 4000 },
      ],
    }
    const saved = existing.lines.map((l) => ({ memberId: l.memberId, order: { menu: l.menu, temp: l.temp } }))
    const l = detailLines({ prefilled: saved, members, absences: [], date: '2026-11-11', keepOrder: true })
    expect(l.map((x) => x.memberId)).toEqual(['c', 'gone', 'a', 'b'])
    const f = initPricingForm({ settings, lines: l, participantsDefault: [], priceList, existing })
    expect(buildPricing(f, l).pricing).toEqual(existing)
  })
})
