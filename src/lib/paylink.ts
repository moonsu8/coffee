import type { StorageLike } from './data'

/**
 * 송금 링크: **이 기기에만** 저장한다(그룹·멤버별). 앱 데이터(AppData)·shadow·JSON 내보내기·서버에 넣지 않는다.
 * 링크를 열면 이름 일부가 보일 수 있어서다. 앱은 링크를 열거나 확인하지 않고, 돈을 다루지 않는다.
 */
export const PAY_LINKS_KEY = 'coffee-duty:pay-links'
export const PAY_LINK_MAX = 300

type PayLinks = Record<string, Record<string, string>> // 그룹 id → 멤버 id → https 주소

/** https 주소만 받는다(계좌번호 같은 글자가 저장되지 않도록). 아니면 null */
export function normalizePayLink(input: string): string | null {
  const s = input.trim()
  if (!s || s.length > PAY_LINK_MAX || /\s/.test(s)) return null
  try {
    const u = new URL(s)
    return u.protocol === 'https:' && u.hostname.includes('.') && !u.username && !u.password ? s : null
  } catch {
    return null
  }
}

function store(): StorageLike | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

function readAll(storage: StorageLike | null): PayLinks {
  try {
    const json = JSON.parse(storage?.getItem(PAY_LINKS_KEY) ?? 'null')
    return json?.v === 1 && json.links && typeof json.links === 'object' ? (json.links as PayLinks) : {}
  } catch {
    return {}
  }
}

function writeAll(links: PayLinks, storage: StorageLike | null): boolean {
  try {
    if (!storage) return false
    storage.setItem(PAY_LINKS_KEY, JSON.stringify({ v: 1, links }))
    return true
  } catch {
    return false
  }
}

export function readPayLink(groupId: string, memberId: string, storage: StorageLike | null = store()): string {
  return normalizePayLink(readAll(storage)[groupId]?.[memberId] ?? '') ?? ''
}

/** 저장(빈 문자열이면 삭제). 올바르지 않은 주소는 저장하지 않고 false */
export function writePayLink(groupId: string, memberId: string, input: string, storage: StorageLike | null = store()): boolean {
  const link = input.trim() ? normalizePayLink(input) : ''
  if (link === null) return false
  const all = readAll(storage)
  const group = { ...all[groupId] }
  if (link) group[memberId] = link
  else delete group[memberId]
  return writeAll({ ...all, [groupId]: group }, storage)
}

/** 내 기기 그룹을 서버로 옮기면 그룹·멤버 id가 바뀌므로 이 기기의 링크도 새 id로 이어 준다 */
export function copyPayLinks(fromGroup: string, toGroup: string, idMap: Record<string, string>, storage: StorageLike | null = store()) {
  const all = readAll(storage)
  const from = all[fromGroup]
  if (!from) return
  const moved = Object.fromEntries(Object.entries(from).map(([m, link]) => [idMap[m] ?? m, link]))
  writeAll({ ...all, [toGroup]: { ...moved, ...all[toGroup] } }, storage)
}
