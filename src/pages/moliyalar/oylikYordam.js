/* Oylik (KPI) sahifasi uchun umumiy yordamchilar: formatlash va backend sabab kodlarining matni.
   Hisob-kitob yo'q — summalar backenddan (utils/kpiOylik.utils.js) keladi. */

/** Butun so'm, minglik bo'sh joy bilan */
export const fmtSum = (v) => (Number(v) ? Math.round(Number(v)).toLocaleString('uz-UZ') : '0')
/** Hisoblangan foiz — bitta kasr xonasi: 95,2% */
export const foiz1 = (v) => (v === null || v === undefined || v === '' ? '—' : `${Number(v).toFixed(1).replace('.', ',')}%`)
/** Sozlamadagi foiz (0.5, 3 …) — o'z holicha */
export const foizS = (v) => `${String(Number(v) || 0).replace('.', ',')}%`
export const sana = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(+d) ? String(s) : d.toLocaleDateString('ru-RU') }
export const vaqt = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(+d) ? String(s) : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }

/* Backend sabab kodlari (shart bajarilmagan bonus) */
export const SABAB = {
  marshrut_reja_yoq: "Oyda marshrut rejasi yo'q — tashrif foizini hisoblab bo'lmaydi",
  tashrif_kam: 'Marshrut bo\'yicha tashrif shartdan kam',
  qarz_malumoti_yoq: "Oy oxiridagi qarz ma'lumoti yo'q",
  limit_belgilanmagan: "Qarz limiti belgilanmagan (agent kartasida kredit limiti 0)",
  limitdan_oshgan: 'Mijozlar qarzi limitdan oshgan',
}
export function sababMatn(kod, akb) {
  if (kod === 'tashrif_kam' && akb) return `Tashrif ${foiz1(akb.tashrif_foiz)} — shart ${akb.shart_foiz}% dan kam (${akb.tashrif_bajarilgan} / ${akb.tashrif_reja})`
  return SABAB[kod] || kod || ''
}
/** Qarz qayerdan olingani (qarz.manba) */
export function qarzManba(q) {
  if (!q) return ''
  switch (q.manba) {
    case 'joriy': return 'Hozirgi qarz — oy hali tugamagan'
    case 'surat': return `Oyning oxirgi kuni (${sana(q.sana)}) holatiga`
    case 'surat_oxirgi_emas': return `Oxirgi kun surati yo'q — ${sana(q.sana)} dagi surat olingan`
    case 'yoq': return "Qarz ma'lumoti yo'q"
    default: return ''
  }
}
