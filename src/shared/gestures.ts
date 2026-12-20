import { useEffect, useRef, type PointerEvent, type MouseEvent, type RefObject } from 'react'

export const gestureSlop = 10
export const actionWidth = 76
const holdDuration = 350

interface GestureOptions {
  axis: 'x' | 'y'
  move: (distance: number) => void
  end: (distance: number, velocity: number, cancelled: boolean) => void
  hold?: (event: { x: number; y: number }) => void
  holdMove?: (x: number, y: number) => void
  holdEnd?: (cancelled: boolean) => void
}

/** Native scrolling wins until a horizontal gesture or a deliberate hold is recognized. */
export function useGesture(options: GestureOptions) {
  const latest = useRef(options)
  latest.current = options
  const active = useRef<{ id: number; x: number; y: number; time: number; mode: 'pending' | 'drag' | 'hold'; timer?: ReturnType<typeof setTimeout>; element: HTMLElement } | null>(null)
  const suppress = useRef(false)
  useEffect(() => () => clearTimeout(active.current?.timer), [])
  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0 || active.current || (event.target as Element).closest('a,input,textarea,select,[data-gesture-ignore]')) return
    if (event.pointerType === 'touch' && (event.clientX < 18 || event.clientX > innerWidth - 18)) return
    suppress.current = false
    const state = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now(), mode: 'pending' as 'pending' | 'drag' | 'hold', element: event.currentTarget, timer: undefined as ReturnType<typeof setTimeout> | undefined }
    active.current = state
    if (latest.current.hold && (event.pointerType !== 'touch' || (event.target as Element).closest('[data-sort-handle]'))) state.timer = setTimeout(() => {
      if (active.current !== state) return
      state.mode = 'hold'
      state.element.setPointerCapture(state.id)
      suppress.current = true
      latest.current.hold?.({ x: state.x, y: state.y })
    }, holdDuration)
  }
  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const state = active.current
    if (!state || event.pointerId !== state.id) return
    const dx = event.clientX - state.x, dy = event.clientY - state.y
    if (state.mode === 'hold') { latest.current.holdMove?.(event.clientX, event.clientY); return }
    const [distance, cross] = latest.current.axis === 'x' ? [dx, dy] : [dy, dx]
    if (state.mode === 'pending') {
      if (Math.max(Math.abs(distance), Math.abs(cross)) < gestureSlop) return
      clearTimeout(state.timer)
      if (Math.abs(cross) >= Math.abs(distance)) { active.current = null; return }
      state.mode = 'drag'
      state.element.setPointerCapture(state.id)
      suppress.current = true
    }
    latest.current.move(distance)
  }
  function finish(event: PointerEvent<HTMLElement>, cancelled: boolean) {
    const state = active.current
    if (!state || event.pointerId !== state.id) return
    active.current = null
    clearTimeout(state.timer)
    if (state.element.hasPointerCapture(state.id)) state.element.releasePointerCapture(state.id)
    if (state.mode === 'hold') latest.current.holdEnd?.(cancelled)
    if (state.mode === 'drag') {
      const distance = latest.current.axis === 'x' ? event.clientX - state.x : event.clientY - state.y
      latest.current.end(distance, distance / Math.max(1, performance.now() - state.time), cancelled)
    }
  }
  return { onPointerDown, onPointerMove, onPointerUp: (event: PointerEvent<HTMLElement>) => finish(event, false), onPointerCancel: (event: PointerEvent<HTMLElement>) => finish(event, true), onLostPointerCapture: (event: PointerEvent<HTMLElement>) => { if (event.target === event.currentTarget) finish(event, true) }, onPointerLeave: (event: PointerEvent<HTMLElement>) => { if (active.current?.mode === 'pending') finish(event, true) }, onClickCapture: (event: MouseEvent<HTMLElement>) => { if (suppress.current && event.detail !== 0) { suppress.current = false; event.preventDefault(); event.stopPropagation() } } }
}

export function useSheetGesture(dialog: RefObject<HTMLDialogElement | null>, dismiss: () => void) {
  return useGesture({ axis: 'y', move(distance) {
    if (dialog.current && innerWidth < 640) { dialog.current.dataset.dragging = 'true'; dialog.current.style.transform = `translateY(${Math.max(0, distance)}px)` }
  }, end(distance, velocity, cancelled) {
    const element = dialog.current
    if (!element || innerWidth >= 640) return
    delete element.dataset.dragging
    element.style.removeProperty('transform')
    if (!cancelled && (distance > 100 || (distance > 35 && velocity > .5))) dismiss()
  } })
}
