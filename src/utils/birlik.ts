/* MAHSULOT BIRLIGI (2026-12-17, foydalanuvchi aniqlashtirdi): miqdor bazada tovarning O'Z birligida —
   kg tovarda son kg ning o'zi. Ko'rinish: kg tovar "479 kg", dona tovar "479 dona", litr — "5 litr" (bo'sh — "dona").
   Og'irlikka ko'paytirilmaydi; kgQavs/kgIshora endi bo'sh qaytaradi (eski chaqiruvlar uchun qoldirilgan).
   Tovarlar (id → olchov_birligi) bir marta /tovar dan yuklanadi va keshlanadi; qatorda olchov_birligi/olchov kelsa — o'shasi. */
import { shallowRef } from 'vue'
// @ts-ignore — api.js tiplanmagan
import { api } from '@/api/api'

export interface Birlik { olchov_birligi?: string | null; ogirlik?: number | string | null }
type TovarRef = number | string | null | undefined | (Birlik & { tovar_id?: number | string | null; olchov?: string | null })

const MUDDAT = 5 * 60_000   // sozlamada tovar o'zgarsa — 5 daqiqada yangilanadi
const xarita = shallowRef<Map<number, Birlik>>(new Map())
let vaqt = 0
let jarayon: Promise<void> | null = null

/** Tovarlar birligini yuklaydi (keshdan). majburiy — keshni chetlab qayta so'raydi. Chek kabi sinxron joydan oldin await qiling. */
export function birliklarYukla(majburiy = false): Promise<void> {
  if (jarayon) return jarayon
  if (!majburiy && vaqt && Date.now() - vaqt < MUDDAT) return Promise.resolve()
  jarayon = (async () => {
    const m = new Map<number, Birlik>()
    for (let page = 1, pages = 1; page <= pages && page <= 50; page++) {
      const d: any = await api.get(`/tovar?limit=1000&page=${page}`)
      for (const t of (d?.data || [])) m.set(Number(t.id), { olchov_birligi: t.olchov_birligi, ogirlik: t.ogirlik })
      pages = Number(d?.pages) || 1
    }
    xarita.value = m; vaqt = Date.now()
  })().catch(() => { vaqt = Date.now() - MUDDAT + 30_000 }).finally(() => { jarayon = null })   // xato — 30 s dan keyin qayta urinadi
  return jarayon
}

const son = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
export const miqFmt = (v: unknown) => son(v).toLocaleString('ru-RU', { maximumFractionDigits: 3 })

/** Tovar birligi: qatordagi olchov_birligi/olchov yoki tovar_id/id bo'yicha keshdan; topilmasa "dona" */
export function birlikOl(t: TovarRef): string {
  const m = xarita.value   // reaktiv bog'lanish — yuklangach qayta chiziladi
  if (!vaqt || Date.now() - vaqt >= MUDDAT) birliklarYukla()
  let o: string | null | undefined
  if (t && typeof t === 'object') {
    o = t.olchov_birligi ?? t.olchov
    if (!o && t.tovar_id != null) o = m.get(Number(t.tovar_id))?.olchov_birligi   // `id` ataylab olinmaydi: qator id si bo'lishi mumkin
  } else if (t != null && t !== '') o = m.get(Number(t))?.olchov_birligi
  return String(o || '').trim() || 'dona'
}

/** Eski chaqiruvlar uchun: og'irlik endi ishlatilmaydi */
export function donaKg(_t: TovarRef): number { return 0 }

/** "479 kg" / "479 dona" */
export function miqdorMatn(dona: unknown, t?: TovarRef): string {
  return `${miqFmt(dona)} ${birlikOl(t)}`
}

/** Eski chaqiruvlar uchun — endi bo'sh */
export function kgQavs(_dona: unknown, _t?: TovarRef): string { return '' }

/** Eski chaqiruvlar uchun — endi bo'sh */
export function kgIshora(_dona: unknown, _t?: TovarRef): string { return '' }
