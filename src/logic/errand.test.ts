import { describe, expect, it } from 'vitest'
import { loadInitialData, KEY, SHADOW_KEY, parseAppData, type StorageLike } from '../lib/data'
import { FutureVersionError, migrate, serialize } from '../lib/migrate'
import { richCoffeeGroup } from '../lib/testing'
import { parseSnapshot } from '../remote/snapshot'
import { SCHEMA_VERSION, type Group, type GroupConfig } from '../types'
import v4Raw from './fixtures/v4-all-templates.json'
import v4Views from './fixtures/v4-views.json'
import { editGroup, groupToView, newGroup, termsOf } from './groups'
import { getNextBuyer } from './nextBuyer'
import { configOf, presetById } from './templates'
import { applyOps, diffGroups, groupToRows, rowsToGroup } from './remote-map'
import { isSplit, usesMoney } from './rules'

class Memory implements StorageLike {
  map = new Map<string, string>()
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => void this.map.set(k, v)
  removeItem = (k: string) => void this.map.delete(k)
}

const config: GroupConfig = {
  presetId: 'errand',
  actionLabel: '사 왔어요',
  fairness: 'count',
  settle: 'split',
  orders: true,
  memoPlaceholder: 'm',
  shareFormat: '☕',
  themeId: 'coffee',
}
const errand = (): Group => ({
  ...newGroup('g-err', { name: '커피 심부름', emoji: '☕', config, schedule: 'weekdays' }),
  members: richCoffeeGroup().members,
  records: richCoffeeGroup().records,
  coffee: richCoffeeGroup().coffee,
})

/** v4 견본(v4 코드로 만든 파일)의 그룹을 지금 코드로 옮겨도 그대로인지 */
describe('v4 → v5: 기존 그룹은 그대로 보인다', () => {
  const out = migrate(v4Raw)

  it('버전만 올라가고 모든 템플릿 그룹의 값이 완전히 같다', () => {
    expect(out.schemaVersion).toBe(SCHEMA_VERSION)
    expect(out.groups).toEqual(v4Raw.groups)
    expect(out.updatedAt).toBe(v4Raw.updatedAt)
  })
  it('화면이 보는 값(GroupView)도 v4 때와 같다', () => {
    expect(JSON.parse(JSON.stringify(out.groups.map(groupToView)))).toEqual(v4Views)
  })
  it('처음 옮길 때 원본을 backup-before-v5에 한 번 보관하고, v4 메인+v4 shadow는 질문 없이 옮긴다', async () => {
    const st = new Memory()
    const raw = JSON.stringify(v4Raw)
    st.setItem(KEY, raw)
    st.setItem(SHADOW_KEY, raw)
    const r = await loadInitialData(st, async () => out)
    expect(r.recovery).toBeUndefined()
    expect(r.blocked).toBeUndefined()
    expect(st.getItem('coffee-duty:backup-before-v5')).toBe(raw)
    expect(st.getItem('coffee-duty:backup-before-v4')).toBeNull() // v4 원본을 옛 백업 키에 덮지 않는다
  })
  it('v4 앱은 v5 저장본을 미래 버전으로 보고 읽지 않는다 (표식 members 유지)', () => {
    const saved = JSON.parse(serialize(out))
    expect(saved.members).toEqual([])
    expect(saved.schemaVersion).toBeGreaterThan(4) // v4 앱의 SCHEMA_VERSION은 4
    expect(() => migrate({ ...saved, schemaVersion: SCHEMA_VERSION + 1 })).toThrow(FutureVersionError)
  })
})

