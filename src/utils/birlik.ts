/* MAHSULOT BIRLIGI (foydalanuvchi qarori 2026-12): bazadagi miqdor doim DONA (qop, blok, dona).
   Tovar `olchov_birligi` = 'kg' va `ogirlik` (1 donaning kg i) > 0 bo'lsa: "166 dona (498 kg)"; qolganlari: "166 dona".
   Tovarlar (id → olchov_birligi, ogirlik) bir marta /tovar dan yuklanadi va keshlanadi (nofaol tovarlar ham).
   Qatorda olchov_birligi/ogirlik kelsa — o'shasi ishlatiladi. Shablon miqdorMatn ni chaqirsa ro'yxat o'zi yuklanadi
   va kelgach sahifa qayta chiziladi (shallowRef). */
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

/** 1 donaning kg i (faqat kg li tovar uchun), aks holda 0 */
export function donaKg(t: TovarRef): number {
  const m = xarita.value   // reaktiv bog'lanish — yuklangach qayta chiziladi
  if (!vaqt || Date.now() - vaqt >= MUDDAT) birliklarYukla()
  let b: Birlik | undefined
  if (t && typeof t === 'object') {
    if (t.ogirlik != null && t.ogirlik !== '') b = { olchov_birligi: t.olchov_birligi ?? t.olchov, ogirlik: t.ogirlik }
    else if (t.tovar_id != null) b = m.get(Number(t.tovar_id))   // `id` ataylab olinmaydi: qatorda u tovar emas, qator id si bo'lishi mumkin
  } else if (t != null && t !== '') b = m.get(Number(t))
  if (!b || String(b.olchov_birligi || '').trim().toLowerCase() !== 'kg') return 0
  return Math.max(0, son(b.ogirlik))
}

/** "166 dona (498 kg)" yoki "166 dona" */
export function miqdorMatn(dona: unknown, t?: TovarRef): string {
  const kg = donaKg(t)
  return `${miqFmt(dona)} dona${kg > 0 ? ` (${miqFmt(son(dona) * kg)} kg)` : ''}`
}

/** Faqat kg qismi: "(498 kg)" / "" — miqdor va "dona" alohida chiziladigan joylar uchun */
export function kgQavs(dona: unknown, t?: TovarRef): string {
  const kg = donaKg(t)
  return kg > 0 ? `(${miqFmt(son(dona) * kg)} kg)` : ''
}

/** Kiritish maydoni ostidagi ishora: "≈ 498 kg" / "" (miqdor bo'sh yoki tovar kg emas) */
export function kgIshora(dona: unknown, t?: TovarRef): string {
  const kg = donaKg(t)
  return kg > 0 && son(dona) > 0 ? `= ${miqFmt(son(dona) * kg)} kg` : ''
}
