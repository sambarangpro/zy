import { useCallback, useRef, useState } from 'react'

/**
 * Riwayat Urungkan/Ulangi.
 * - `update(next)`  : ubah & catat satu langkah.
 * - `preview(next)` : ubah tanpa mencatat (saat menyeret / menggeser slider).
 * - `commit()`      : catat hasil preview sebagai satu langkah.
 * - `amend(fn)`     : lengkapi langkah yang sekarang tanpa langkah baru (hasil hitungan penampil 3D).
 */
export function useHistory<T>(initial: T, limit = 80) {
  const [present, setPresent] = useState(initial)
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])
  const anchor = useRef<T | null>(null) // keadaan sebelum preview dimulai
  const presentRef = useRef(present)
  presentRef.current = present
  const [, force] = useState(0)
  /** Sedang preview (menyeret / menggeser slider), belum dicatat. */
  const [previewing, setPreviewing] = useState(false)

  const push = (prev: T) => {
    past.current.push(prev)
    if (past.current.length > limit) past.current.shift()
    future.current = []
  }

  const update = useCallback((next: T | ((prev: T) => T)) => {
    const prev = anchor.current ?? presentRef.current
    const value = typeof next === 'function' ? (next as (p: T) => T)(presentRef.current) : next
    anchor.current = null
    push(prev)
    presentRef.current = value
    setPresent(value)
    setPreviewing(false)
  }, [])

  const preview = useCallback((next: T | ((prev: T) => T)) => {
    if (anchor.current === null) {
      anchor.current = presentRef.current
      setPreviewing(true)
    }
    const value = typeof next === 'function' ? (next as (p: T) => T)(presentRef.current) : next
    presentRef.current = value
    setPresent(value)
  }, [])

  const commit = useCallback(() => {
    if (anchor.current === null) return
    if (anchor.current !== presentRef.current) push(anchor.current)
    anchor.current = null
    setPreviewing(false)
    force((n) => n + 1)
  }, [])

  const amend = useCallback((fn: (prev: T) => T) => {
    const value = fn(presentRef.current)
    if (value === presentRef.current) return
    presentRef.current = value
    setPresent(value)
  }, [])

  const undo = useCallback(() => {
    commit()
    const prev = past.current.pop()
    if (prev === undefined) return
    future.current.push(presentRef.current)
    presentRef.current = prev
    setPresent(prev)
  }, [commit])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (next === undefined) return
    past.current.push(presentRef.current)
    presentRef.current = next
    setPresent(next)
  }, [])

  const reset = useCallback((value: T) => {
    past.current = []
    future.current = []
    anchor.current = null
    presentRef.current = value
    setPresent(value)
    setPreviewing(false)
  }, [])

  return {
    present,
    update,
    preview,
    commit,
    amend,
    undo,
    redo,
    reset,
    canUndo: past.current.length > 0 || anchor.current !== null,
    previewing,
    canRedo: future.current.length > 0,
  }
}
