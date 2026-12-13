import type { AppData, Absence, CoffeeData, DateStr, Group, GroupConfig, GroupView, Member, Schedule, Settings, Template } from '../types'
import { isSplit, usesMoney } from './rules'
import { normalizeSchedule } from './schedule'
import { themeOf } from './themes'
import { normalizeColor } from './color'
import { configOf, presetById } from './templates'

/** 그룹 이모지 선택지 */
export const GROUP_EMOJIS = ['☕', '🍱', '🧹', '📝', '🎤', '🛒', '🚗', '🎲', '🍚', '📚', '🧺', '🎁']

/** v1/v2 데이터를 옮길 때 만드는 "커피" 그룹의 고정 id (몇 번을 옮겨도 같은 결과가 되도록) */
export const COFFEE_GROUP_ID = 'g-coffee'

export const DEFAULT_SETTINGS: Settings = { buyerRule: 'count', defaultPriceMode: 'none' }

export const emptyCoffee = (): CoffeeData => ({
  orders: [],
  customMenus: [],
  priceList: [],
  settings: { ...DEFAULT_SETTINGS },
})

/** 금액 기능이 있는 그룹인가 (화면·로직이 보는 기능 묶음) */
export const templateOf = (c: GroupConfig): Template => (c.fairness === 'money' ? 'coffee' : 'general')

export interface NewGroupInput {
  name: string
  emoji: string
  config: GroupConfig
  schedule: Schedule
  members?: Member[]
}

export function newGroup(id: string, input: NewGroupInput): Group {
  return {
    id,
    name: input.name,
    emoji: input.emoji,
    config: input.config,
    schedule: input.schedule,
    members: input.members ?? [],
    records: [],
    absences: [],
    skipDays: [],
    // 심부름은 금액 입력의 기본이 '상세' (각자 자기 주문 금액을 보낸다)
    ...(usesMoney(input.config)
      ? { coffee: isSplit(input.config) ? { ...emptyCoffee(), settings: { ...DEFAULT_SETTINGS, defaultPriceMode: 'detail' as const } } : emptyCoffee() }
      : {}),
  }
}

/** 기본 커피 그룹 (처음 설치·초기화) */
export const defaultCoffeeGroup = (): Group => {
  const p = presetById('coffee')
  return newGroup(COFFEE_GROUP_ID, { name: p.name, emoji: p.emoji, config: configOf(p), schedule: p.schedule })
}

/** 저장 구조(그룹) → 화면/로직이 쓰는 보기. 금액 기능이 없으면 커피 전용 값은 빈 기본값 */
export function groupToView(g: Group): GroupView {
  const money = usesMoney(g.config)
  const c = money ? (g.coffee ?? emptyCoffee()) : emptyCoffee()
  return {
    groupId: g.id,
    name: g.name,
    template: templateOf(g.config),
    emoji: g.emoji,
    config: g.config,
    schedule: g.schedule,
    hasOrders: money && g.config.orders,
    members: g.members,
    purchases: g.records,
    absences: g.absences,
    skipDays: g.skipDays,
    orders: c.orders,
    customMenus: c.customMenus,
    ...(c.menus ? { menus: c.menus } : {}),
    priceList: c.priceList,
    settings: c.settings,
  }
}

/** 보기에서 바뀐 값을 그룹에 되돌려 쓴다 (이름·이모지·설정·요일은 보기로 바꾸지 않는다) */
export function applyView(g: Group, v: GroupView): Group {
  const base: Group = {
    id: g.id,
    name: g.name,
    emoji: g.emoji,
    config: g.config,
    schedule: g.schedule,
    members: v.members,
    records: v.purchases,
    absences: v.absences,
    skipDays: v.skipDays,
  }
  return usesMoney(g.config)
    ? { ...base, coffee: { orders: v.orders, customMenus: v.customMenus, ...(v.menus ? { menus: v.menus } : {}), priceList: v.priceList, settings: v.settings } }
    : base
}

