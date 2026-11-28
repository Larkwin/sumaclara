// The app's one Saves. Without VITE_SYNC_URL, saves stay on the device.
import { capacitorFiles } from './capacitorFiles.ts'
import { Saves } from './saves.ts'
import { httpSync, noSync } from './sync.ts'

const syncUrl = import.meta.env.VITE_SYNC_URL as string | undefined

export const saves = new Saves(capacitorFiles(), syncUrl ? httpSync(syncUrl) : noSync)
