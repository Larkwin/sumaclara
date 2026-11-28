import { Network } from '@capacitor/network'
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { Saves } from './saves.ts'

/** Re-renders whenever the saves change. */
export function useSaves(saves: Saves): number {
  return useSyncExternalStore(saves.subscribe, () => saves.version)
}

/** Whether the device has a connection. Uses the native status on a phone, the browser's elsewhere. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine))
  useEffect(() => {
    let alive = true
    Network.getStatus()
      .then((s) => alive && setOnline(s.connected))
      .catch(() => {})
    const handle = Network.addListener('networkStatusChange', (s) => setOnline(s.connected))
    return () => {
      alive = false
      void handle.then((h) => h.remove())
    }
  }, [])
  return online
}
