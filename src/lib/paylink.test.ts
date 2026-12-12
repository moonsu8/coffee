import { describe, expect, it } from 'vitest'
import { planImport } from '../logic/remote-map'
import { SCHEMA_VERSION } from '../types'
import { saveData, type StorageLike } from './data'
import { serialize } from './migrate'
import { copyPayLinks, normalizePayLink, PAY_LINKS_KEY, readPayLink, writePayLink } from './paylink'
import { richCoffeeGroup } from './testing'

class Memory implements StorageLike {
  map = new Map<string, string>()
  getItem = (k: string) => this.map.get(k) ?? null
  setItem = (k: string, v: string) => void this.map.set(k, v)
  removeItem = (k: string) => void this.map.delete(k)
}
const LINK = 'https://pay.example.com/abc123'

describe('송금 링크: 이 기기에만', () => {
  it('https 주소만 받는다 (계좌번호·다른 주소는 거절)', () => {
    expect(normalizePayLink(`  ${LINK} `)).toBe(LINK)
    for (const bad of ['', '110-123-456789', '국민 110123456789', 'http://pay.example.com/a', 'javascript:alert(1)', 'https://a', 'https://u:p@pay.example.com/', `https://pay.example.com/${'a'.repeat(300)}`])
      expect(normalizePayLink(bad)).toBeNull()
  })
  it('멤버별로 따로 저장하고, 비우면 지운다. 잘못된 값은 기존 값을 덮지 않는다', () => {
    const st = new Memory()
    expect(writePayLink('g', 'a', LINK, st)).toBe(true)
    expect(writePayLink('g', 'b', LINK + '2', st)).toBe(true)
    expect(writePayLink('g', 'a', '계좌 123', st)).toBe(false)
    expect([readPayLink('g', 'a', st), readPayLink('g', 'b', st), readPayLink('other', 'a', st)]).toEqual([LINK, LINK + '2', ''])
    writePayLink('g', 'a', '', st)
    expect(readPayLink('g', 'a', st)).toBe('')
    expect(readPayLink('g', 'b', st)).toBe(LINK + '2')
  })
  it('내보내기 JSON·shadow·서버로 올리는 값에 들어가지 않는다', () => {
    const st = new Memory()
    const g = richCoffeeGroup()
    const data = { schemaVersion: SCHEMA_VERSION, groups: [g], updatedAt: 1 }
    writePayLink(g.id, 'm1', LINK, st)
    saveData(data, st)
    for (const [key, value] of st.map) if (key !== PAY_LINKS_KEY) expect(value).not.toContain('pay.example.com')
    expect(serialize(data, 2)).not.toContain('pay.example.com')
    expect(JSON.stringify(planImport(g, 'k'))).not.toContain('pay.example.com')
  })
  it('서버로 옮기면 새 그룹·멤버 id로 이어진다', () => {
    const st = new Memory()
    writePayLink('local', 'm1', LINK, st)
    copyPayLinks('local', 'remote', { m1: 'uuid-1' }, st)
    expect(readPayLink('remote', 'uuid-1', st)).toBe(LINK)
  })
  it('읽을 수 없는 저장값은 없는 것으로 본다', () => {
    const st = new Memory()
    st.setItem(PAY_LINKS_KEY, '{{')
    expect(readPayLink('g', 'a', st)).toBe('')
  })
})
