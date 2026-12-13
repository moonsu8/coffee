import { describe, expect, it } from 'vitest'
import { KEY, SHADOW_KEY, loadInitialData, saveData, type StorageLike } from '../lib/data'
import { migrate, serialize } from '../lib/migrate'
import { THEME_COLOR_KEY, THEME_KEY, readStoredTheme, writeStoredTheme } from '../lib/theme'
import { SCHEMA_VERSION } from '../types'
import v6Raw from './fixtures/v6-all-templates.json'
import { withGroupEdited } from './groups'
import { diffGroups, groupToImport, groupToRows, rowsToGroup } from './remote-map'

class Memory implements StorageLike {
  map = new Map<string, string>()
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => void this.map.set(k, v)
  removeItem = (k: string) => void this.map.delete(k)
}

describe('v6 → v7: 버전만 올라간다', () => {
  const out = migrate(v6Raw)

  it('값이 그대로이고 themeColor를 만들지 않는다', () => {
    expect(v6Raw.schemaVersion).toBe(6)
    expect(out.schemaVersion).toBe(SCHEMA_VERSION)
    expect(out.groups).toEqual(v6Raw.groups)
    expect(out.updatedAt).toBe(v6Raw.updatedAt)
    expect(JSON.stringify(out.groups)).not.toContain('themeColor')
  })

  it('원본을 backup-before-v7에 한 번 보관한다', async () => {
    const st = new Memory()
    const raw = JSON.stringify(v6Raw)
    st.setItem(KEY, raw)
    st.setItem(SHADOW_KEY, raw)
    const r = await loadInitialData(st, async () => out)
    expect(r.recovery).toBeUndefined()
    expect(st.getItem('coffee-duty:backup-before-v7')).toBe(raw)
    expect(st.getItem('coffee-duty:backup-before-v6')).toBeNull()
  })
})

describe('config.themeColor', () => {
  const root = migrate(v6Raw)
  const id = root.groups[root.groups.length - 1].id
  const colored = withGroupEdited(root, id, { themeColor: '#3B7DD8' }, 2)
  const group = colored.groups.find((g) => g.id === id)!

  it('저장·다시 읽기에서 유지되고 다른 값과 다른 그룹은 그대로', () => {
    expect(group.config.themeColor).toBe('#3b7dd8')
    expect(migrate(JSON.parse(serialize(colored)))).toEqual(colored)
    expect(colored.groups.slice(0, -1)).toEqual(root.groups.slice(0, -1))
  })

  it('null이면 지우고, 값을 넘기지 않으면 그대로', () => {
    expect(withGroupEdited(colored, id, { name: '새 이름' }).groups.at(-1)!.config.themeColor).toBe('#3b7dd8')
    expect('themeColor' in withGroupEdited(colored, id, { themeColor: null }).groups.at(-1)!.config).toBe(false)
  })

  it('형식이 틀린 값은 읽을 때 버린다', () => {
    const bad = { ...colored, groups: colored.groups.map((g) => ({ ...g, config: { ...g.config, themeColor: 'red;}' } })) }
    expect(JSON.stringify(migrate(JSON.parse(serialize(bad))))).not.toContain('themeColor')
  })

  it('서버: 색을 바꾸면 config가 전송되고, 다른 것만 바꾸면 config는 보내지 않는다', () => {
    const before = root.groups.at(-1)!
    expect(diffGroups(before, group)).toEqual([{ kind: 'group', id, patch: { config: group.config } }])
    expect(rowsToGroup(groupToRows(group)).config.themeColor).toBe('#3b7dd8')
    const renamed = diffGroups(group, { ...group, name: '새 이름' })
    expect(renamed).toEqual([{ kind: 'group', id, patch: { name: '새 이름' } }])
  })
})

describe('첫 화면용 테마 저장값은 이 기기에만 있다', () => {
  it('전용 키에만 쓰고 다시 읽는다', () => {
    const st = new Memory()
    writeStoredTheme('clean', '#112233', st)
    expect([...st.map.keys()].sort()).toEqual([THEME_KEY, THEME_COLOR_KEY].sort())
    expect(readStoredTheme(st)).toEqual({ id: 'clean', color: '#112233' })
    writeStoredTheme('coffee', undefined, st)
    expect(st.map.has(THEME_COLOR_KEY)).toBe(false)
    expect(readStoredTheme(st)).toEqual({ id: 'coffee' })
  })

  it('저장 데이터·shadow·내보내기 JSON·서버 전송에 섞이지 않는다', () => {
    const st = new Memory()
    // 데이터에는 색이 없는데 기기 저장값에는 있는 상황: 어디에도 따라 나가면 안 된다
    writeStoredTheme('walk', '#abcdef', st)
    const data = migrate(v6Raw)
    saveData(data, st)
    const g = data.groups[0]
    const sent = [st.getItem(KEY), st.getItem(SHADOW_KEY), serialize(data, 2), JSON.stringify(groupToRows(g)), JSON.stringify(groupToImport(g, 'key'))]
    for (const text of sent) {
      expect(text).not.toContain('#abcdef')
      expect(text).not.toContain('coffee-duty:theme')
      expect(text).not.toContain('themeColor')
    }
    expect(st.getItem(THEME_COLOR_KEY)).toBe('#abcdef') // 데이터 저장이 기기 값을 건드리지도 않는다
  })
})
