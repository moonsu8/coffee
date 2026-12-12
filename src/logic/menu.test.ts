import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { OrderFields, orderFromFields, emptyFields } from '../components/order-fields'
import { KEY, loadInitialData, parseAppData, SHADOW_KEY, type StorageLike } from '../lib/data'
import { migrate, serialize } from '../lib/migrate'
import { richCoffeeGroup } from '../lib/testing'
import { parseSnapshot } from '../remote/snapshot'
import { SCHEMA_VERSION, type Group, type GroupView } from '../types'
import v5Raw from './fixtures/v5-all-templates.json'
import v5Views from './fixtures/v5-views.json'
import { applyView, groupToView } from './groups'
import { allMenus, menuSuggestions, presetOf } from './menu'
import { addMenu, canUseMenuName, membersUsingMenu, missingPresets, removeMenu, renameMenu, reorderMenus, restorePresetMenus } from './menu-edit'
import { orderOf } from './pricing-form'
import { applyOps, diffGroups, groupToRows, rowsToGroup } from './remote-map'

class Memory implements StorageLike {
  map = new Map<string, string>()
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => void this.map.set(k, v)
  removeItem = (k: string) => void this.map.delete(k)
}

const DEFAULT_ORDER = ['아메리카노', '카페라떼', '바닐라라떼', '콜드브루', '디카페인 아메리카노', '차/티']
const TODAY = '2026-12-14'

const view = (): GroupView => {
  const g = richCoffeeGroup()
  const v = groupToView(g)
  const [a, b] = v.members
  return {
    ...v,
    members: v.members.map((m) => (m.id === a.id || m.id === b.id ? { ...m, favorite: { menu: '카페라떼', temp: 'hot' } } : m)),
    customMenus: ['유자차'],
    priceList: [
      { cafeBrandId: 'default', menu: '카페라떼', temp: 'hot', price: 5000, updatedAt: 1 },
      { cafeBrandId: 'default', menu: '아메리카노', temp: 'ice', price: 4500, updatedAt: 1 },
    ] as GroupView['priceList'],
    purchases: [{ date: '2026-12-11', memberId: a.id, pricing: { mode: 'detail', total: 5000, lines: [{ memberId: a.id, menu: '카페라떼', temp: 'hot', price: 5000 }] } }],
    orders: [
      { date: '2026-12-11', items: [{ memberId: a.id, menu: '카페라떼', temp: 'hot' }], updatedAt: 1 },
      { date: TODAY, items: [{ memberId: b.id, menu: '카페라떼', temp: 'ice' }], updatedAt: 1 },
    ],
  }
}

/** v5 견본(메뉴 편집 코드를 넣기 전의 결과)을 지금 코드로 옮겨도 그대로인지 */
describe('v5 → v6: 기존 그룹은 그대로 보인다', () => {
  const out = migrate(v5Raw)

  it('버전만 올라가고 값·화면·메뉴 순서가 v5 때와 같다', () => {
    expect(out.schemaVersion).toBe(SCHEMA_VERSION)
    expect(out.groups).toEqual(v5Raw.groups)
    expect(out.updatedAt).toBe(v5Raw.updatedAt)
    const now = out.groups.map((g) => ({ view: groupToView(g), menus: allMenus(groupToView(g).customMenus, groupToView(g).menus) }))
    expect(JSON.parse(JSON.stringify(now))).toEqual(v5Views)
    expect(JSON.stringify(out.groups)).not.toContain('"menus"') // 편집하기 전에는 만들지 않는다
  })

  it('처음 옮길 때 원본을 backup-before-v6에 한 번 보관한다', async () => {
    const st = new Memory()
    const raw = JSON.stringify(v5Raw)
    st.setItem(KEY, raw)
    st.setItem(SHADOW_KEY, raw)
    const r = await loadInitialData(st, async () => out)
    expect(r.recovery).toBeUndefined()
    expect(st.getItem('coffee-duty:backup-before-v6')).toBe(raw)
    expect(st.getItem('coffee-duty:backup-before-v5')).toBeNull()
  })
})

describe('메뉴 순서: 설정에서 바꾼 순서가 주문 시트와 금액 시트에 그대로 쓰인다', () => {
  const reordered = reorderMenus(view(), ['유자차', '차/티', '아메리카노'])
  const want = ['유자차', '차/티', '아메리카노', '카페라떼', '바닐라라떼', '콜드브루', '디카페인 아메리카노']

  it('편집 전 순서는 지금까지와 같다', () => {
    expect(allMenus(['유자차'])).toEqual([...DEFAULT_ORDER, '유자차', '안 마심'])
  })

  it('주문 시트의 메뉴 칩이 그 순서로 그려진다', () => {
    const html = renderToStaticMarkup(
      createElement(OrderFields, { value: emptyFields, onChange: () => {}, customMenus: reordered.customMenus, menus: reordered.menus, idPrefix: 't' }),
    )
    const chips = [...html.matchAll(/role="radio"[^>]*>([^<]+)</g)].map((m) => m[1])
    expect(chips).toEqual([...want, '안 마심'])
  })

  it('금액 시트의 추천 목록도 그 순서가 먼저다 (목록 밖 이름은 뒤에)', () => {
    expect(menuSuggestions(allMenus(reordered.customMenus, reordered.menus), ['아메리카노', '식혜', ''])).toEqual([...want, '식혜'])
  })

  it('같은 순서를 다시 주면 아무것도 바꾸지 않는다', () => {
    const v = view()
    expect(reorderMenus(v, allMenus(v.customMenus).slice(0, -1))).toBe(v)
  })
})

