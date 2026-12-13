/**
 * "직접 만들기" 그룹의 대표 색(config.themeColor) 하나에서 라이트·다크 팔레트를 만든다. 순수 함수만 있다.
 * - 색조·채도는 고른 색에서 가져오고, 밝기는 토큰마다 정해 둔다(OKLCH). 회색을 고르면 화면도 무채색.
 * - 만든 뒤 대비를 검사해 모자라면 밝기를 옮긴다: 글자 4.5:1, 테두리·윤곽·아이콘 3:1.
 * - 커피를 포함한 기본 테마 8개(themes.ts)는 건드리지 않는다. themeColor가 없으면 여기를 거치지 않는다.
 */
import type { GroupConfig } from '../types'
import { contrast, mix, paletteVars, themeOf, type ContrastPair, type Palette } from './themes'

/** 견본 24색 (무지개 16 · 파스텔 5 · 무채색·갈색 3) */
export const SWATCHES: { hex: string; label: string }[] = [
  { hex: '#d9483b', label: '빨강' },
  { hex: '#e8663d', label: '주홍' },
  { hex: '#e08e45', label: '주황' },
  { hex: '#e5a33a', label: '호박' },
  { hex: '#f2c94c', label: '노랑' },
  { hex: '#8a9a3b', label: '올리브' },
  { hex: '#7cb342', label: '연두' },
  { hex: '#3f9b52', label: '초록' },
  { hex: '#1f9e8f', label: '청록' },
  { hex: '#4fb3e0', label: '하늘' },
  { hex: '#3b7dd8', label: '파랑' },
  { hex: '#2f4a8a', label: '남색' },
  { hex: '#5b5bd6', label: '청보라' },
  { hex: '#8b5cc7', label: '보라' },
  { hex: '#b04a9c', label: '자주' },
  { hex: '#e86a9a', label: '분홍' },
  { hex: '#f4a6a6', label: '파스텔 분홍' },
  { hex: '#f9c89b', label: '파스텔 살구' },
  { hex: '#b7e0b0', label: '파스텔 연두' },
  { hex: '#a8d8f0', label: '파스텔 하늘' },
  { hex: '#c9b8ee', label: '파스텔 보라' },
  { hex: '#6b6f76', label: '회색' },
  { hex: '#2f3136', label: '먹색' },
  { hex: '#8d6e63', label: '갈색' },
]

export const normalizeColor = (v: unknown): string | undefined => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined)

/** 설정에 담긴 대표 색. 서버에서 온 값은 검증 전이라 화면에 쓰기 전에 항상 이 함수를 거친다 */
export const groupColor = (c: GroupConfig): string | undefined => normalizeColor(c.themeColor)

/** 그룹을 구분하는 색 점: 고른 색, 없으면 테마의 포인트 색 */
export const dotColor = (c: GroupConfig): string => groupColor(c) ?? themeOf(c.themeId).light.accent

/* ───────── OKLCH ───────── */

const toLinear = (s: number) => (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)
const toGamma = (l: number) => (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055)

export function hexToOklch(hex: string): { l: number; c: number; h: number } {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => toLinear(v / 255))
  const x = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const y = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const z = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * x + 0.793617785 * y - 0.0040720468 * z
  const A = 1.9779984951 * x - 2.428592205 * y + 0.4505937099 * z
  const B = 0.0259040371 * x + 0.7827717662 * y - 0.808675766 * z
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) }
}

function toLinearRgb(l: number, c: number, h: number): number[] {
  const [a, b] = [c * Math.cos(h), c * Math.sin(h)]
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ]
}

