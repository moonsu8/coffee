/**
 * 메뉴 목록 편집 (순수 함수). 지난 기록·지난 주문의 메뉴 이름은 건드리지 않는다.
 * 처음 편집할 때 `menus`(전체 목록)를 만들고, 그 뒤로는 그 목록만 쓴다(customMenus는 비운다).
 */
import type { DateStr, DayOrder, GroupView, Member, MenuEntry, Order, PriceEntry } from '../types'
import { menuList, NO_DRINK, PRESET_MENUS } from './menu'

type Slice = Pick<GroupView, 'menus' | 'customMenus' | 'members' | 'priceList' | 'orders' | 'purchases'>

const names = (v: Slice) => menuList(v.menus, v.customMenus)
const withMenus = <T extends Slice>(v: T, menus: MenuEntry[]): T => ({ ...v, menus, customMenus: [] })

/** 새 이름으로 쓸 수 있는가: 비어 있지 않고, 목록에 같은 이름이 없고, '안 마심'이 아니다 */
export function canUseMenuName(v: Slice, name: string, current?: string): boolean {
  const n = name.trim()
  if (!n || n === NO_DRINK) return false
  return n === current || !names(v).some((m) => m.name === n)
}

export function addMenu<T extends Slice>(v: T, name: string): T {
  const n = name.trim()
  if (!canUseMenuName(v, n)) return v
  const preset = PRESET_MENUS.find((p) => p.name === n)
  return withMenus(v, [...names(v), preset ? { name: n, base: n } : { name: n }])
}

/** 이 메뉴를 기본 메뉴로 쓰는 멤버 */
export const membersUsingMenu = (v: Slice, name: string): Member[] => v.members.filter((m) => m.favorite?.menu === name)

/**
 * 이름 수정. 따라가는 것: 멤버 기본 메뉴, 가격표, 아직 기록 전인 오늘 이후의 주문.
 * 그대로 두는 것: 구매 기록(금액 줄 포함)과 지난 주문.
 */
export function renameMenu<T extends Slice>(v: T, from: string, to: string, today: DateStr, now: number): T {
  const next = to.trim()
  if (next === from || !names(v).some((m) => m.name === from) || !canUseMenuName(v, next, from)) return v
  const rename = <O extends Order>(o: O): O => (o.menu === from ? { ...o, menu: next } : o)
  const recorded = new Set(v.purchases.map((p) => p.date))
  const orders: DayOrder[] = v.orders.map((d) =>
    d.date >= today && !recorded.has(d.date) && d.items.some((i) => i.menu === from) ? { ...d, items: d.items.map(rename), updatedAt: now } : d,
  )
  // 새 이름의 가격이 이미 있으면(지운 메뉴의 값 등) 옮겨 오는 값이 우선
  const key = (e: PriceEntry) => [e.cafeBrandId, e.temp, e.size ?? ''].join('|')
  const moved = new Set(v.priceList.filter((e) => e.menu === from).map(key))
  const priceList = v.priceList.filter((e) => !(e.menu === next && moved.has(key(e)))).map((e) => (e.menu === from ? { ...e, menu: next } : e))
  return {
    ...withMenus(v, names(v).map((m) => (m.name === from ? { ...m, name: next } : m))),
    members: v.members.map((m) => (m.favorite?.menu === from ? { ...m, favorite: rename(m.favorite) } : m)),
    priceList,
    orders,
  }
}

/** 삭제. 이 메뉴가 기본 메뉴였던 사람은 '미정'이 된다. 가격표 값은 남긴다(다시 추가하면 살아난다) */
export function removeMenu<T extends Slice>(v: T, name: string): T {
  if (!names(v).some((m) => m.name === name)) return v
  return {
    ...withMenus(v, names(v).filter((m) => m.name !== name)),
    members: v.members.map((m) => {
      if (m.favorite?.menu !== name) return m
      const { favorite: _, ...rest } = m
      return rest
    }),
  }
}

/** 주어진 이름 순서대로. 목록에 있는데 빠진 이름은 뒤에 남긴다 */
export function reorderMenus<T extends Slice>(v: T, order: string[]): T {
  const list = names(v)
  const byName = new Map(list.map((m) => [m.name, m]))
  const head = [...new Set(order)].map((n) => byName.get(n)).filter((m): m is MenuEntry => !!m)
  const next = [...head, ...list.filter((m) => !head.includes(m))]
  return next.every((m, i) => m.name === list[i].name) ? v : withMenus(v, next)
}

/** 지워진 기본 메뉴 (이름을 바꾼 것은 남아 있는 것으로 본다) */
export function missingPresets(v: Slice): string[] {
  const list = names(v)
  return PRESET_MENUS.map((p) => p.name).filter((p) => !list.some((m) => m.name === p || m.base === p))
}

export function restorePresetMenus<T extends Slice>(v: T): T {
  const missing = missingPresets(v)
  return missing.length ? withMenus(v, [...names(v), ...missing.map((name) => ({ name, base: name }))]) : v
}
