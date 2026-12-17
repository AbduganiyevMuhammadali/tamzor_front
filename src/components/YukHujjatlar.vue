<script setup lang="ts">
/* YUK HUJJATLARI VA DALOLATNOMA (backend §32) — agentga berilgan yuklar ro'yxati, agent imzosi holati bilan.
     GET   /avtolavka/hujjatlar?tur=yuklash&agent_id&date_from&date_to
     GET   /avtolavka/yuklash/:id/dalolatnoma    — ko'rish / chop etish (brauzerda "PDF sifatida saqlash" ham shu)
     PATCH /avtolavka/yuklash/:id/tuzat { qatorlar:[{tovar_id, dona}] } — agent rad etgan (yoki imzo kutayotgan) yukni tuzatish
   Imzo holati: null — imzo talab qilinmaydi; kutilmoqda; imzolangan; rad_etildi. Imzolangan hujjat tuzatilmaydi. */
import { ref, watch } from 'vue'
// @ts-ignore
import { avtolavkaApi, faylDataUrl } from '@/api/api'
import { miqdorMatn, kgIshora } from '@/utils/birlik'

const props = defineProps<{ agentId: number; sana: string }>()
const emit = defineEmits<{ (e: 'ozgardi'): void }>()

const rows = ref<any[]>([])
const yuklanmoqda = ref(false)
const xato = ref('')

