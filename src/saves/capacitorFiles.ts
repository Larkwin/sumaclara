// Saves in the app's private data folder. iOS can clear webview storage, but
// not this folder, so saved traces keep opening offline.
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { Files } from './files.ts'

export function capacitorFiles(): Files {
  return {
    async read(path) {
      try {
        const res = await Filesystem.readFile({ path, directory: Directory.Data, encoding: Encoding.UTF8 })
        return typeof res.data === 'string' ? res.data : await res.data.text()
      } catch {
        return null
      }
    },
    async write(path, data) {
      await Filesystem.writeFile({ path, data, directory: Directory.Data, encoding: Encoding.UTF8, recursive: true })
    },
    async remove(path) {
      try {
        await Filesystem.deleteFile({ path, directory: Directory.Data })
      } catch {
        // Already gone.
      }
    },
  }
}
