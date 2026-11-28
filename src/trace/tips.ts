// Whether the three first-run tips have been seen. A convenience on this
// device only: if storage is unavailable the tips simply show again.
const KEY = 'sumaclara.tipsDone'
let seen: boolean | undefined

export function tipsSeen(): boolean {
  if (seen !== undefined) return seen
  try {
    seen = localStorage.getItem(KEY) === '1'
  } catch {
    seen = false
  }
  return seen
}

export function setTipsSeen(value: boolean): void {
  seen = value
  try {
    if (value) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // Remembered for this session only.
  }
}
