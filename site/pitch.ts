// The pitch deck's bundled fonts, so /pitch makes no third-party requests.
// The deck's own styles and script are inline in site/pitch.html; this module
// adds the pitch remote to the big screen and the presenter's phone, and runs
// after the inline script (module scripts are deferred).
import '@fontsource/fraunces/latin-400.css'
import '@fontsource/source-serif-4/latin-400.css'
import '@fontsource/source-serif-4/latin-600.css'
import { parseRemote, startFollowing, startRemote } from './pitch-remote.ts'

// /api on the site's own host; the stand-in server in local runs and tests.
const api = import.meta.env.VITE_SYNC_URL || '/api'

let stop: (() => void) | undefined
function route() {
  stop?.()
  stop = undefined
  const deck = window.pitchDeck
  if (!deck) return
  if (deck.view() === 'present') stop = startFollowing(deck, api)
  const remote = deck.view() === 'remote' ? parseRemote(location.hash) : null
  if (remote) stop = startRemote(deck, api, remote)
}
addEventListener('hashchange', route)
route()
