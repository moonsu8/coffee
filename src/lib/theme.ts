import { THEME_IDS, type ThemeId } from '../types'
import { customCss, customPalette, normalizeColor } from '../logic/color'
import { themeCss, themeOf } from '../logic/themes'
import type { StorageLike } from './data'

/** 마지막으로 본 그룹의 테마. 기기별 화면 상태라 데이터와 분리해 저장한다 (첫 화면이 깜빡이지 않게 React보다 먼저 적용) */
export const THEME_KEY = 'coffee-duty:theme'

const isThemeId = (v: unknown): v is ThemeId => (THEME_IDS as readonly unknown[]).includes(v)

/** 직접 고른 색. 테마 id와 마찬가지로 이 기기에만 두고 앱 데이터·내보내기·서버에는 섞지 않는다 */
export const THEME_COLOR_KEY = 'coffee-duty:theme-color'

function deviceStorage(): StorageLike | null {
  try {
    return localStorage
  } catch {
    return null
  }
}

export function readStoredTheme(storage: StorageLike | null = deviceStorage()): { id: ThemeId; color?: string } {
  try {
    const v = storage?.getItem(THEME_KEY)
    const color = normalizeColor(storage?.getItem(THEME_COLOR_KEY))
    return { id: isThemeId(v) ? v : 'coffee', ...(color ? { color } : {}) }
  } catch {
    return { id: 'coffee' }
  }
}

export function writeStoredTheme(id: ThemeId, color: string | undefined, storage: StorageLike | null = deviceStorage()) {
  try {
    storage?.setItem(THEME_KEY, id)
    if (color) storage?.setItem(THEME_COLOR_KEY, color)
    else storage?.removeItem(THEME_COLOR_KEY)
  } catch {
    /* 저장 실패는 무시 */
  }
}

/** 커피 외 테마의 CSS 변수 블록을 한 번 주입한다 (커피는 index.css가 기본값) */
export function installThemeStyles() {
  if (document.getElementById('theme-css')) return
  const el = document.createElement('style')
  el.id = 'theme-css'
  el.textContent = themeCss()
  document.head.appendChild(el)
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

let fadeTimer: number | undefined

/**
 * 앱 최상위(html)의 data-theme을 바꾸고 meta theme-color도 맞춘다.
 * animate이면 300ms 동안 색 전환을 켠다(prefers-reduced-motion이면 즉시).
 */
export function applyTheme(id: ThemeId, animate = true, themeColor?: string) {
  const root = document.documentElement
  const color = normalizeColor(themeColor)
  const name = color ? 'custom' : id
  if (root.dataset.theme === name && root.dataset.themeColor === color) {
    writeStoredTheme(id, color) // 색이 같고 그림·문구 테마만 다른 그룹일 수 있다
    return
  }
  if (animate && !reduced()) {
    root.classList.add('theme-fade')
    window.clearTimeout(fadeTimer)
    fadeTimer = window.setTimeout(() => root.classList.remove('theme-fade'), 380)
  }
  if (color) {
    let el = document.getElementById('theme-custom')
    if (!el) {
      el = document.createElement('style')
      el.id = 'theme-custom'
      document.head.appendChild(el)
    }
    el.textContent = customCss(color)
    root.dataset.themeColor = color
  } else delete root.dataset.themeColor
  root.dataset.theme = name
  const t = color ? { light: customPalette(color, 'light'), dark: customPalette(color, 'dark') } : themeOf(id)
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
    const dark = (m.getAttribute('media') ?? '').includes('dark')
    m.setAttribute('content', (dark ? t.dark : t.light).bg)
  })
  writeStoredTheme(id, color)
}
