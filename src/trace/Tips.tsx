// The three first-run tips, over the first trace someone opens: the drawing,
// a label, the lenses. Each rings what it explains. Skip, Next, or Escape.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { t, tf, type Locale, type MessageKey } from '../i18n/index.ts'

const STEPS: { target: string; title: MessageKey; body: MessageKey }[] = [
  { target: '.stage-box', title: 'tips.1.title', body: 'tips.1.body' },
  { target: '.part-label', title: 'tips.2.title', body: 'tips.2.body' },
  { target: '.lensbar', title: 'tips.3.title', body: 'tips.3.body' },
]
const GAP = 12

interface Box {
  left: number
  top: number
  width: number
  height: number
}

export function Tips({ locale, onDone }: { locale: Locale; onDone: () => void }) {
  const [n, setN] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [cardTop, setCardTop] = useState<number | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const step = STEPS[n]
  const last = n === STEPS.length - 1

  // Ring the step's target, and put the card below it, or above if there's no room.
  useLayoutEffect(() => {
    const measure = () => {
      const el = document.querySelector(step.target)
      const r = el?.getBoundingClientRect()
      const b = r ? { left: r.left - 4, top: r.top - 4, width: r.width + 8, height: r.height + 8 } : null
      setBox(b)
      const h = card.current?.offsetHeight ?? 180
      const below = b ? b.top + b.height + GAP : 0
      const above = b ? b.top - GAP - h : 0
      setCardTop(!b ? Math.max(GAP, (innerHeight - h) / 2) : below + h <= innerHeight - GAP ? below : above >= GAP ? above : Math.max(GAP, innerHeight - h - GAP))
    }
    measure()
    // Labels settle after the parts move apart; measure again once they have.
    const late = setTimeout(measure, 700)
    addEventListener('resize', measure)
    return () => {
      clearTimeout(late)
      removeEventListener('resize', measure)
    }
  }, [step.target])

  // Focus the card's main button once the card is placed (hidden until then).
  const placed = cardTop !== null
  useEffect(() => {
    if (placed) next.current?.focus()
  }, [n, placed])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onDone()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onDone])

  return (
    <div className="tips">
      {box && <div className="tips-ring" style={box} aria-hidden="true" />}
      <div
        ref={card}
        className="tips-card"
        role="dialog"
        aria-modal="true"
        aria-label={t(locale, 'tips.label')}
        style={{ top: cardTop ?? undefined, visibility: cardTop === null ? 'hidden' : undefined }}
      >
        <span className="kicker">{tf(locale, 'tips.kicker', { n: n + 1 })}</span>
        <p className="tips-title">{t(locale, step.title)}</p>
        <p className="tips-body">{t(locale, step.body)}</p>
        <div className="tips-actions">
          <button type="button" className="btn-ghost" onClick={onDone}>
            {t(locale, 'tips.skip')}
          </button>
          <button ref={next} type="button" className="btn-primary" onClick={() => (last ? onDone() : setN(n + 1))}>
            {t(locale, last ? 'tips.done' : 'tips.next')}
          </button>
        </div>
      </div>
    </div>
  )
}
