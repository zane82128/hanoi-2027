import { useEffect, useRef, type ReactNode } from 'react'

export default function TripToolbarMenu({ label, icon, children }: { label: string; icon: ReactNode; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) menu.current.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])

  return <details ref={menu} className="trip-toolbar-menu" onKeyDown={event => {
    if (event.key !== 'Escape' || !event.currentTarget.open) return
    event.currentTarget.open = false
    event.currentTarget.querySelector('summary')?.focus()
  }}>
    <summary className="trip-tool-icon" aria-label={label} title={label}>{icon}</summary>
    <div className="trip-toolbar-popover">{children}</div>
  </details>
}
