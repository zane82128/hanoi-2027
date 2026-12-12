import { useState } from 'react'

export function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key)
      return saved === null ? initial : JSON.parse(saved) as T
    } catch {
      return initial
    }
  })
  const [storageError, setStorageError] = useState(false)
  function save(next: T) {
    setValue(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }
  return [value, save, storageError] as const
}
