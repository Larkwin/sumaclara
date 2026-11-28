// Share links open the web build at /t/<save id>. A link only works once the
// save is on the server, and only where a public web address is configured.
import { Share } from '@capacitor/share'

function shareBase(): string | null {
  const configured = import.meta.env.VITE_SHARE_URL as string | undefined
  if (configured) return configured.replace(/\/+$/, '')
  if (typeof location !== 'undefined' && location.protocol.startsWith('http')) return location.origin
  return null
}

export function shareUrl(saveId: string): string | null {
  const base = shareBase()
  return base ? `${base}/t/${saveId}` : null
}

/** Opens the share sheet, or copies the link where there is none. Returns what happened. */
export async function shareSave(saveId: string, title: string): Promise<'shared' | 'copied' | 'unavailable'> {
  const url = shareUrl(saveId)
  if (!url) return 'unavailable'
  const canShare = await Share.canShare()
    .then((r) => r.value)
    .catch(() => false)
  if (canShare) {
    try {
      await Share.share({ title, url })
    } catch {
      // Closed without sharing: nothing to report.
    }
    return 'shared'
  }
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'unavailable'
  }
}

/** Copies the link. */
export async function copyLink(saveId: string): Promise<'copied' | 'unavailable'> {
  const url = shareUrl(saveId)
  if (!url) return 'unavailable'
  try {
    await navigator.clipboard.writeText(url)
    return 'copied'
  } catch {
    return 'unavailable'
  }
}

/** A WhatsApp link that starts a message with the trace's title and link. */
export function whatsappUrl(saveId: string, title: string): string | null {
  const url = shareUrl(saveId)
  return url ? `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}` : null
}

/** The save id in a share link's path, if this page was opened from one. */
export function linkedSaveId(pathname: string): string | null {
  return pathname.match(/^\/t\/([\w-]+)\/?$/)?.[1] ?? null
}
