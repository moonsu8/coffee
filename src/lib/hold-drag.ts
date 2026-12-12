import type { DragControls } from 'framer-motion'
import { useCallback, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'

const HOLD_MS = 300
/** 누른 채 이보다 많이 움직이면 스크롤하려는 것으로 본다 */
const MOVE_TOLERANCE = 8

/**
 * 순서 바꾸기 손잡이: 터치는 0.3초쯤 꾹 눌러야 드래그가 시작되고, 그 전에 움직이면 평소처럼 스크롤된다.
 * 마우스는 스크롤과 겹치지 않으므로 바로 시작한다.
 * 손잡이에는 `touch-action: pan-y`를 두고, 드래그가 시작된 뒤의 touchmove만 막아 화면이 밀리지 않게 한다.
 */
export function useHoldDrag(controls: DragControls) {
  const [holding, setHolding] = useState(false)
  const active = useRef(false)
  const pending = useRef<{ timer: number; x: number; y: number } | null>(null)
  const node = useRef<HTMLElement | null>(null)

  const cancelPending = useCallback(() => {
    if (pending.current) window.clearTimeout(pending.current.timer)
    pending.current = null
  }, [])

  const release = useCallback(() => {
    cancelPending()
    active.current = false
    setHolding(false)
    window.removeEventListener('pointerup', release)
    window.removeEventListener('pointercancel', release)
  }, [cancelPending])

  useEffect(() => release, [release])

  // React의 touch 이벤트는 passive라 preventDefault가 안 되어 직접 붙인다
  const ref = useCallback((el: HTMLElement | null) => {
    const block = (e: TouchEvent) => {
      if (active.current && e.cancelable) e.preventDefault()
    }
    node.current?.removeEventListener('touchmove', block)
    node.current = el
    el?.addEventListener('touchmove', block, { passive: false })
  }, [])

  const start = (e: PointerEvent) => {
    active.current = true
    setHolding(true)
    controls.start(e)
  }

  return {
    holding,
    handleProps: {
      ref,
      onPointerDown: (e: ReactPointerEvent) => {
        if (e.button !== 0) return
        release()
        window.addEventListener('pointerup', release)
        window.addEventListener('pointercancel', release)
        const native = e.nativeEvent
        if (e.pointerType === 'mouse') return start(native)
        pending.current = {
          x: e.clientX,
          y: e.clientY,
          timer: window.setTimeout(() => {
            pending.current = null
            start(native)
          }, HOLD_MS),
        }
      },
      onPointerMove: (e: ReactPointerEvent) => {
        const p = pending.current
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE) cancelPending()
      },
      // 길게 눌렀을 때 뜨는 브라우저 메뉴 막기
      onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
    },
  }
}
