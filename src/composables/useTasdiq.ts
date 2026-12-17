import { reactive } from 'vue'

/* Tasdiqlash oynasi — brauzerning confirm()/prompt() oynasi o'rniga (TasdiqOynasi.vue, App.vue da bitta).
 *   if (!await tasdiqla('"Ali" o\'chirilsinmi? Tarixi saqlanadi.')) return
 *   if (!await tasdiqla({ sarlavha: 'Imzo majburiy qilinsinmi?', matn: '…', ha: 'Yoqish', tur: 'ogoh' })) return
 *   const sabab = await sababSora({ sarlavha: 'Rad etish sababi', … })   // null — bekor qilindi
 * Oddiy matn berilsa sarlavha (savol gapi), tur va tugma nomi o'zi aniqlanadi. */
export type TasdiqTur = 'xavf' | 'ogoh' | 'savol'
export interface TasdiqSoz { sarlavha?: string; matn?: string; ha?: string; yoq?: string; tur?: TasdiqTur; ikon?: string }

export const oyna = reactive({
  ochiq: false, sarlavha: '', matn: '', ha: '', yoq: '', tur: 'savol' as TasdiqTur, ikon: '',
  kiritish: false, qiymat: '', joy: '',
})
let hal: ((v: any) => void) | null = null

/* Gaplarga ajratish — qo'shtirnoq ichidagi nuqta (tovar/mijoz nomi) gap oxiri hisoblanmaydi */
function gaplar(s: string) {
  const q: string[] = []
  let b = '', ich = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!
    if (c === '"') ich = !ich
    if (c === '\n') { if (b.trim()) q.push(b.trim()); b = ''; continue }
    b += c
    if (!ich && '.?!'.includes(c) && (s[i + 1] === ' ' || s[i + 1] === undefined)) { q.push(b.trim()); b = '' }
  }
  if (b.trim()) q.push(b.trim())
  return q
}

function tahlil(s: string): Required<Omit<TasdiqSoz, 'yoq'>> {
  const g = gaplar(s)
  let i = g.findIndex(x => x.endsWith('?'))
  if (i < 0) i = 0
  const nofaol = /nofaol|faolsiz/i.test(g[i] || '')
  const ochir = !nofaol && /o'chir|olib tashla|tashlab yubor/i.test(g[i] || '')
  return {
    sarlavha: g[i] || s, matn: g.filter((_, k) => k !== i).join('\n'),
    ha: nofaol ? 'Faolsiz qilish' : /tashlab yubor/i.test(s) ? 'Tashlab yuborish' : ochir ? "O'chirish" : 'Davom etish',
    tur: ochir ? 'xavf' : nofaol || /kamomad|yetishma|saqlanmagan/i.test(s) ? 'ogoh' : 'savol',
    ikon: ochir && !/tashlab yubor/i.test(s) ? 'ochir' : '',
  }
}

function och(s: TasdiqSoz, kiritish: boolean, joy = '', qiymat = '') {
  hal?.(kiritish ? null : false)
  const tur = s.tur || 'savol'
  Object.assign(oyna, {
    ochiq: true, sarlavha: s.sarlavha || 'Davom etasizmi?', matn: s.matn || '', ha: s.ha || 'Davom etish', yoq: s.yoq || 'Bekor qilish',
    tur, ikon: s.ikon || (tur === 'savol' ? 'savol' : 'ogoh'), kiritish, qiymat, joy,
  })
  return new Promise<any>((r) => { hal = r })
}

export function tasdiqla(s: string | TasdiqSoz): Promise<boolean> {
  return och(typeof s === 'string' ? tahlil(s) : s, false)
}
export function sababSora(s: TasdiqSoz & { joy?: string; qiymat?: string }): Promise<string | null> {
  return och(s, true, s.joy, s.qiymat)
}
/** Oyna komponenti chaqiradi */
export function javob(ha: boolean) {
  const f = hal
  hal = null
  oyna.ochiq = false
  f?.(oyna.kiritish ? (ha ? oyna.qiymat.trim() : null) : ha)
}
