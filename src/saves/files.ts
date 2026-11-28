// Where saves live on the device. The app uses Capacitor's file system (native
// files on a phone, IndexedDB in a browser); tests use the in-memory version.
export interface Files {
  read(path: string): Promise<string | null>
  write(path: string, data: string): Promise<void>
  remove(path: string): Promise<void>
}

export function memoryFiles(initial: Record<string, string> = {}): Files & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    read: async (path) => data.get(path) ?? null,
    write: async (path, value) => {
      data.set(path, value)
    },
    remove: async (path) => {
      data.delete(path)
    },
  }
}