describe('심부름 설정의 저장·정규화', () => {
  it('저장 → 다시 읽기에서 설정·주문·가격표가 그대로다', () => {
    const g = errand()
    const back = parseAppData(JSON.parse(serialize({ schemaVersion: SCHEMA_VERSION, groups: [g], updatedAt: 1 })))
    expect(back.groups[0]).toEqual(g)
    expect(isSplit(back.groups[0].config) && usesMoney(back.groups[0].config)).toBe(true)
    expect(back.groups[0].coffee!.priceList).toHaveLength(1)
  })
  it('새 심부름 그룹: 주문·가격표를 갖고 금액 기본은 상세, 당번 기준은 횟수', () => {
    const v = groupToView(newGroup('n', { name: 'n', emoji: '☕', config, schedule: 'weekdays' }))
    expect(v.hasOrders).toBe(true)
    expect(v.template).toBe('general') // 커피 수지·당번 기준(차액)은 켜지지 않는다
    expect(v.settings).toMatchObject({ buyerRule: 'count', defaultPriceMode: 'detail' })
  })
  it("쏘기(money) 그룹에 settle이 섞여 있으면 무시한다", () => {
    const g = richCoffeeGroup()
    const d = { schemaVersion: SCHEMA_VERSION, updatedAt: 1, groups: [{ ...g, config: { ...g.config, settle: 'split' } }] }
    expect(migrate(d).groups[0].config).toEqual(g.config)
  })
  it('서버 행 변환 왕복에서도 그대로다', () => {
    const g = errand()
    expect(rowsToGroup(groupToRows(g))).toEqual(g)
  })
})

/**
 * settle을 모르는 옛 앱(v4)이 서버 그룹을 저장해도 config의 모르는 필드와 주문·가격표가 지워지지 않는다.
 * 옛 앱에게 이 설정은 "모르는 필드가 있는 횟수 그룹"이다. 그래서 settle 대신 모르는 이름(future)으로 같은 상황을 만든다.
 */
describe('모르는 설정 필드는 서버 저장에서 지워지지 않는다', () => {
  const source = errand()
  const rows = groupToRows(source)
  const asOld = { ...rows.group.config, settle: undefined, future: { keep: 1 } } as unknown as GroupConfig
  const serverRows = { ...rows, group: { ...rows.group, config: asOld } }
  const read = () => rowsToGroup(parseSnapshot(JSON.parse(JSON.stringify(serverRows))))

  it('읽은 그룹의 config에 모르는 필드가 남아 있다', () => {
    expect((read().config as unknown as { future: unknown }).future).toEqual({ keep: 1 })
  })
  it('기록·이름을 고쳐도 config는 보내지 않고, 주문·가격표를 지우는 작업이 없다', () => {
    const before = read()
    const after = editGroup({ ...before, records: [...before.records, { date: '2026-11-30', memberId: 'm1' }] }, { name: '새 이름' })
    const ops = diffGroups(before, after)
    expect(ops.find((o) => o.kind === 'group')).toEqual({ kind: 'group', id: before.id, patch: { name: '새 이름' } })
    expect(ops.filter((o) => o.kind === 'delete')).toEqual([])
    expect(ops.some((o) => o.kind === 'upsert' && (o.table === 'orders' || o.table === 'prices'))).toBe(false)
    const applied = applyOps(serverRows, ops)
    expect(applied.group.config).toEqual(asOld)
    expect(applied.orders).toEqual(rows.orders)
    expect(applied.prices).toEqual(rows.prices)
  })
  it('config를 통째로 바꾸는 작업이 생겨도 모르는 필드를 함께 보낸다', () => {
    const before = read()
    const after = { ...before, config: { ...before.config, actionLabel: '했어요' } }
    const patch = diffGroups(before, after)[0] as unknown as { patch: { config: Record<string, unknown> } }
    expect(patch.patch.config.future).toEqual({ keep: 1 })
  })
})

describe('커피 심부름 템플릿', () => {
  const p = presetById('errand')
  it('버튼 [사 왔어요], 횟수 기준, 주문 사용, 저장 설정에 settle', () => {
    expect(configOf(p)).toMatchObject({ actionLabel: '사 왔어요', fairness: 'count', settle: 'split', orders: true })
    expect(termsOf(configOf(p))).toMatchObject({ doneBtn: '사 왔어요', otherBtn: '다른 사람이 사 왔어요' })
  })
  it('당번은 횟수 기준이고, 금액이 있어도 차액은 순번에 영향을 주지 않는다', () => {
    const v = groupToView({
      ...newGroup('n', { name: 'n', emoji: '☕', config: configOf(p), schedule: 'weekdays' }),
      members: [{ id: 'a', name: 'A', order: 1 }, { id: 'b', name: 'B', order: 2 }],
      records: [{ date: '2026-12-07', memberId: 'a', pricing: { mode: 'detail', total: 100000, lines: [{ memberId: 'b', menu: '아메리카노', temp: 'ice', price: 100000 }] } }],
    })
    expect(v.settings.buyerRule).toBe('count')
    expect(getNextBuyer('2026-12-08', v)?.id).toBe('b')
  })
})
