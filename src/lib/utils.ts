import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Gabungkan class Tailwind tanpa bentrok (standar shadcn). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Nama di tengah kalimat: hanya huruf pertamanya yang dikecilkan ("Saku PDH" jadi "saku PDH"). */
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** Layar sentuh (HP/tablet): petunjuk memakai "ketuk/dua jari", bukan "klik kanan". */
export const isTouch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