/* ───────── 템플릿별 용어 (커피는 지금 문구 그대로) ───────── */

export interface Terms {
  heroEyebrow: string
  doneBadge: string
  lastLabel: string
  never: string
  doneBtn: string
  otherBtn: string
  changeBuyer: string
  whoSheet: string
  changeSheet: string
  recordNoun: string
  whoField: string
  calSuffix: string
  calHint: string
  emptyHistory: string
  emptyMembers: string
  kingEyebrow: string
  kingTitle: string
  kingCount: (n: number) => string
  kingEmpty: string
  countTitle: string
  statsEmpty: string
}

export const TERMS: Record<Template, Terms> = {
  coffee: {
    heroEyebrow: "TODAY'S BREW",
    doneBadge: '오늘 구매 완료',
    lastLabel: '마지막 구매',
    never: '아직 한 번도 안 샀어요',
    doneBtn: '샀어요',
    otherBtn: '다른 사람이 샀어요',
    changeBuyer: '구매자 변경',
    whoSheet: '누가 샀어요?',
    changeSheet: '구매자를 바꿀까요?',
    recordNoun: '구매 기록',
    whoField: '누가 샀나요?',
    calSuffix: ' 구매',
    calHint: '날짜를 누르면 그날의 구매 기록을 남길 수 있어요',
    emptyHistory: '첫 커피를 기록하면 여기에 차곡차곡 쌓여요.',
    emptyMembers: '함께 커피를 마실 동료를 먼저 추가해 주세요.',
    kingEyebrow: 'COFFEE KING',
    kingTitle: '이번 달 커피왕 👑',
    kingCount: (n) => `${n}번 샀어요`,
    kingEmpty: '이번 달엔 아직 기록이 없어요. 첫 번째 커피왕은 누구일까요?',
    countTitle: '1인당 구매 횟수',
    statsEmpty: '커피를 기록하면 여기에 막대그래프가 그려져요.',
  },
  general: {
    heroEyebrow: "TODAY'S TURN",
    doneBadge: '오늘 완료',
    lastLabel: '마지막 담당',
    never: '아직 한 번도 안 했어요',
    doneBtn: '했어요',
    otherBtn: '다른 사람이 했어요',
    changeBuyer: '담당자 변경',
    whoSheet: '누가 했어요?',
    changeSheet: '담당자를 바꿀까요?',
    recordNoun: '기록',
    whoField: '누가 했나요?',
    calSuffix: ' 담당',
    calHint: '날짜를 누르면 그날의 기록을 남길 수 있어요',
    emptyHistory: '첫 기록을 남기면 여기에 차곡차곡 쌓여요.',
    emptyMembers: '함께할 멤버를 먼저 추가해 주세요.',
    kingEyebrow: 'TOP TURN',
    kingTitle: '이번 달 가장 많이 한 사람 👑',
    kingCount: (n) => `${n}번 했어요`,
    kingEmpty: '이번 달엔 아직 기록이 없어요. 첫 번째 주인공은 누구일까요?',
    countTitle: '1인당 횟수',
    statsEmpty: '기록을 남기면 여기에 막대그래프가 그려져요.',
  },
}

/** 커피 심부름: 당번이 사 오고 각자 보낸다 */
const ERRAND_TERMS: Terms = {
  ...TERMS.coffee,
  heroEyebrow: "TODAY'S ERRAND",
  doneBadge: '오늘 심부름 완료',
  lastLabel: '마지막 심부름',
  never: '아직 한 번도 안 다녀왔어요',
  doneBtn: '사 왔어요',
  otherBtn: '다른 사람이 사 왔어요',
  changeBuyer: '다녀온 사람 변경',
  whoSheet: '누가 사 왔어요?',
  changeSheet: '다녀온 사람을 바꿀까요?',
  recordNoun: '심부름 기록',
  whoField: '누가 사 왔나요?',
  calSuffix: ' 심부름',
  calHint: '날짜를 누르면 그날의 심부름 기록을 남길 수 있어요',
  emptyHistory: '첫 심부름을 기록하면 여기에 차곡차곡 쌓여요.',
  emptyMembers: '함께 마실 동료를 먼저 추가해 주세요.',
  kingEyebrow: 'ERRAND KING',
  kingTitle: '이번 달 심부름왕 👑',
  kingCount: (n) => `${n}번 다녀왔어요`,
  kingEmpty: '이번 달엔 아직 기록이 없어요. 첫 번째 심부름꾼은 누구일까요?',
  countTitle: '1인당 심부름 횟수',
  statsEmpty: '심부름을 기록하면 여기에 막대그래프가 그려져요.',
}

