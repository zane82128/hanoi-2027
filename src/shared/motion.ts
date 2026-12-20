import { flushSync } from 'react-dom'
import { useLayoutEffect, useRef } from 'react'

/** Close a native modal after its interruptible visual exit. */
export function closeDialog(dialog: HTMLDialogElement | null, action?: () => void) {
  if (!dialog?.open || dialog.dataset.closing === 'true') return
  dialog.dataset.closing = 'true'
  const finish = () => {
    if (!dialog.isConnected || !dialog.open) return
    dialog.close()
    delete dialog.dataset.closing
    action?.()
  }
  // Flush styles so CSS transitions are in the animation list, including a retargeted entrance.
  void getComputedStyle(dialog).opacity
  const animations = dialog.getAnimations().filter(animation => animation.playState !== 'finished')
  if (!animations.length) finish()
  else void Promise.allSettled(animations.map(animation => animation.finished)).then(finish)
}

let activeTransition: ViewTransition | undefined

/** Keep the old and new page in the same visual context; rapid actions skip the old snapshot. */
export function transitionView(action: () => void, direction?: 'forward' | 'back', scope: 'content' | 'route' = 'content', afterUpdate?: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    action()
    if (afterUpdate) window.requestAnimationFrame(afterUpdate)
    return
  }
  activeTransition?.skipTransition()
  const root = document.documentElement
  root.dataset.motionDirection = direction ?? 'neutral'
  root.dataset.motionScope = scope
  const transition = document.startViewTransition(() => {
    flushSync(action)
    afterUpdate?.()
  })
  activeTransition = transition
  void transition.finished.catch(() => {}).finally(() => {
    if (activeTransition === transition) {
      activeTransition = undefined
      delete root.dataset.motionDirection
      delete root.dataset.motionScope
    }
  })
}

/** FLIP the existing list rows after React updates their order or height. */
export function useListMotion(key: string) {
  const list = useRef<HTMLOListElement>(null)
  const previous = useRef<{ key: string; positions: Map<string, number> } | null>(null)
  useLayoutEffect(() => {
    const root = list.current
    if (!root) { previous.current = null; return }
    const rows = [...root.querySelectorAll<HTMLElement>(':scope > [data-motion-id]')]
    const next = new Map(rows.map(row => [row.dataset.motionId!, row.offsetTop]))
    const before = previous.current
    previous.current = { key, positions: next }
    if (!before || before.key !== key || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const style = getComputedStyle(root)
    const duration = parseFloat(style.getPropertyValue('--motion-layout'))
    const easing = style.getPropertyValue('--ease-out').trim()
    for (const row of rows) {
      const id = row.dataset.motionId!
      const old = before.positions.get(id)
      const current = next.get(id)!
      const animation = row.getAnimations().find(item => item.id === 'trip-layout')
      const offset = animation ? new DOMMatrixReadOnly(getComputedStyle(row).transform === 'none' ? undefined : getComputedStyle(row).transform).m42 : 0
      if (old === current) continue
      animation?.cancel()
      const frames = old === undefined
        ? [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }]
        : [{ transform: `translateY(${old - current + offset}px)` }, { transform: 'none' }]
      const motion = row.animate(frames, { duration, easing })
      motion.id = 'trip-layout'
    }
  })
  return list
}

/** Leave a non-interactive visual copy while the remaining rows move into place. */
export function animateRemoval(row: HTMLElement | null) {
  if (!row?.parentElement || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const list = row.parentElement
  const clone = row.cloneNode(true) as HTMLElement
  clone.removeAttribute('id')
  clone.removeAttribute('data-motion-id')
  clone.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'))
  clone.setAttribute('aria-hidden', 'true')
  clone.inert = true
  const style = getComputedStyle(row)
  Object.assign(clone.style, {
    position: 'absolute', top: `${row.offsetTop}px`, left: `${row.offsetLeft}px`,
    width: `${row.offsetWidth}px`, height: `${row.offsetHeight}px`, margin: '0',
    zIndex: '2', pointerEvents: 'none',
  })
  list.append(clone)
  const animation = clone.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.98)' }],
    { duration: parseFloat(style.getPropertyValue('--motion-standard')), easing: style.getPropertyValue('--ease-out').trim() })
  void animation.finished.catch(() => {}).finally(() => clone.remove())
}

export function revealElement(element: HTMLElement | null, block: ScrollLogicalPosition = 'nearest') {
  element?.scrollIntoView({ block, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })
}