/** OKLCH → #rrggbb. 화면에 없는 색이면 채도를 줄여 맞춘다 */
export function oklch(l: number, c: number, h: number): string {
  const L = Math.min(1, Math.max(0, l))
  let chroma = c
  let rgb = toLinearRgb(L, chroma, h)
  while (chroma > 0.001 && rgb.some((v) => v < -0.0005 || v > 1.0005)) rgb = toLinearRgb(L, (chroma *= 0.94), h)
  return '#' + rgb.map((v) => Math.round(Math.min(1, Math.max(0, toGamma(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('')
}

/** fg가 모든 bg에 대해 min 이상이 되도록 밝기만 옮긴다 (어느 쪽으로도 안 되면 검정·흰색) */
function fit(fg: string, bgs: string[], min: number): string {
  const worst = (c: string) => Math.min(...bgs.map((bg) => contrast(c, bg)))
  if (worst(fg) >= min) return fg
  const darker = worst('#000000') > worst('#ffffff')
  const { l, c, h } = hexToOklch(fg)
  for (let next = l; darker ? next > 0 : next < 1; ) {
    next += darker ? -0.01 : 0.01
    const out = oklch(next, c, h)
    if (worst(out) >= min) return out
  }
  return darker ? '#000000' : '#ffffff'
}

/* ───────── 팔레트 ───────── */

export interface CustomPalette extends Palette {
  outline: string // 입력칸·테두리 버튼의 윤곽
  select: string // 선택 표시(테두리·링)와 포인트색 면의 가장자리, 포커스 표시
  heroOutline: string // 진한 면 위 버튼 윤곽
}

export function customPalette(color: string, scheme: 'light' | 'dark'): CustomPalette {
  const hex = normalizeColor(color) ?? themeOf('coffee').light.accent
  const { l, c, h } = hexToOklch(hex)
  const k = Math.min(c / 0.15, 1) // 채도 비율: 무채색이면 0
  const tint = (L: number, C: number) => oklch(L, C * k, h)
  const light = scheme === 'light'

  const bg = light ? tint(0.975, 0.012) : tint(0.19, 0.016)
  const surface = light ? tint(0.993, 0.006) : tint(0.24, 0.022)
  const surface2 = light ? tint(0.945, 0.024) : tint(0.285, 0.028)
  const faces = [surface, bg, surface2]
  const deep = oklch(light ? 0.32 : 0.31, Math.min(c, 0.1), h)

  // 포인트 색은 고른 색 그대로. 배경에 묻히는 아주 밝은(다크는 아주 어두운) 색만 밝기를 당긴다
  const [lo, hi] = light ? [0.3, 0.86] : [0.58, 0.86]
  const accent = l < lo ? oklch(lo, c, h) : l > hi ? oklch(hi, c, h) : hex
  const darkText = oklch(0.2, Math.min(c, 0.04), h)
  const onAccent = contrast('#ffffff', accent) >= 4.5 ? '#ffffff' : contrast(darkText, accent) >= 4.5 ? darkText : '#000000'

  const selected = [mix(accent, surface2, 0.15), mix(accent, surface2, 0.3)]
  const white = (alpha: number) => mix('#ffffff', deep, alpha)

  return {
    bg,
    surface,
    surface2,
    ink: fit(light ? tint(0.27, 0.06) : tint(0.94, 0.02), [...faces, ...selected], 4.5),
    ink2: fit(light ? tint(0.46, 0.065) : tint(0.77, 0.04), [...faces, mix('#000000', surface2, 0.05)], 4.5),
    line: light ? tint(0.9, 0.035) : tint(0.35, 0.035),
    deep,
    accent,
    accentInk: fit(oklch(light ? 0.48 : 0.8, Math.min(c, 0.13), h), faces, 4.5),
    onAccent,
    heroInk: fit(tint(0.975, 0.01), [deep, white(0.1), white(0.15)], 4.5),
    heroInk2: fit(tint(0.86, 0.05), [deep, white(0.05)], 4.5),
    heroAccent: fit(oklch(0.81, Math.min(c, 0.13), h), [deep, white(0.08)], 4.5),
    heroSurface: light ? surface : tint(0.993, 0.006),
    outline: fit(light ? tint(0.64, 0.045) : tint(0.56, 0.045), faces, 3),
    select: fit(accent, faces, 3),
    heroOutline: fit(tint(0.68, 0.04), [deep, white(0.1)], 3),
  }
}

/** 글자가 아닌 요소(테두리·윤곽·선택 표시·아이콘)의 대비 짝. 모두 3:1 이상이어야 한다 */
export function nonTextPairs(p: CustomPalette): ContrastPair[] {
  const faces = [['카드', p.surface], ['배경', p.bg], ['보조면', p.surface2]] as const
  const pair = (name: string, fg: string, bg: string): ContrastPair => ({ name, fg, bg, min: 3 })
  return [
    ...faces.map(([n, bg]) => pair(`입력칸·버튼 윤곽 / ${n}`, p.outline, bg)),
    ...faces.map(([n, bg]) => pair(`선택 표시·가장자리·포커스 / ${n}`, p.select, bg)),
    ...faces.map(([n, bg]) => pair(`아이콘 / ${n}`, p.ink2, bg)),
    pair('포인트색 위 아이콘', p.onAccent, p.accent),
    pair('진한 면 버튼 윤곽', p.heroOutline, p.deep),
    pair('진한 면 반투명 버튼 윤곽', p.heroOutline, mix('#ffffff', p.deep, 0.1)),
    pair('진한 면 아이콘', p.heroInk2, p.deep),
    pair('진한 면 포인트 아이콘', p.heroAccent, p.deep),
    pair('포인트 아이콘 / 카드', p.accentInk, p.surface),
  ]
}

/* ───────── CSS ───────── */

export function customVars(color: string, scheme: 'light' | 'dark'): Record<string, string> {
  const p = customPalette(color, scheme)
  return { ...paletteVars(p, scheme), '--outline': p.outline, '--select': p.select, '--hero-outline': p.heroOutline }
}

const ROOT = ':root[data-theme="custom"]'

/**
 * 직접 고른 색일 때만 걸리는 규칙. 컴포넌트의 클래스는 그대로 두어 기본 테마(커피 포함) 화면은 바뀌지 않는다.
 * 포인트색 면에는 3:1 가장자리를 넣는다(고른 색 자체는 바꾸지 않으려고). 진한 면 위는 --hero-outline.
 */
const EDGE_RULES = [
  [':is(input, textarea).border-line, button.border-line', 'border-color:var(--outline)'],
  ['.border-white\\/20', 'border-color:var(--hero-outline)'],
  ['.border-caramel', 'border-color:var(--select)'],
  ['.ring-caramel', '--tw-ring-color:var(--select)'],
  ['.outline-caramel', 'outline-color:var(--select)'],
  ['.bg-caramel:not(:focus-visible)', 'outline:1.5px solid var(--select);outline-offset:-1.5px'],
  ['.text-hero-ink .bg-caramel:not(:focus-visible)', 'outline-color:var(--hero-outline)'],
  ['button.bg-espresso:not(:focus-visible)', 'outline:1px solid var(--outline);outline-offset:-1px'],
  ['[role="tab"][aria-selected="true"] > .absolute', 'outline:1px solid var(--outline)'],
  ['input:is([type="checkbox"], [type="radio"])', 'accent-color:var(--select)'],
  [':focus-visible', 'outline-color:var(--select)'],
  ['.text-hero-ink :focus-visible', 'outline-color:var(--hero-outline)'],
] as const

export function customCss(color: string): string {
  const block = (vars: Record<string, string>) => `${ROOT}{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}`
  const rules = EDGE_RULES.map(([sel, body]) => `${sel.split(/, (?![^()\[]*[)\]])/).map((s) => `${ROOT} ${s}`).join(',')}{${body}}`)
  return [block(customVars(color, 'light')), `@media (prefers-color-scheme: dark){${block(customVars(color, 'dark'))}}`, ...rules].join('\n')
}