/**
 * 그룹 설정(config)에서 용어를 만든다. 커피 템플릿과 기본 문구("했어요")는 지금 문구 그대로이고,
 * 다른 버튼 문구는 일반 용어에 그 문구를 끼워 만든다.
 */
export function termsOf(c: GroupConfig): Terms {
  const themed = themeOf(c.themeId).copy // 커피 테마는 기존 문구 그대로(null)
  const base = baseTerms(c)
  return themed ? { ...base, ...themed } : base
}

function baseTerms(c: GroupConfig): Terms {
  if (c.presetId === 'coffee') return TERMS.coffee
  if (c.presetId === 'errand') return ERRAND_TERMS
  const a = c.actionLabel
  if (a === '했어요') return TERMS.general
  const g = TERMS.general
  return {
    ...g,
    doneBtn: a,
    otherBtn: `다른 사람이 ${a}`,
    whoSheet: `누가 ${a}?`,
    whoField: `누가 ${a}?`,
    kingTitle: '이번 달 가장 많이 한 사람 👑',
    kingCount: (n) => `${n}번 ${a}`,
  }
}

/** 공유 텍스트 머리말: 커피는 "☕", 그 외 "{이모지} {이름}" (config.shareFormat) */
export function sharePrefix(g: Pick<GroupView, 'config' | 'emoji' | 'name'>): string {
  return g.config.shareFormat.replace('{emoji}', g.emoji).replace('{name}', g.name)
}

/* ───────── 휴가 "모든 그룹에 적용" ───────── */

/** 이름 비교용: 앞뒤 공백을 없애고 한글 조합 방식을 통일 */
export const normalizeName = (s: string) => s.normalize('NFC').trim()

export interface AbsencePlan {
  items: { groupId: string; absence: Absence }[]
  noMatch: number // 같은 이름의 멤버가 없어 건너뛴 그룹 수
  ambiguous: number // 같은 이름이 둘 이상이라 건너뛴 그룹 수 (오적용 방지)
}

/**
 * 한 그룹의 멤버 휴가를 다른 그룹에도 적용하기 위한 계획.
 * 멤버는 그룹마다 따로라 이름이 같은 멤버로 연결한다. 이미 같은 휴가가 있으면 중복으로 만들지 않는다.
 */
export function planAbsenceAll(
  root: Pick<AppData, 'groups'>,
  sourceGroupId: string,
  memberId: string,
  from: DateStr,
  to: DateStr,
  makeId: () => string,
): AbsencePlan {
  const plan: AbsencePlan = { items: [], noMatch: 0, ambiguous: 0 }
  const src = root.groups.find((g) => g.id === sourceGroupId)
  const who = src?.members.find((m) => m.id === memberId)
  if (!src || !who) return plan
  const [f, t] = from <= to ? [from, to] : [to, from]
  const key = normalizeName(who.name)

  for (const g of root.groups) {
    let targetId: string
    if (g.id === sourceGroupId) targetId = memberId
    else {
      const matches = g.members.filter((m) => normalizeName(m.name) === key)
      if (matches.length === 0) {
        plan.noMatch++
        continue
      }
      if (matches.length > 1) {
        plan.ambiguous++
        continue
      }
      targetId = matches[0].id
    }
    if (g.absences.some((a) => a.memberId === targetId && a.from === f && a.to === t)) continue
    plan.items.push({ groupId: g.id, absence: { id: makeId(), memberId: targetId, from: f, to: t } })
  }
  return plan
}

