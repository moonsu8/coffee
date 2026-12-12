import type { Absence, DateStr, Member, MenuEntry, Order, PriceEntry, PriceMode, Pricing, Settings, Temp } from '../types'
import { defaultModeFor, lookupPrice, type PriceInput } from './fairness'
import { normalizeTemp, presetOf } from './menu'
import { isAbsent } from './nextBuyer'

/** 금액 입력 폼의 순수 로직 (컴포넌트와 분리해 테스트 가능) */

export interface LineBase {
  memberId: string
  order: Order
  /** 주문이 없어 메뉴를 이 폼에서 직접 입력하는 줄 */
  manual?: boolean
}

export interface PricingForm {
  mode: PriceMode
  prices: Record<string, string> // memberId → 숫자 문자열 (상세)
  total: string // 영수증 총액 숫자 문자열
  totalTouched: boolean // false면 총액은 자동 합계를 따라간다
  participants: string[] // 간단: 마신 사람
  saveToList: boolean // "가격표에도 저장"
  menus?: Record<string, string> // 직접 입력 줄의 메뉴
  temps?: Record<string, Temp> // 직접 입력 줄에서 고른 온도(안 고르면 메뉴의 기본값)
  defs?: MenuEntry[] // 편집한 메뉴 목록 (이름을 바꾼 메뉴의 온도 규칙)
}

/** 주문이 없을 때의 상세 입력 줄: 그날 휴가가 아닌 멤버(멤버 순서). '안 마심'으로 표시한 사람은 뺀다 */
export function manualLines(members: Member[], absences: Absence[], date: DateStr, skipped: string[] = []): LineBase[] {
  return [...members]
    .sort((a, b) => a.order - b.order)
    .filter((m) => !isAbsent(m.id, date, absences) && !skipped.includes(m.id))
    .map((m) => ({ memberId: m.id, order: { menu: '', temp: 'ice' as Temp }, manual: true }))
}

/**
 * 상세 입력에 보여줄 줄: 미리 채운 줄(주문·기본 메뉴·저장된 금액 줄) + 거기 없는 사람의 직접 입력 줄.
 * 직접 입력 줄은 휴가가 아니고 '안 마심'이 아닌 멤버만 만든다.
 * 순서는 멤버 순서(탈퇴한 멤버는 뒤). keepOrder면(저장된 기록 수정) 저장된 줄의 순서를 그대로 두고 뒤에 붙인다.
 */
export function detailLines(args: {
  prefilled: LineBase[]
  members: Member[]
  absences: Absence[]
  date: DateStr
  skipped?: string[]
  keepOrder?: boolean
}): LineBase[] {
  const { prefilled, members, absences, date, skipped = [], keepOrder } = args
  const have = new Set(prefilled.map((l) => l.memberId))
  const all = [...prefilled, ...manualLines(members, absences, date, skipped).filter((l) => !have.has(l.memberId))]
  if (keepOrder) return all
  const rank = new Map(members.map((m) => [m.id, m.order]))
  const of = (l: LineBase) => rank.get(l.memberId) ?? Number.MAX_SAFE_INTEGER
  return all.sort((a, b) => of(a) - of(b))
}

/** 직접 입력 줄의 지금 주문(메뉴·온도). 주문에서 온 줄은 그대로 */
export function orderOf(form: Pick<PricingForm, 'menus' | 'temps' | 'defs'>, l: LineBase): Order {
  if (!l.manual) return l.order
  const menu = (form.menus?.[l.memberId] ?? '').trim()
  const preset = presetOf(menu, form.defs)
  const temp = form.temps?.[l.memberId] ?? preset?.defaultTemp ?? 'ice'
  return { menu, temp: preset?.fixedTemp ?? normalizeTemp(menu, temp) }
}

/**
 * 직접 입력 줄의 메뉴·온도를 바꾼다. 가격이 비어 있거나 가격표에서 자동으로 채운 값이면
 * 새 메뉴의 가격표 값으로 바꾼다(직접 고친 가격은 건드리지 않는다).
 */
export function setManualOrder(form: PricingForm, l: LineBase, patch: { menu?: string; temp?: Temp }, priceList: PriceEntry[]): PricingForm {
  const id = l.memberId
  const next: PricingForm = {
    ...form,
    menus: patch.menu === undefined ? form.menus : { ...form.menus, [id]: patch.menu },
    temps: patch.temp === undefined ? form.temps : { ...form.temps, [id]: patch.temp },
  }
  const find = (o: Order) => (o.menu ? lookupPrice(priceList, o) : undefined)
  const before = find(orderOf(form, l))
  const cur = form.prices[id] ?? ''
  if (cur === '' || (before !== undefined && cur === String(before))) {
    const after = find(orderOf(next, l))
    next.prices = { ...form.prices, [id]: after === undefined ? '' : String(after) }
  }
  return next
}

