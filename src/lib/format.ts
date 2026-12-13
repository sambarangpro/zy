export const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`

/** "Rp 75rb" — untuk label gantung yang sempit. */
export const rupiahShort = (n: number) =>
  n >= 1000 ? `Rp ${Math.round(n / 1000)}rb` : `Rp ${Math.round(n)}`

export const uid = (prefix = 'id') => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))
