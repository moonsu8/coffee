import { describe, expect, it } from 'vitest'
import { SWATCHES, customCss, customPalette, dotColor, groupColor, hexToOklch, nonTextPairs, normalizeColor, oklch } from './color'
import { configOf, presetById } from './templates'
import { contrast, palettePairs, type ContrastPair } from './themes'

const SCHEMES = ['light', 'dark'] as const

/** 고정 시드라 실패하면 같은 색으로 다시 재현된다 */
function randomColors(n: number): string[] {
  let seed = 20261213
  const next = () => (seed = (seed * 48271) % 2147483647)
  return Array.from({ length: n }, () => '#' + (next() % 0x1000000).toString(16).padStart(6, '0'))
}
const EXTREMES = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#010101', '#fefefe', '#808080', '#777777']

const fails = (pairs: ContrastPair[], tag: string) =>
  pairs.filter((p) => contrast(p.fg, p.bg) < p.min).map((p) => `${tag} ${p.name} ${p.fg} on ${p.bg} = ${contrast(p.fg, p.bg).toFixed(2)} < ${p.min}`)

function failures(colors: string[]) {
  return colors.flatMap((c) =>
    SCHEMES.flatMap((s) => {
      const p = customPalette(c, s)
      return [...fails(palettePairs(p, s), `${c} ${s} 글자`), ...fails(nonTextPairs(p), `${c} ${s} 요소`)]
    }),
  )
}

describe('직접 고른 색의 대비: 글자 4.5:1, 테두리·윤곽·아이콘 3:1 (라이트·다크)', () => {
  it('견본은 서로 다른 24색', () => {
    expect(new Set(SWATCHES.map((s) => s.hex)).size).toBe(24)
    expect(new Set(SWATCHES.map((s) => s.label)).size).toBe(24)
    for (const s of SWATCHES) expect(normalizeColor(s.hex)).toBe(s.hex)
  })

  it('견본 24색', () => {
    expect(failures(SWATCHES.map((s) => s.hex))).toEqual([])
  })

  it('무작위 500색', () => {
    expect(failures(randomColors(500))).toEqual([])
  })

  it('극단값 (검정·흰색·원색·중간 회색)', () => {
    expect(failures(EXTREMES)).toEqual([])
  })

  it('요소 대비 짝은 모두 3:1, 글자 대비 짝은 4.5:1을 요구한다', () => {
    const p = customPalette('#3b7dd8', 'light')
    expect(nonTextPairs(p).every((x) => x.min === 3)).toBe(true)
    expect(palettePairs(p, 'light').every((x) => x.min === 4.5)).toBe(true)
  })
})

describe('팔레트 만들기', () => {
  it('포인트 색은 고른 색 그대로 (밝기가 범위 안일 때)', () => {
    for (const hex of ['#d9483b', '#3b7dd8', '#f2c94c']) expect(customPalette(hex, 'light').accent).toBe(hex)
  })

  it('남색은 버튼도 남색 + 흰 글자, 다크에서는 배경에 묻히지 않게 밝힌다', () => {
    const light = customPalette('#2f4a8a', 'light')
    expect([light.accent, light.onAccent]).toEqual(['#2f4a8a', '#ffffff'])
    expect(hexToOklch(customPalette('#2f4a8a', 'dark').accent).l).toBeGreaterThanOrEqual(0.57)
  })

  it('회색을 고르면 화면도 무채색', () => {
    for (const s of SCHEMES) {
      const p = customPalette('#808080', s)
      for (const v of Object.values(p)) expect(hexToOklch(v).c, v).toBeLessThan(0.01)
    }
  })

  it('모든 값이 #rrggbb, OKLCH 왕복이 원래 색을 돌려준다', () => {
    for (const s of SCHEMES) for (const v of Object.values(customPalette('#e86a9a', s))) expect(v).toMatch(/^#[0-9a-f]{6}$/)
    for (const { hex } of SWATCHES) {
      const { l, c, h } = hexToOklch(hex)
      expect(oklch(l, c, h)).toBe(hex)
    }
  })

  it('#rrggbb가 아닌 값은 색으로 쓰지 않는다 (서버에서 온 값이 CSS에 끼어들지 않게)', () => {
    for (const bad of ['red', '#fff', '#12345g', 'custom:#112233', '#112233;}body{display:none', 5, null, undefined]) expect(normalizeColor(bad)).toBeUndefined()
    expect(normalizeColor('#AABBCC')).toBe('#aabbcc')
    const config = configOf(presetById('custom'))
    expect(groupColor({ ...config, themeColor: '}x{' })).toBeUndefined()
    expect(customCss('}x{')).not.toContain('}x{')
  })

  it('색 점: 고른 색, 없으면 테마의 포인트 색', () => {
    expect(dotColor(configOf(presetById('clean')))).toBe('#5bc0eb')
    expect(dotColor({ ...configOf(presetById('custom')), themeColor: '#2f4a8a' })).toBe('#2f4a8a')
  })

  it('CSS는 data-theme="custom"에만 걸린다 (기본 테마 화면에 영향 없음)', () => {
    const css = customCss('#3b7dd8')
    expect(css).toContain('@media (prefers-color-scheme: dark)')
    for (const line of css.split('\n')) {
      const selectors = line.startsWith('@media') ? [line.slice(line.indexOf('{') + 1)] : line.slice(0, line.indexOf('{')).split(/,(?=:root)/)
      for (const s of selectors) expect(s.startsWith(':root[data-theme="custom"]'), s).toBe(true)
    }
    for (const sel of [':is(input, textarea).border-line', 'button.border-line', '.border-white\\/20', '.bg-caramel:not(:focus-visible)']) {
      expect(css).toContain(`:root[data-theme="custom"] ${sel}`)
    }
  })
})
