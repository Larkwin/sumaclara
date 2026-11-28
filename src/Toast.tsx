// A short confirmation that drops in at the top, with a check mark, as in the
// prototype. One look for every toast in the app.

/** How long a toast stays. */
export const TOAST_MS = 2200

export function Toast({ text }: { text: string }) {
  return (
    <div className="toast" role="status">
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path d="M3.5 9.5l3.5 3.5 7.5-8" fill="none" stroke="currentColor" strokeWidth="2" />
      </svg>
      <span>{text}</span>
    </div>
  )
}
