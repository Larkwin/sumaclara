// Whether to show the three first-run tips. Nothing is stored for this: the
// privacy policy promises nothing on the device before a save. The tips show
// to someone with no saves yet, once per session, and again when asked from
// How to read. (Tests set `__sumaclaraTipsSeen` on the page to start without them.)
type State = 'unset' | 'seen' | 'again'

let state: State = (globalThis as { __sumaclaraTipsSeen?: boolean }).__sumaclaraTipsSeen ? 'seen' : 'unset'

/** Show the tips? Not to someone who already has saves, unless they asked for them again. */
export function shouldShowTips(hasSaves: boolean): boolean {
  return state === 'again' || (state === 'unset' && !hasSaves)
}

/** Seen (Skip, Got it, Escape), or asked for again from How to read. */
export function setTipsSeen(seen: boolean): void {
  state = seen ? 'seen' : 'again'
}