describe('이름 수정', () => {
  const before = view()
  const after = renameMenu(before, '카페라떼', '우리 라떼', TODAY, 99)

  it('목록의 같은 자리에서 이름이 바뀐다', () => {
    expect(allMenus(after.customMenus, after.menus)[1]).toBe('우리 라떼')
    expect(after.customMenus).toEqual([])
  })
  it('기본 메뉴·가격표·오늘 주문은 따라간다', () => {
    expect(membersUsingMenu(after, '우리 라떼')).toHaveLength(2)
    expect(after.priceList.map((p) => p.menu)).toEqual(['우리 라떼', '아메리카노'])
    expect(after.orders[1].items[0].menu).toBe('우리 라떼')
  })
  it('지난 기록과 지난 주문의 이름은 그대로다', () => {
    expect(after.purchases).toEqual(before.purchases)
    expect(after.orders[0]).toEqual(before.orders[0])
  })
  it('오늘이 이미 기록됐으면 오늘 주문도 그대로다', () => {
    const recorded = { ...before, purchases: [...before.purchases, { date: TODAY, memberId: before.members[0].id }] }
    expect(renameMenu(recorded, '카페라떼', '우리 라떼', TODAY, 99).orders).toEqual(before.orders)
  })
  it('이미 있는 이름, 빈 이름, 안 마심으로는 바꿀 수 없다', () => {
    for (const bad of ['아메리카노', '유자차', '  ', '안 마심']) {
      expect(canUseMenuName(before, bad, '카페라떼'), bad).toBe(false)
      expect(renameMenu(before, '카페라떼', bad, TODAY, 1)).toBe(before)
    }
  })
  it('이름을 바꾼 콜드브루·차는 온도 규칙을 유지한다', () => {
    const v = renameMenu(renameMenu(view(), '콜드브루', '더치', TODAY, 1), '차/티', '녹차', TODAY, 1)
    expect(presetOf('더치', v.menus)?.fixedTemp).toBe('ice')
    expect(orderFromFields({ ...emptyFields, menu: '더치', temp: 'hot' }, v.menus)?.temp).toBe('ice')
    const line = { memberId: 'm', order: { menu: '', temp: 'ice' as const }, manual: true }
    expect(orderOf({ menus: { m: '녹차' }, defs: v.menus }, line).temp).toBe('hot')
    expect(orderOf({ menus: { m: '더치' }, temps: { m: 'hot' }, defs: v.menus }, line).temp).toBe('ice')
  })
})

describe('삭제와 다시 넣기', () => {
  const before = view()
  const after = removeMenu(before, '카페라떼')

  it('그 메뉴가 기본이던 멤버는 미정, 다른 멤버는 그대로', () => {
    expect(membersUsingMenu(before, '카페라떼')).toHaveLength(2)
    expect(after.members.slice(0, 2).every((m) => !('favorite' in m))).toBe(true)
    expect(after.members.slice(2)).toEqual(before.members.slice(2))
  })
  it('가격표 값과 지난 기록·주문은 남는다', () => {
    expect(after.priceList).toEqual(before.priceList)
    expect(after.purchases).toEqual(before.purchases)
    expect(after.orders).toEqual(before.orders)
  })
  it('지운 기본 메뉴는 다시 넣을 수 있고, 이름만 바꾼 것은 지운 것으로 보지 않는다', () => {
    expect(missingPresets(after)).toEqual(['카페라떼'])
    expect(allMenus([], restorePresetMenus(after).menus).at(-2)).toBe('카페라떼')
    expect(missingPresets(renameMenu(before, '카페라떼', '우리 라떼', TODAY, 1))).toEqual([])
  })
  it('새 메뉴는 뒤에 붙는다', () => {
    expect(allMenus([], addMenu(before, ' 식혜 ').menus).slice(-3)).toEqual(['유자차', '식혜', '안 마심'])
  })
})

describe('편집한 목록의 저장과 서버 변환', () => {
  const group = (): Group => richCoffeeGroup()
  const edited = (): Group => applyView(group(), reorderMenus(addMenu(groupToView(group()), '식혜'), ['식혜']))

  it('저장 → 다시 읽기에서 순서와 원래 이름이 그대로다', () => {
    const g = edited()
    const back = parseAppData(JSON.parse(serialize({ schemaVersion: SCHEMA_VERSION, groups: [g], updatedAt: 1 })))
    expect(back.groups[0].coffee!.menus).toEqual(g.coffee!.menus)
    expect(back.groups[0].coffee!.menus![0]).toEqual({ name: '식혜' })
    expect(back.groups[0].coffee!.menus![1]).toEqual({ name: '아메리카노', base: '아메리카노' })
  })
  it('전부 지운 빈 목록도 유지한다 (기본 목록으로 되살아나지 않는다)', () => {
    const g = group()
    const empty = { ...g, coffee: { ...g.coffee!, menus: [], customMenus: [] } }
    const back = parseAppData(JSON.parse(serialize({ schemaVersion: SCHEMA_VERSION, groups: [empty], updatedAt: 1 })))
    expect(allMenus(back.groups[0].coffee!.customMenus, back.groups[0].coffee!.menus)).toEqual(['안 마심'])
  })
  it('서버 행으로 갔다 와도 같고, 변경은 prices로 전달된다', () => {
    const before = group()
    const after = edited()
    const rows = groupToRows(before)
    const ops = diffGroups(before, after)
    expect(ops.map((o) => o.kind === 'upsert' && o.table)).toEqual(['prices'])
    const read = rowsToGroup(parseSnapshot(JSON.parse(JSON.stringify(applyOps(rows, ops)))))
    expect(read.coffee!.menus).toEqual(after.coffee!.menus)
  })
  it('편집하지 않은 그룹의 서버 payload에는 menus가 없다', () => {
    expect(JSON.stringify(groupToRows(group()).prices)).not.toContain('menus')
  })
})
