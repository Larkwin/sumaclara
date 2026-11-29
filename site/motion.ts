// The site's scenes play once, the first time they come into view: watched
// elements get .in, which the stylesheet uses to draw lines on, bring labels
// in and run the highlighter. Numbers marked data-count count up from zero to
// the figure already written in the page.
//
// Without motion (reduced motion asked for, or no script) nothing is hidden:
// everything is in place from the start and nothing counts.
import type { Locale } from '../src/i18n/index.ts'
import { animating } from './base.ts'

let generation = 0

/** Stops every count in progress, leaving each element as it is (the language switch rewrites them). */
export function stopCounts() {
  generation++
}

/** Count an element's figure up from zero, then leave its own text in place. */
export function countUp(el: HTMLElement, locale: Locale) {
  const text = el.textContent ?? ''
  const found = text.match(/\d(?:[\d.,   ]*\d)?/)
  if (!animating() || !found || found.index === undefined) return
  const spanish = locale !== 'en'
  const digits = found[0].replace(/[   ]/g, '')
  const point = spanish ? ',' : '.'
  const grouping = spanish ? '.' : ','
  const [whole, fraction = ''] = digits.split(grouping).join('').split(point)
  const target = Number(`${whole}.${fraction || 0}`)
  if (!Number.isFinite(target)) return

  const before = text.slice(0, found.index)
  const after = text.slice(found.index + found[0].length)
  const format = new Intl.NumberFormat(locale, { minimumFractionDigits: fraction.length, maximumFractionDigits: fraction.length })
  const mine = generation
  const start = performance.now()
  const duration = 1400
  const step = (now: number) => {
    if (mine !== generation) return
    const k = Math.min(1, (now - start) / duration)
    if (k >= 1) {
      el.textContent = text
      return
    }
    el.textContent = before + format.format(target * (1 - Math.pow(1 - k, 3))) + after
    requestAnimationFrame(step)
  }
  el.textContent = before + format.format(0) + after
  requestAnimationFrame(step)
}

/**
 * Marks each element .in the first time a quarter of it is in view (at once
 * without motion), and calls onSeen then.
 */
export function watch(elements: Iterable<Element>, onSeen?: (el: Element) => void) {
  const list = [...elements]
  if (!animating()) {
    for (const el of list) {
      el.classList.add('in')
      onSeen?.(el)
    }
    return
  }
  const seen = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.classList.add('in')
        seen.unobserve(e.target)
        onSeen?.(e.target)
      }
    },
    { threshold: 0.25 },
  )
  for (const el of list) seen.observe(el)
}