const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(Number(v) || 0))
const fmtDona = (v: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(Number(v) || 0)
const son = (v: unknown) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
const vaqt = (s: string | null) => { if (!s) return ''; const d = new Date(s); return isNaN(+d) ? '' : `${d.toLocaleDateString('ru-RU')} ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` }
const kun = (s: string | null) => (s ? String(s).slice(0, 10).split('-').reverse().join('.') : '')
const tuzatsaBoladi = (h: any) => h.holat === 'tasdiqlangan' && ['rad_etildi', 'kutilmoqda'].includes(h.imzo_holat)

async function yukla() {
  yuklanmoqda.value = true; xato.value = ''
  try {
    const d = await avtolavkaApi.hujjatlar({ tur: 'yuklash', agent_id: props.agentId, date_from: props.sana, date_to: props.sana })
    rows.value = (Array.isArray(d) ? d : d?.data || []).filter((h: any) => h.holat === 'tasdiqlangan')
  } catch (e: any) { xato.value = e?.message || "Yuk hujjatlarini yuklab bo'lmadi" }
  finally { yuklanmoqda.value = false }
}
watch(() => [props.agentId, props.sana], yukla, { immediate: true })
defineExpose({ yukla })

/* ── Tuzatish ── */
const tz = ref<{ h: any; qatorlar: { tovar_id: number; nomi: string; eski: number; yangi: string }[]; xato: string; band: boolean } | null>(null)
async function tuzatOch(h: any) {
  xato.value = ''
  try {
    const d = await avtolavkaApi.dalolatnoma(h.id)
    tz.value = { h: d, xato: '', band: false, qatorlar: (d.qatorlar || []).map((q: any) => ({ tovar_id: q.tovar_id, nomi: q.tovar_nomi, eski: Number(q.dona) || 0, yangi: String(q.dona) })) }
  } catch (e: any) { xato.value = e?.message || "Hujjatni ochib bo'lmadi" }
}
async function tuzatSaqla() {
  const t = tz.value
  if (!t || t.band) return
  for (const q of t.qatorlar) { const v = son(q.yangi); if (!Number.isFinite(v) || v < 0) { t.xato = `"${q.nomi}": miqdor 0 yoki undan katta son bo'lsin`; return } }
  if (t.h.imzo_holat === 'kutilmoqda' && t.qatorlar.every(q => Math.abs(son(q.yangi) - q.eski) < 0.001)) { t.xato = "Hech narsa o'zgarmadi — yangi miqdorni kiriting"; return }
  t.band = true; t.xato = ''
  try {
    await avtolavkaApi.yuklashTuzat(t.h.id, { qatorlar: t.qatorlar.map(q => ({ tovar_id: q.tovar_id, dona: son(q.yangi) })) })
    tz.value = null
    await yukla(); emit('ozgardi')
  } catch (e: any) { t.xato = e?.message || "Tuzatib bo'lmadi" }   // backend 400 xabari o'zgarishsiz
  finally { if (tz.value) tz.value.band = false }
}

/* ── Dalolatnoma ── */
const dl = ref<any>(null)
const imzoRasm = ref('')
const topshirdiRasm = ref('')
const rasmBand = ref(false)     // imzolar yuklanguncha chop etilmaydi — aks holda qog'ozda imzosiz chiqardi
const dlXato = ref('')
async function dalolatnomaOch(h: any) {
  xato.value = ''; dlXato.value = ''; imzoRasm.value = ''; topshirdiRasm.value = ''; rasmBand.value = false
  try {
    const d = await avtolavkaApi.dalolatnoma(h.id)
    dl.value = d
    // Imzo rasmlari /uploads ostida — token bilan olinadi (chek fayllari kabi). Topshiruvchini backend beradi (§38):
    // imzolangan hujjatda o'sha paytdagisi, kutilayotganida hozirgisi
    const ol = async (yol: string | null | undefined, joy: typeof imzoRasm) => {
      if (!yol) return
      try { const u = await faylDataUrl(yol); if (dl.value === ochilgan) joy.value = u }
      catch { if (dl.value === ochilgan) dlXato.value = "Imzo rasmini yuklab bo'lmadi" }
    }
    const ochilgan = dl.value
    rasmBand.value = true
    Promise.all([ol(d.agent_imzo, imzoRasm), ol(d.topshiruvchi?.imzo, topshirdiRasm)]).then(() => { if (dl.value === ochilgan) rasmBand.value = false })
  } catch (e: any) { xato.value = e?.message || "Dalolatnomani ochib bo'lmadi" }
}
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))
/* Chop etish — alohida toza oyna (o'z print uslubi bilan): sahifa qobig'i aralashmaydi, "PDF sifatida saqlash" ham shu yerdan */
function chopEt() {
  const d = dl.value
  if (!d) return
  const f = d.firma || {}
  const qatorlar = (d.qatorlar || []).map((q: any) => `<tr><td class="c">${q.tartib}</td><td>${esc(q.tovar_nomi)}</td><td class="r">${esc(miqdorMatn(q.dona, q))}</td><td class="r">${fmt(q.narx)}</td><td class="r">${fmt(q.summa)}</td></tr>`).join('')
  const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Yuk dalolatnomasi № ${esc(d.raqam)}</title><style>
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; } body { font: 13px/1.45 -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #111; margin: 0; padding: 24px; }
    h1 { font-size: 18px; text-align: center; margin: 0 0 4px; letter-spacing: .04em; } .sana { text-align: center; color: #444; margin-bottom: 14px; }
    .firma { text-align: center; margin-bottom: 14px; } .firma b { font-size: 15px; display: block; } .firma span { color: #444; font-size: 12px; }
    .kim { display: flex; gap: 24px; margin-bottom: 12px; } .kim div { flex: 1; border: 1px solid #bbb; border-radius: 6px; padding: 8px 10px; } .kim small { display: block; color: #555; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; } th, td { border: 1px solid #999; padding: 5px 8px; } th { background: #f0f0f0; font-size: 12px; text-align: left; }
    .r { text-align: right; white-space: nowrap; } .c { text-align: center; width: 36px; } tfoot td { font-weight: 700; }
    .imzo { display: flex; gap: 24px; margin-top: 34px; break-inside: avoid; } .imzo div { flex: 1; } .imzo .chiziq { border-bottom: 1px solid #111; height: 70px; display: flex; align-items: flex-end; justify-content: center; }
    .imzo img { width: 100%; height: 64px; object-fit: contain; object-position: bottom; } .imzo small { color: #444; font-size: 11.5px; display: block; margin-top: 4px; }
    .eslatma { margin-top: 10px; font-size: 12px; color: #a00; }
    @media print { body { padding: 0; } }
  </style></head><body>
    <div class="firma"><b>${esc(f.nomi || '')}</b><span>${esc([f.telefon, f.manzil].filter(Boolean).join(' · '))}</span></div>
    <h1>YUK DALOLATNOMASI № ${esc(d.raqam)}</h1>
    <div class="sana">${esc(kun(d.sana))}</div>
    <div class="kim"><div><small>Kimdan</small><b>Asosiy ombor</b></div><div><small>Kimga</small><b>${esc(d.agent_nomi || '')}</b></div></div>
    <table><thead><tr><th class="c">№</th><th>Tovar</th><th class="r">Dona</th><th class="r">Narx</th><th class="r">Summa</th></tr></thead><tbody>${qatorlar}</tbody>
      <tfoot><tr><td colspan="2">Jami</td><td class="r">${fmtDona(d.jami_dona)} dona</td><td></td><td class="r">${fmt(d.jami_summa)}</td></tr></tfoot></table>
    ${d.imzo_holat === 'rad_etildi' ? `<div class="eslatma">Agent rad etgan: ${esc(d.agent_rad_sababi || '')}</div>` : ''}
    <div class="imzo">
      <div><div class="chiziq">${topshirdiRasm.value ? `<img src="${topshirdiRasm.value}" alt="imzo">` : ''}</div><small>Topshirdi: ${d.topshiruvchi?.nomi ? esc(d.topshiruvchi.nomi) : '____________________'}</small></div>
      <div><div class="chiziq">${imzoRasm.value ? `<img src="${imzoRasm.value}" alt="imzo">` : ''}</div><small>Qabul qildi: ${esc(d.agent_nomi || '')}${d.imzo_vaqt ? ' · ' + esc(vaqt(d.imzo_vaqt)) : ''}</small></div>
    </div>
  </body></html>`
  const w = window.open('', '_blank')
  if (!w) { dlXato.value = "Brauzer yangi oynani to'sdi — chop etish uchun ruxsat bering"; return }
  w.document.open(); w.document.write(html); w.document.close()
  // Ikkala imzo rasmi ham chizilib bo'lgach chop etiladi
  const rasmlar = Array.from(w.document.images).filter(r => !r.complete).map(r => new Promise(ok => { r.addEventListener('load', ok); r.addEventListener('error', ok) }))
  Promise.all(rasmlar).then(() => setTimeout(() => { w.focus(); w.print() }, 150))
}
</script>

<template>
  <section v-if="rows.length || xato" class="yh">
    <div class="yh-hd"><b>Yuk hujjatlari</b><small>{{ rows.length }} ta · agent imzosi holati bilan</small></div>
    <p v-if="xato" class="yh-xato">{{ xato }}</p>
    <ul class="yh-l">
      <li v-for="h in rows" :key="h.id">
        <div class="yh-a">
          <b>{{ h.raqam || '#' + h.id }}</b>
          <small>{{ fmtDona(h.jami_dona) }} dona · {{ fmt(h.jami_summa) }} so'm</small>
        </div>
        <div class="yh-h">
          <span v-if="h.imzo_holat === 'kutilmoqda'" class="yh-bg kut">Imzo kutilmoqda</span>
          <span v-else-if="h.imzo_holat === 'imzolangan'" class="yh-bg ok">Imzolangan<template v-if="h.imzo_vaqt"> · {{ vaqt(h.imzo_vaqt) }}</template></span>
          <span v-else-if="h.imzo_holat === 'rad_etildi'" class="yh-bg rad" :title="h.agent_rad_sababi || ''">Agent rad etdi: {{ h.agent_rad_sababi || 'sabab yozilmagan' }}</span>
        </div>
        <div class="yh-t">
          <button v-if="tuzatsaBoladi(h)" type="button" class="yh-btn" :class="{ p: h.imzo_holat === 'rad_etildi' }" @click="tuzatOch(h)">Tuzatish</button>
          <button type="button" class="yh-btn" @click="dalolatnomaOch(h)">Dalolatnoma</button>
        </div>
      </li>
    </ul>

    <!-- Tuzatish -->
    <div v-if="tz" class="yh-ov" @mousedown.self="tz.band || (tz = null)">
      <div class="yh-m">
        <div class="yh-m-hd"><div><h3>Yukni tuzatish — {{ tz.h.raqam }}</h3><p>{{ tz.h.agent_nomi }}<template v-if="tz.h.agent_rad_sababi"> · agent: «{{ tz.h.agent_rad_sababi }}»</template></p></div><button type="button" class="yh-x" @click="tz = null">×</button></div>
        <div class="yh-m-bd">
          <p class="yh-izoh">Haqiqatda berilgan miqdorni kiriting. Farq asosiy ombor va agent o'rtasida ko'chadi, agent dalolatnomani qayta imzolaydi.</p>
          <table class="yh-tbl">
            <thead><tr><th>Tovar</th><th class="r">Hozirgi</th><th class="r">Yangi miqdor</th></tr></thead>
            <tbody>
              <tr v-for="q in tz.qatorlar" :key="q.tovar_id" :class="{ ozg: Math.abs(son(q.yangi) - q.eski) >= 0.001 }">
                <td>{{ q.nomi }}</td><td class="r">{{ miqdorMatn(q.eski, q) }}</td>
                <td class="r"><input v-model="q.yangi" inputmode="decimal" :aria-label="`${q.nomi} yangi miqdori`"/><small v-if="kgIshora(son(q.yangi), q)" style="display:block">{{ kgIshora(son(q.yangi), q) }}</small></td>
              </tr>
            </tbody>
          </table>
          <p v-if="tz.xato" class="yh-xato">{{ tz.xato }}</p>
        </div>
        <div class="yh-m-ft"><button type="button" class="yh-btn" :disabled="tz.band" @click="tz = null">Bekor qilish</button><button type="button" class="yh-btn p" :disabled="tz.band" @click="tuzatSaqla">{{ tz.band ? 'Saqlanmoqda…' : 'Tuzatib, qayta imzoga yuborish' }}</button></div>
      </div>
    </div>

    <!-- Dalolatnoma -->
    <div v-if="dl" class="yh-ov" @mousedown.self="dl = null">
      <div class="yh-m yh-m--keng">
        <div class="yh-m-hd"><div><h3>Yuk dalolatnomasi № {{ dl.raqam }}</h3><p>{{ kun(dl.sana) }}</p></div><button type="button" class="yh-x" @click="dl = null">×</button></div>
        <div class="yh-m-bd">
          <div class="yh-qogoz">
            <div v-if="dl.firma?.nomi" class="yh-firma"><b>{{ dl.firma.nomi }}</b><span>{{ [dl.firma.telefon, dl.firma.manzil].filter(Boolean).join(' · ') }}</span></div>
            <h4>YUK DALOLATNOMASI № {{ dl.raqam }}</h4>
            <div class="yh-kim"><div><small>Kimdan</small><b>Asosiy ombor</b></div><div><small>Kimga</small><b>{{ dl.agent_nomi }}</b></div></div>
            <table class="yh-tbl">
              <thead><tr><th class="c">№</th><th>Tovar</th><th class="r">Dona</th><th class="r">Narx</th><th class="r">Summa</th></tr></thead>
              <tbody><tr v-for="q in dl.qatorlar" :key="q.tovar_id"><td class="c">{{ q.tartib }}</td><td>{{ q.tovar_nomi }}</td><td class="r">{{ miqdorMatn(q.dona, q) }}</td><td class="r">{{ fmt(q.narx) }}</td><td class="r">{{ fmt(q.summa) }}</td></tr></tbody>
              <tfoot><tr><td colspan="2">Jami</td><td class="r">{{ fmtDona(dl.jami_dona) }} dona</td><td/><td class="r">{{ fmt(dl.jami_summa) }}</td></tr></tfoot>
            </table>
            <p v-if="dl.imzo_holat === 'rad_etildi'" class="yh-xato">Agent rad etgan: {{ dl.agent_rad_sababi }}</p>
            <div class="yh-imzo">
              <div>
                <div class="yh-chiziq"><img v-if="topshirdiRasm" :src="topshirdiRasm" alt="Topshiruvchi imzosi"/></div>
                <small>Topshirdi: {{ dl.topshiruvchi?.nomi || '____________________' }}</small>
              </div>
              <div>
                <div class="yh-chiziq"><img v-if="imzoRasm" :src="imzoRasm" alt="Agent imzosi"/><span v-else-if="dl.imzo_holat === 'kutilmoqda'">imzo kutilmoqda</span></div>
                <small>Qabul qildi: {{ dl.agent_nomi }}<template v-if="dl.imzo_vaqt"> · {{ vaqt(dl.imzo_vaqt) }}</template></small>
              </div>
            </div>
          </div>
          <p v-if="dlXato" class="yh-xato">{{ dlXato }}</p>
        </div>
        <div class="yh-m-ft"><button type="button" class="yh-btn" @click="dl = null">Yopish</button><button type="button" class="yh-btn p" :disabled="rasmBand" @click="chopEt">{{ rasmBand ? 'Imzolar yuklanmoqda…' : 'Chop etish / PDF' }}</button></div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.yh { --l:var(--line, #e5e7eb); --i:var(--ink, #111827); --m:var(--mut, #6b7280); --s:var(--surface, #fff); --h:var(--hov, #f5f3ff);
  border:1px solid var(--l); border-radius:12px; padding:12px 14px; margin:12px 0; color:var(--i); font-size:13px; }
.yh-hd { display:flex; align-items:baseline; gap:8px; margin-bottom:8px; }
.yh-hd small { color:var(--m); font-size:12px; }
.yh-l { list-style:none; margin:0; padding:0; display:flex; flex-direction:column; }
.yh-l li { display:flex; align-items:center; gap:10px; flex-wrap:wrap; padding:8px 0; border-top:1px solid var(--l); }
.yh-l li:first-child { border-top:none; }
.yh-a { display:flex; flex-direction:column; min-width:120px; }
.yh-a small { color:var(--m); font-size:12px; }
.yh-h { flex:1; min-width:140px; }
.yh-bg { display:inline-block; padding:3px 9px; border-radius:999px; font-size:11.5px; font-weight:600; max-width:100%; white-space:normal; }
.yh-bg.kut { background:#fef3c7; color:#92400e; }
.yh-bg.ok { background:#dcfce7; color:#166534; }
.yh-bg.rad { background:#fee2e2; color:#b91c1c; }
.yh-t { display:flex; gap:6px; }
.yh-btn { height:32px; padding:0 12px; border-radius:8px; border:1px solid var(--l); background:var(--s); color:var(--i); font:inherit; font-size:12.5px; font-weight:500; cursor:pointer; white-space:nowrap; }
.yh-btn:hover:not(:disabled) { border-color:#c4b5fd; color:#6d28d9; }
.yh-btn.p { background:#7c3aed; border-color:#7c3aed; color:#fff; }
.yh-btn.p:hover:not(:disabled) { background:#6d28d9; color:#fff; }
.yh-btn:disabled { opacity:.55; cursor:default; }
.yh-xato { margin:8px 0 0; padding:8px 11px; border-radius:8px; background:#fef2f2; color:#b91c1c; font-size:12.5px; }
.yh-ov { position:fixed; inset:0; z-index:1300; background:rgba(15,23,42,.45); display:flex; align-items:center; justify-content:center; padding:20px; }
.yh-m { width:min(560px, 100%); max-height:92vh; display:flex; flex-direction:column; background:var(--s); border-radius:14px; box-shadow:0 24px 60px rgba(15,23,42,.3); }
.yh-m--keng { width:min(760px, 100%); }
.yh-m-hd { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:16px 18px 12px; border-bottom:1px solid var(--l); }
.yh-m-hd h3 { margin:0; font-size:15.5px; } .yh-m-hd p { margin:2px 0 0; color:var(--m); font-size:12.5px; }
.yh-x { border:none; background:none; font-size:22px; line-height:1; color:var(--m); cursor:pointer; }
.yh-m-bd { padding:14px 18px; overflow-y:auto; }
.yh-m-ft { display:flex; justify-content:flex-end; gap:8px; padding:12px 18px; border-top:1px solid var(--l); }
.yh-izoh { margin:0 0 10px; color:var(--m); font-size:12.5px; }
.yh-tbl { width:100%; border-collapse:collapse; }
.yh-tbl th { text-align:left; font-size:11.5px; font-weight:600; color:var(--m); padding:7px 8px; border-bottom:1px solid var(--l); }
.yh-tbl td { padding:7px 8px; border-bottom:1px solid var(--l); }
.yh-tbl .r { text-align:right; font-variant-numeric:tabular-nums; } .yh-tbl .c { text-align:center; width:36px; }
.yh-tbl tfoot td { font-weight:700; border-bottom:none; }
.yh-tbl input { width:110px; height:32px; text-align:right; padding:0 8px; border:1px solid var(--l); border-radius:7px; background:var(--s); color:var(--i); font:inherit; }
.yh-tbl tr.ozg td { background:#fffbeb; } .yh-tbl tr.ozg input { border-color:#f59e0b; }
.yh-qogoz { border:1px solid var(--l); border-radius:10px; padding:18px; }
.yh-firma { text-align:center; margin-bottom:10px; } .yh-firma b { display:block; font-size:14.5px; } .yh-firma span { color:var(--m); font-size:12px; }
.yh-qogoz h4 { margin:0 0 12px; text-align:center; font-size:15px; letter-spacing:.04em; }
.yh-kim { display:flex; gap:12px; margin-bottom:12px; } .yh-kim div { flex:1; border:1px solid var(--l); border-radius:8px; padding:7px 10px; } .yh-kim small { display:block; color:var(--m); font-size:11px; }
.yh-imzo { display:flex; gap:20px; margin-top:22px; } .yh-imzo > div { flex:1; min-width:0; }
.yh-chiziq { height:70px; border-bottom:1px solid var(--i); display:flex; align-items:flex-end; justify-content:center; }
.yh-chiziq img { width:100%; height:64px; object-fit:contain; object-position:bottom; background:#fff; } .yh-chiziq span { color:var(--m); font-size:12px; padding-bottom:4px; }
.yh-imzo small { display:block; margin-top:4px; color:var(--m); font-size:11.5px; }
</style>
