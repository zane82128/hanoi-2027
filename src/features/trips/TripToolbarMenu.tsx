import { ArrowLeft, Download, FileText, Printer } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

export default function TripToolbarMenu({ label, icon, children, variant }: { label: string; icon: ReactNode; children: ReactNode; variant?: "more" }) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) menu.current.open = false
    }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [])

  return <details ref={menu} className="trip-toolbar-menu" data-variant={variant} onKeyDown={event => {
    if (event.key !== 'Escape' || !event.currentTarget.open) return
    event.currentTarget.open = false
    event.currentTarget.querySelector('summary')?.focus()
  }}>
    <summary className="trip-tool-icon" aria-label={label} title={label}>{icon}</summary>
    <div className="trip-toolbar-popover">{children}</div>
  </details>
}

export function TripExportChoices({ onText, onPrint }: {onText:(button:HTMLButtonElement)=>void;onPrint:(button:HTMLButtonElement)=>void}) {
  const [expanded,setExpanded]=useState(false)
  const root=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    const menu=root.current?.closest('details')
    const reset=()=>{if(!menu?.open)setExpanded(false)}
    menu?.addEventListener('toggle',reset)
    return ()=>menu?.removeEventListener('toggle',reset)
  },[])
  useEffect(()=>{if(expanded)root.current?.querySelector<HTMLButtonElement>('.export-back')?.focus()},[expanded])
  return <div ref={root} className="trip-export-choices" data-expanded={expanded}>
    <button ref={trigger} type="button" aria-expanded={expanded} onClick={()=>setExpanded(true)}><Download size={22}/>匯出</button>
    {expanded && <div className="trip-export-panel">
      <button className="export-back" type="button" onClick={()=>{setExpanded(false);requestAnimationFrame(()=>trigger.current?.focus())}}><ArrowLeft size={19}/>匯出</button>
      <button type="button" onClick={event=>onText(event.currentTarget)}><FileText size={19}/>下載純文字</button>
      <button type="button" onClick={event=>onPrint(event.currentTarget)}><Printer size={19}/>列印或另存 PDF</button>
    </div>}
  </div>
}
