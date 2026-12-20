import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { useListMotion } from '../../shared/motion'
import type { TripStop } from './trips'

interface DragState {
  id: number; origin: number; target: number; startY: number; y: number; scrollY: number
  row: HTMLElement; rows: HTMLElement[]; centers: number[]; distance: number; frame: number; moved: boolean
}

export function StopOrderList({ stops, reorder }: { stops: TripStop[]; reorder: (stop: TripStop, target: number) => void }) {
  const [menu, setMenu] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const list = useListMotion(`sort-${revision}`)
  const active = useRef<DragState | null>(null)
  const suppressClick = useRef(false)
  useEffect(() => () => { if (active.current) cancelAnimationFrame(active.current.frame) }, [])

  function update(state: DragState) {
    const displacement = state.y - state.startY + window.scrollY - state.scrollY
    const center = state.centers[state.origin] + displacement
    state.target = state.centers.filter((value, index) => index !== state.origin && center > value).length
    state.row.style.translate = `0 ${displacement}px`
    for (const [index, row] of state.rows.entries()) {
      if (index === state.origin) continue
      const shift = index > state.origin && index <= state.target ? -state.distance : index < state.origin && index >= state.target ? state.distance : 0
      row.style.translate = `0 ${shift}px`
    }
  }
  function start(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (!event.isPrimary || event.button !== 0 || active.current) return
    const root = list.current
    if (!root) return
    const rows = [...root.querySelectorAll<HTMLElement>(':scope > [data-motion-id]')]
    const row = rows[index]
    if (!row) return
    suppressClick.current = false
    rows.forEach(item => item.getAnimations().forEach(animation => { if (animation.id === 'trip-layout') animation.cancel() }))
    const gap = parseFloat(getComputedStyle(root).rowGap) || 0
    const state: DragState = { id: event.pointerId, origin: index, target: index, startY: event.clientY, y: event.clientY, scrollY: window.scrollY, row, rows, centers: rows.map(item => item.getBoundingClientRect().top + item.offsetHeight / 2), distance: row.offsetHeight + gap, frame: 0, moved: false }
    active.current = state
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  function move(event: PointerEvent<HTMLButtonElement>) {
    const state = active.current
    if (!state || state.id !== event.pointerId) return
    state.y = event.clientY
    if (!state.moved) {
      if (Math.abs(state.y - state.startY) < 5) return
      state.moved = true; suppressClick.current = true
      state.row.dataset.sorting = 'true'
      const tick = () => {
        if (active.current !== state) return
        const edge = 100
        const scroll = state.y < edge ? -Math.min(15, (edge - state.y) / 5) : state.y > innerHeight - edge ? Math.min(15, (state.y - innerHeight + edge) / 5) : 0
        if (scroll) window.scrollBy({ top: scroll, behavior: 'instant' })
        update(state)
        state.frame = requestAnimationFrame(tick)
      }
      tick()
    } else update(state)
  }
  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const state = active.current
    if (!state || state.id !== event.pointerId) return
    active.current = null; cancelAnimationFrame(state.frame)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if (!state.moved) return
    state.rows.forEach(row => row.style.removeProperty('translate'))
    delete state.row.dataset.sorting
    if (!cancelled && state.target !== state.origin) {
      setMenu(null)
      setRevision(value => value + 1)
      reorder(stops[state.origin], state.target)
    }
  }
  return <ol ref={list} className="trip-sort-list" aria-label="調整行程順序">
    {stops.map((stop, index) => <li key={stop.id} data-motion-id={stop.id}>
      <div className="trip-sort-row">
        <button type="button" className="trip-sort-grip" aria-label={`排序：${stop.title || '未命名項目'}`} aria-expanded={menu === stop.id} title="拖曳排序，點擊顯示上下移動" onPointerDown={event => start(event, index)} onPointerMove={move} onPointerUp={event => finish(event)} onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)} onClick={event => {
          if (suppressClick.current && event.detail !== 0) { suppressClick.current = false; return }
          setMenu(current => current === stop.id ? null : stop.id)
        }}><GripVertical size={26} aria-hidden="true" /></button>
        <div className="trip-sort-copy"><time>{stop.time || '未定'}</time><strong>{stop.title || '未命名項目'}</strong></div>
      </div>
      {menu === stop.id && <div className="trip-sort-options"><button type="button" disabled={index === 0} onClick={() => reorder(stop, index - 1)}><ArrowUp size={18} />上移</button><button type="button" disabled={index === stops.length - 1} onClick={() => reorder(stop, index + 1)}><ArrowDown size={18} />下移</button></div>}
    </li>)}
  </ol>
}
