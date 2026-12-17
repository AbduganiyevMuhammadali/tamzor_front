import { reactive } from 'vue'

/* Tarmoq holati — yuqoridagi yuklanish chizig'i va "internet uzildi" xabari uchun (TizimHolati.vue).
 * Orqa fondagi davriy so'rovlar (navbat, bildirishnoma, jonli taxta) chiziqni yoqmaydi: faqat foydalanuvchi
 * biror narsa bosgan yoki sahifa ochilganidan keyin 1,5 soniya ichida boshlangan so'rovlar sanaladi. */
export const tarmoq = reactive({ soni: 0, onlayn: typeof navigator === 'undefined' ? true : navigator.onLine })

let harakat = Date.now()
const belgila = () => { harakat = Date.now() }
if (typeof window !== 'undefined') {
  for (const t of ['pointerdown', 'keydown', 'change']) window.addEventListener(t, belgila, { capture: true, passive: true })
  window.addEventListener('online', () => { tarmoq.onlayn = true })
  window.addEventListener('offline', () => { tarmoq.onlayn = false })
}

/** So'rov boshlandi. Qaytgan funksiya tugaganda chaqiriladi (ikki marta chaqirilsa ham bir marta sanaydi). */
export function sorovBoshlandi(majburiy = false) {
  if (majburiy) belgila()
  else if (Date.now() - harakat > 1500) return () => {}
  tarmoq.soni++
  let tugadi = false
  return () => { if (!tugadi) { tugadi = true; tarmoq.soni-- } }
}