/** 계산에 들어가는 줄: 직접 입력 줄은 메뉴와 가격이 모두 빈 사람을 뺀다 */
export function activeLines(form: PricingForm, lines: LineBase[]): LineBase[] {
  return lines
    .map((l) => (l.manual ? { ...l, order: orderOf(form, l) } : l))
    .filter((l) => !l.manual || l.order.menu !== '' || !!form.prices[l.memberId])
}

export function initPricingForm(args: {
  settings: Pick<Settings, 'buyerRule' | 'defaultPriceMode'>
  lines: LineBase[]
  participantsDefault: string[]
  priceList: PriceEntry[]
  existing?: Pricing
  startMode?: PriceMode
  menus?: MenuEntry[]
}): PricingForm {
  const { settings, lines, participantsDefault, priceList, existing, startMode, menus } = args
  const defs = menus ? { defs: menus } : {}
  const fromExisting = new Map((existing?.lines ?? []).map((l) => [l.memberId, l.price]))
  const prices: Record<string, string> = {}
  for (const l of lines) {
    // 이미 저장된 가격이 있으면 그대로, 없으면 가격표에서 자동 채움, 가격표에도 없으면 빈칸
    const saved = fromExisting.get(l.memberId)
    const listed = lookupPrice(priceList, l.order)
    const v = saved ?? listed
    prices[l.memberId] = v === undefined ? '' : String(v)
  }
  if (existing) {
    return {
      mode: existing.mode,
      prices,
      total: String(existing.total),
      totalTouched: true,
      participants: existing.participants ? [...existing.participants] : participantsDefault,
      saveToList: true,
      ...defs,
    }
  }
  return {
    // 직접 입력 줄만 있으면 '주문이 없는' 것으로 보고 처음 모드는 지금처럼 정한다(상세는 사용자가 고른다)
    mode: startMode ?? defaultModeFor(settings, lines.some((l) => !l.manual)),
    prices,
    total: '',
    totalTouched: false,
    participants: participantsDefault,
    saveToList: true, // 가격을 입력하거나 고치면 가격표에도 저장 (기본 체크)
    ...defs,
  }
}

export interface PricingBuild {
  pricing?: Pricing
  sum: number // 메뉴 가격 자동 합계
  total: number // 영수증 총액 (직접 안 고치면 합계)
  missing: number // 가격이 빈 줄 수 (상세)
  ok: boolean // 저장 가능한지
}

const num = (s: string | undefined) => (s ? Number(s) : 0)

export function buildPricing(form: PricingForm, lines: LineBase[]): PricingBuild {
  if (form.mode === 'none') return { sum: 0, total: 0, missing: 0, ok: true }

  if (form.mode === 'simple') {
    const total = num(form.total)
    const ok = total > 0 && form.participants.length > 0
    return {
      sum: 0,
      total,
      missing: 0,
      ok,
      pricing: ok ? { mode: 'simple', total, participants: [...form.participants] } : undefined,
    }
  }

  const used = activeLines(form, lines)
  const sum = used.reduce((a, l) => a + num(form.prices[l.memberId]), 0)
  const missing = used.filter((l) => !form.prices[l.memberId] || !l.order.menu).length
  const total = form.totalTouched && form.total !== '' ? num(form.total) : sum
  const ok = used.length > 0 && missing === 0 && total > 0
  return {
    sum,
    total,
    missing,
    ok,
    pricing: ok
      ? {
          mode: 'detail',
          total,
          lines: used.map((l) => ({
            memberId: l.memberId,
            menu: l.order.menu,
            temp: normalizeTemp(l.order.menu, l.order.temp),
            ...(l.order.size ? { size: l.order.size } : {}),
            price: num(form.prices[l.memberId]),
          })),
        }
      : undefined,
  }
}

/** 입력된 줄의 (메뉴, 온도, 사이즈, 가격) — 가격표 저장 후보 */
export function priceInputsOf(form: PricingForm, lines: LineBase[]): PriceInput[] {
  if (form.mode !== 'detail') return []
  return activeLines(form, lines)
    .filter((l) => form.prices[l.memberId] && l.order.menu)
    .map((l) => ({ menu: l.order.menu, temp: l.order.temp, size: l.order.size, price: num(form.prices[l.memberId]) }))
}