/* ───────── 루트 데이터 변경 (스토어가 그대로 사용하는 순수 함수) ───────── */

/** 한 그룹의 보기를 바꾸는 변경을 루트에 반영. 없는 그룹이면 그대로 */
export function updateGroupView(root: AppData, gid: string, fn: (v: GroupView) => GroupView, now = Date.now()): AppData {
  if (!root.groups.some((g) => g.id === gid)) return root
  return { ...root, groups: root.groups.map((g) => (g.id === gid ? applyView(g, fn(groupToView(g))) : g)), updatedAt: now }
}

export function withGroupAdded(root: AppData, g: Group, now = Date.now()): AppData {
  return { ...root, groups: [...root.groups, g], updatedAt: now }
}

/** 이름·이모지·요일 변경 (빈 이름은 무시). 템플릿 설정은 바꾸지 않는다 */
/** 그룹 한 개의 이름·이모지·요일 변경 (빈 이름·빈 이모지는 무시) */
/** themeColor: 값이 없으면(undefined) 그대로, null이면 지우고 테마 색으로 */
export interface GroupPatch {
  name?: string
  emoji?: string
  schedule?: Schedule
  themeColor?: string | null
}

function withThemeColor(config: GroupConfig, color: string | null): GroupConfig {
  const { themeColor: _old, ...rest } = config
  const next = normalizeColor(color)
  return next ? { ...rest, themeColor: next } : rest
}

export function editGroup(g: Group, patch: GroupPatch): Group {
  return {
    ...g,
    ...(patch.themeColor === undefined ? {} : { config: withThemeColor(g.config, patch.themeColor) }),
    name: patch.name !== undefined ? patch.name.trim() || g.name : g.name,
    emoji: patch.emoji || g.emoji,
    schedule: patch.schedule ? normalizeSchedule(patch.schedule) : g.schedule,
  }
}

export function withGroupEdited(
  root: AppData,
  id: string,
  patch: GroupPatch,
  now = Date.now(),
): AppData {
  return {
    ...root,
    groups: root.groups.map((g) => (g.id === id ? editGroup(g, patch) : g)),
    updatedAt: now,
  }
}

/** 그룹 삭제. 마지막 하나이거나 없는 그룹이면 null (그룹은 항상 1개 이상) */
export function withGroupRemoved(
  root: AppData,
  id: string,
  now = Date.now(),
): { root: AppData; removed: Group; index: number } | null {
  const index = root.groups.findIndex((g) => g.id === id)
  if (index < 0 || root.groups.length <= 1) return null
  return { root: { ...root, groups: root.groups.filter((g) => g.id !== id), updatedAt: now }, removed: root.groups[index], index }
}

/** 삭제 되돌리기: 원래 자리에 다시 넣는다 (이미 있으면 그대로) */
export function withGroupRestored(root: AppData, removed: Group, index: number, now = Date.now()): AppData {
  if (root.groups.some((g) => g.id === removed.id)) return root
  return { ...root, groups: [...root.groups.slice(0, index), removed, ...root.groups.slice(index)], updatedAt: now }
}

export function withAbsencesAdded(root: AppData, items: AbsencePlan['items'], now = Date.now()): AppData {
  return {
    ...root,
    groups: root.groups.map((g) => {
      const add = items.filter((i) => i.groupId === g.id).map((i) => i.absence)
      return add.length ? { ...g, absences: [...g.absences, ...add] } : g
    }),
    updatedAt: now,
  }
}

export function withAbsencesRemoved(root: AppData, ids: ReadonlySet<string>, now = Date.now()): AppData {
  return { ...root, groups: root.groups.map((g) => ({ ...g, absences: g.absences.filter((a) => !ids.has(a.id)) })), updatedAt: now }
}
