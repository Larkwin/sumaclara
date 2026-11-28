// A bottom sheet, as in the prototype: the screen dims, a panel rises with a
// handle, a small heading, a title, a few lines and its actions. Tapping the
// dimmed screen or Escape closes it.
import { useEffect, useRef } from 'react'

export interface SheetAction {
  label: string
  run: () => void
  primary?: boolean
}

export function Sheet(props: { kicker: string; title: string; body: string; actions: SheetAction[]; closeLabel: string; onClose: () => void }) {
  const { kicker, title, body, actions, closeLabel, onClose } = props
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="sheet-wrap">
      <button type="button" className="sheet-scrim" aria-label={closeLabel} onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" aria-hidden="true" />
        <span className="kicker">{kicker}</span>
        <h2 className="sheet-title">{title}</h2>
        <p className="sheet-body">{body}</p>
        <div className="sheet-actions">
          {actions.map((a, i) => (
            <button key={a.label} ref={i === 0 ? first : undefined} type="button" className={a.primary ? 'btn-primary' : 'btn-secondary'} onClick={a.run}>
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
