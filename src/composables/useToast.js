import { reactive } from 'vue'

/* Bildirishnomalar — butun tizimda bitta joy (AppToast.vue chizadi). Sahifa o'zining toastini yasamaydi.
 *   const toast = useToast();  toast.success('Saqlandi', 'Ali do\'koni')
 *   xabarBer('Saqlandi', 'ok' | 'ogoh' | 'xato')   — bir qatorli qisqa xabar */
const toasts = reactive([])
const taymer = new Map()
let idSeq = 0
const MUDDAT = { success: 3800, info: 4500, warning: 6500, error: 7500 }
const ENG_KOP = 4

function yurgiz(t) {
  clearTimeout(taymer.get(t.id))
  t.boshi = Date.now()
  taymer.set(t.id, setTimeout(() => remove(t.id), t.qoldi))
}

function add({ type = 'info', title, message = '', duration }) {
  const muddat = duration || MUDDAT[type] || 4500
  // Aynan shu xabar hali ekranda — ikkinchisini chiqarmaymiz, sonini oshirib vaqtini yangilaymiz
  const bor = toasts.find(t => t.type === type && t.title === title && t.message === message)
  if (bor) { bor.soni++; bor.qoldi = muddat; bor.duration = muddat; yurgiz(bor); return }
  const id = ++idSeq
  toasts.push({ id, type, title, message, duration: muddat, qoldi: muddat, boshi: 0, soni: 1, toxtadi: false })
  while (toasts.length > ENG_KOP) remove(toasts[0].id)
  yurgiz(toasts[toasts.length - 1])
}

function remove(id) {
  clearTimeout(taymer.get(id)); taymer.delete(id)
  const i = toasts.findIndex(t => t.id === id)
  if (i !== -1) toasts.splice(i, 1)
}

/* Sichqoncha ustida turganda xabar yopilmaydi — o'qib olishga ulgurish uchun */
function toxtat(t) { if (t.toxtadi) return; clearTimeout(taymer.get(t.id)); t.qoldi = Math.max(1200, t.qoldi - (Date.now() - t.boshi)); t.toxtadi = true }
function davom(t) { if (!t.toxtadi) return; t.toxtadi = false; yurgiz(t) }

const TUR = { ok: 'success', success: 'success', err: 'error', error: 'error', xato: 'error', ogoh: 'warning', warning: 'warning', info: 'info' }
export function xabarBer(matn, tur = 'ok', muddat) { add({ type: TUR[tur] || 'info', title: String(matn), duration: muddat }) }

const bor = (type) => (title, message = '') => add({ type, title, message })
const api = { toasts, remove, toxtat, davom, success: bor('success'), error: bor('error'), warning: bor('warning'), info: bor('info') }
export function useToast() { return api }
