<script setup lang="ts">
import { tasdiqla } from '@/composables/useTasdiq'
/* TELEGRAM MIJOZ BOTI — SOZLAMALAR (backend §34, §40)
     GET   /telegram/sozlama → { bot: { sozlangan, username, havola }, turlar, tur_nomlari, qatiy, ulangan_mijozlar, bloklagan_mijozlar }
     PATCH /telegram/sozlama { majburiy: bool } yoki { turlar: { sotuv: true, … } } — faqat Admin
     GET   /telegram/xabarlar?holat=kutilmoqda|yuborildi|xato&page= → { count, rows, page, pages } (100 tadan);
           qatorda urinish, keyingi, fayl_nomi, yuborildi_vaqt (§42 navbat)
   majburiy — bitta umumiy kalit: yoniq bo'lsa ulanmagan / botni bloklagan mijozga sotuv, to'lov va h.k. saqlanmaydi.
   turlar — faqat xabar yuborishni yoqadi/o'chiradi, amalni to'xtatmaydi. */
import { ref, computed, onMounted } from 'vue'
// @ts-ignore
import { api } from '@/api/api'
import { authStore } from '@/stores/auth'

const admin = authStore.state.user?.role === 'Admin'
const d = ref<any>(null)
const turlar = ref<Record<string, boolean>>({})
const xato = ref('')
const xabar = ref('')
const band = ref(false)

const kalitlar = computed(() => Object.keys(d.value?.tur_nomlari || d.value?.turlar || {}))
const ozgargan = computed(() => kalitlar.value.filter(k => !!turlar.value[k] !== !!d.value?.turlar?.[k]))
defineExpose({ ozgargan })   // Sozlamalar: saqlanmagan o'zgarish bilan boshqa bo'limga o'tishda so'raydi

function qolla(x: any) { d.value = x; turlar.value = { ...(x?.turlar || {}) } }
async function yukla() {
  xato.value = ''
  try { qolla(await api.get('/telegram/sozlama')) }
  catch (e: any) { xato.value = e?.status === 404 ? "Bu bo'lim serverda hali yoqilmagan (backend yangilanishi kerak)" : e?.message || "Sozlamani yuklab bo'lmadi" }
}
/* 2026-12-16: har bir switch bosilganda darhol saqlanadi ("Saqlash" tugmasi yo'q). Xato bo'lsa switch qaytadi */
async function turAlmash(k: string, e: Event) {
  const el = e.target as HTMLInputElement
  const yangi = el.checked
  if (band.value || !admin) { el.checked = !yangi; return }
  turlar.value = { ...turlar.value, [k]: yangi }
  band.value = true; xato.value = ''; xabar.value = ''
  try {
    qolla(await api.patch('/telegram/sozlama', { turlar: { [k]: yangi } }))
    xabar.value = `Saqlandi: ${turNomi(k)} — ${yangi ? 'yoniq' : "o'chiq"}`
  } catch (err: any) {
    turlar.value = { ...turlar.value, [k]: !!d.value?.turlar?.[k] }
    el.checked = !!d.value?.turlar?.[k]   // Vue qiymat o'zgarmagan deb DOM ni yangilamasligi mumkin
    if (err?.message !== 'session_expired') xato.value = err?.message || "Saqlab bo'lmadi"   // backend 400/403 xabari o'zgarishsiz
  } finally { band.value = false }
}

/* Mijozni botga ulash majburiy — darhol saqlanadi. Turlardagi saqlanmagan belgilashlar yo'qolmaydi */
const majburiyBor = computed(() => typeof d.value?.majburiy === 'boolean')
async function majburiyAlmash() {
  if (band.value || !admin) return
  const yangi = !d.value.majburiy
  if (yangi && !await tasdiqla({ sarlavha: 'Telegramga ulash majburiy qilinsinmi?', matn: `Ulanmagan mijozlarga darhol sotib bo'lmaydi. Hozir ulangan: ${d.value.ulangan_mijozlar ?? 0} ta mijoz.`, ha: 'Yoqish', tur: 'ogoh' })) return
  band.value = true; xato.value = ''; xabar.value = ''
  try {
    qolla(await api.patch('/telegram/sozlama', { majburiy: yangi }))
    xabar.value = `Saqlandi: mijozni botga ulash majburiy — ${yangi ? 'yoniq' : "o'chiq"}`
  } catch (e: any) { if (e?.message !== 'session_expired') xato.value = e?.message || "Saqlab bo'lmadi" }
  finally { band.value = false }
}

/* ── Xabarlar jurnali ── */
const j = ref<{ rows: any[]; count: number; pages: number }>({ rows: [], count: 0, pages: 1 })
const jHolat = ref<'' | 'kutilmoqda' | 'xato'>('')
const jPage = ref(1)
const jBand = ref(false)
const jXato = ref('')
async function jurnal() {
  jBand.value = true; jXato.value = ''
  try {
    const r = await api.get(`/telegram/xabarlar?page=${jPage.value}${jHolat.value ? '&holat=' + jHolat.value : ''}`)
    j.value = { rows: r?.rows || [], count: Number(r?.count) || 0, pages: Number(r?.pages) || 1 }
  } catch (e: any) { if (e?.status !== 404) jXato.value = e?.message || "Jurnalni yuklab bo'lmadi" }
  finally { jBand.value = false }
}
function jFiltr(h: '' | 'kutilmoqda' | 'xato') { jHolat.value = h; jPage.value = 1; jurnal() }
const vaqt = (s: any) => { if (!s) return '—'; const x = new Date(s); return isNaN(+x) ? String(s) : x.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const turNomi = (k: string) => d.value?.tur_nomlari?.[k] || k
/* Xabar navbati (§42): amal saqlanadi, xabar keyin yuboriladi — kutilmoqda | yuborildi | xato */
const HOLAT: Record<string, [string, string]> = { kutilmoqda: ['Navbatda', 'kut'], yuborildi: ['Yuborildi', 'ok'], xato: ['Xato', 'bad'] }
const holatB = (h: string) => HOLAT[h] || [h || '—', '']
const soat = (s: any) => { if (!s) return ''; const x = new Date(s); return isNaN(+x) ? '' : x.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) }
const navbatIzoh = (r: any) => r.holat !== 'kutilmoqda' ? '' : [r.urinish ? `${r.urinish} marta urinildi` : '', r.keyingi ? `keyingisi ${soat(r.keyingi)}` : ''].filter(Boolean).join(' · ')

onMounted(() => { yukla(); jurnal() })
</script>

<template>
  <div class="tg">
    <h2>Telegram bot</h2>
    <p class="tg-sub">Mijozga har sotuv, to'lov va boshqa amal haqida Telegram orqali xabar boradi. Mijoz botni o'z telefon raqami bilan ishga tushirib ulanadi.</p>
    <p v-if="xato" class="tg-xato">{{ xato }}</p>

    <template v-if="d">
      <div class="tg-bot" :class="{ ok: d.bot?.sozlangan }">
        <div>
          <b v-if="d.bot?.sozlangan">Bot ulangan<template v-if="d.bot.username">: <a :href="d.bot.havola" target="_blank" rel="noopener">@{{ d.bot.username }}</a></template></b>
          <b v-else>Bot sozlanmagan (serverda token yo'q)</b>
          <small v-if="d.bot?.sozlangan && !d.bot.username">Bot nomini olib bo'lmadi — server Telegram bilan bog'lana olmayapti</small>
          <small v-else-if="!d.bot?.sozlangan">Server .env fayliga TELEGRAM_BOT_TOKEN qo'shilgach bot ishlaydi. Unga qadar hech qaysi tur xabar yubormaydi.</small>
        </div>
        <div class="tg-st"><span><b>{{ d.ulangan_mijozlar ?? 0 }}</b> ulangan mijoz</span><span :class="{ bad: d.bloklagan_mijozlar > 0 }"><b>{{ d.bloklagan_mijozlar ?? 0 }}</b> botni bloklagan</span></div>
      </div>

      <label v-if="majburiyBor" class="tg-q tg-maj" :class="{ on: d.majburiy, yopiq: !admin }">
        <input type="checkbox" :checked="d.majburiy" :disabled="!admin || band" @click.prevent="majburiyAlmash"/>
        <span class="tg-kalit"><i/></span>
        <span class="tg-t">
          <b>Mijozni botga ulash majburiy</b>
          <small v-if="d.majburiy">Botga ulanmagan yoki botni bloklagan mijozga sotuv, to'lov, vozvrat, almashtirish, buyum, va'da va zakaz saqlanmaydi (web panelda ham). Mijozni ulash, tahrirlash, yo'l, qo'ng'iroq, tashrif, rasm cheklanmaydi.</small>
          <small v-else>Hech narsa cheklanmaydi. Ulangan mijozlarga quyidagi yoqilgan turlar bo'yicha xabar boradi.</small>
          <small v-if="d.majburiy && !d.bot?.sozlangan" class="ogoh">Bot sozlanmagan — token qo'shilmaguncha bu cheklov ishlamaydi.</small>
        </span>
        <span class="tg-holat">{{ d.majburiy ? 'Yoniq' : "O'chiq" }}</span>
      </label>

      <h3>Xabar yuborish</h3>
      <p class="tg-sub tg-sub2">Belgilangan amal haqida botga ulangan mijozga xabar yuboriladi. Bu belgilar amalni to'xtatmaydi.</p>
      <div class="tg-l">
        <label v-for="k in kalitlar" :key="k" class="tg-q" :class="{ on: turlar[k], yopiq: !admin }">
          <input type="checkbox" :checked="!!turlar[k]" :disabled="!admin || band" @change="turAlmash(k, $event)"/>
          <span class="tg-kalit"><i/></span>
          <span class="tg-t">
            <b>{{ turNomi(k) }}</b>
            <small>Shu amal haqida mijozga xabar yuborilsin</small>
          </span>
        </label>
      </div>
      <div class="tg-ft">
        <span v-if="!admin" class="tg-mut">Bu sozlamalarni faqat Admin o'zgartira oladi.</span>
        <span v-else-if="band" class="tg-mut">Saqlanmoqda…</span>
        <span v-else-if="xabar" class="tg-ok">{{ xabar }}</span>
        <span v-else class="tg-mut">O'zgarish darhol saqlanadi</span>
      </div>
    </template>

    <h3>Xabarlar jurnali</h3>
    <div class="tg-jf">
      <div class="tg-seg"><button :class="{ on: jHolat === '' }" @click="jFiltr('')">Hammasi</button><button :class="{ on: jHolat === 'kutilmoqda' }" @click="jFiltr('kutilmoqda')">Navbatda</button><button :class="{ on: jHolat === 'xato' }" @click="jFiltr('xato')">Xatolar</button></div>
      <span class="tg-mut">{{ j.count }} ta xabar</span>
      <button class="tg-btn" :disabled="jBand" @click="jurnal">Yangilash</button>
    </div>
    <p v-if="jXato" class="tg-xato">{{ jXato }}</p>
    <div class="tg-tw">
      <table v-if="j.rows.length" class="tg-tbl">
        <thead><tr><th>Vaqt</th><th>Mijoz</th><th>Tur</th><th>Holat</th><th>Xato</th><th>Kim</th></tr></thead>
        <tbody>
          <tr v-for="r in j.rows" :key="r.id" :title="r.matn || ''">
            <td>{{ vaqt(r.createdAt) }}</td>
            <td>{{ r.mijoz_nomi || (r.mijoz_id ? '#' + r.mijoz_id : '—') }}</td>
            <td>{{ turNomi(r.tur) }}<small v-if="r.fayl_nomi" class="tg-fayl"><Ikon n="hujjat" :o="12" /> {{ r.fayl_nomi }}</small></td>
            <td>
              <span class="tg-h" :class="holatB(r.holat)[1]" :title="r.yuborildi_vaqt ? 'Yuborildi: ' + vaqt(r.yuborildi_vaqt) : ''">{{ holatB(r.holat)[0] }}</span>
              <small v-if="navbatIzoh(r)" class="tg-nav">{{ navbatIzoh(r) }}</small>
            </td>
            <td class="tg-xm" :class="{ kut: r.holat === 'kutilmoqda' }">{{ r.xato || '—' }}</td>
            <td>{{ r.kim || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="tg-bosh">{{ jBand ? 'Yuklanmoqda…' : jHolat === 'xato' ? "Xato bilan tugagan xabar yo'q" : jHolat === 'kutilmoqda' ? "Navbatda xabar yo'q — hammasi yuborilgan" : "Hali xabar yuborilmagan" }}</div>
    </div>
    <div v-if="j.pages > 1" class="tg-sah">
      <button class="tg-btn" :disabled="jPage <= 1 || jBand" @click="jPage--; jurnal()">‹ Oldingi</button><span class="tg-mut">{{ jPage }} / {{ j.pages }}</span><button class="tg-btn" :disabled="jPage >= j.pages || jBand" @click="jPage++; jurnal()">Keyingi ›</button>
    </div>
  </div>
</template>

<style scoped>
.tg { max-width:900px; color:var(--title, #111827); --l:var(--card-border, #e5e7eb); --m:var(--muted, #6b7280); --s:var(--card-bg, #fff); }
.tg h2 { margin:0 0 4px; font-size:19px; } .tg h3 { margin:22px 0 10px; font-size:14.5px; }
.tg-sub { margin:0 0 16px; color:var(--m); font-size:13.5px; }
.tg-xato { margin:0 0 12px; padding:9px 12px; border-radius:9px; background:#fef2f2; color:#b91c1c; font-size:13px; }
.tg-bot { display:flex; align-items:center; justify-content:space-between; gap:16px; flex-wrap:wrap; padding:14px 16px; border:1px solid #fde68a; background:#fffbeb; border-radius:13px; }
.tg-bot.ok { border-color:#bbf7d0; background:#f0fdf4; }
.tg-bot b { font-size:14.5px; } .tg-bot a { color:#6d28d9; } .tg-bot small { display:block; margin-top:3px; color:var(--m); font-size:12.5px; }
.tg-st { display:flex; gap:18px; font-size:13px; color:var(--m); } .tg-st b { font-size:15px; color:var(--title, #111827); } .tg-st .bad b { color:#b91c1c; }
.tg-l { display:flex; flex-direction:column; gap:8px; }
.tg-q { display:flex; align-items:center; gap:13px; padding:12px 15px; border:1px solid var(--l); border-radius:12px; background:var(--s); cursor:pointer; }
.tg-q.on { border-color:#c4b5fd; } .tg-q.yopiq { cursor:default; }
.tg-q input { position:absolute; opacity:0; pointer-events:none; }
.tg-kalit { width:40px; height:22px; border-radius:11px; background:#d1d5db; position:relative; flex-shrink:0; transition:background .15s; }
.tg-kalit i { position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff; transition:transform .15s; box-shadow:0 1px 3px rgba(0,0,0,.25); }
.tg-q.on .tg-kalit { background:#7c3aed; } .tg-q.on .tg-kalit i { transform:translateX(18px); }
.tg-q input:focus-visible + .tg-kalit { outline:2px solid #7c3aed; outline-offset:2px; }
.tg-t { display:flex; flex-direction:column; gap:2px; } .tg-t b { font-size:13.5px; font-weight:600; }
.tg-t em { font-style:normal; margin-left:8px; padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:700; background:#f1f5f9; color:#64748b; } .tg-t em.qatiy { background:#fee2e2; color:#b91c1c; }
.tg-t small { color:var(--m); font-size:12px; } .tg-t small.ogoh { color:#b45309; }
.tg-maj { margin-top:16px; padding:16px 18px; } .tg-maj.on { background:rgba(124,58,237,.05); } .tg-maj .tg-t { flex:1; } .tg-maj .tg-t b { font-size:15px; } .tg-maj small { line-height:1.5; }
.tg-holat { font-size:12.5px; font-weight:700; color:var(--m); } .tg-maj.on .tg-holat { color:#7c3aed; }
.tg-sub2 { margin:-4px 0 12px; font-size:12.5px; }
.tg-ft { display:flex; align-items:center; justify-content:flex-end; gap:12px; margin-top:12px; }
.tg-mut { color:var(--m); font-size:12.5px; } .tg-ok { color:#166534; font-size:13px; font-weight:600; }
.tg-btn { height:34px; padding:0 14px; border-radius:8px; border:1px solid var(--l); background:var(--s); color:inherit; font:inherit; font-size:13px; font-weight:500; cursor:pointer; }
.tg-btn.p { background:#7c3aed; border-color:#7c3aed; color:#fff; } .tg-btn:disabled { opacity:.5; cursor:default; }
.tg-jf { display:flex; align-items:center; gap:12px; margin-bottom:10px; } .tg-jf .tg-mut { flex:1; }
.tg-seg { display:inline-flex; border:1px solid var(--l); border-radius:8px; overflow:hidden; }
.tg-seg button { height:32px; padding:0 13px; border:none; background:var(--s); color:var(--m); font:inherit; font-size:12.5px; cursor:pointer; } .tg-seg button.on { background:#7c3aed; color:#fff; }
.tg-tw { border:1px solid var(--l); border-radius:12px; overflow-x:auto; background:var(--s); }
.tg-tbl { width:100%; border-collapse:collapse; font-size:13px; }
.tg-tbl th { text-align:left; padding:9px 12px; font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--m); border-bottom:1px solid var(--l); white-space:nowrap; }
.tg-tbl td { padding:9px 12px; border-bottom:1px solid var(--l); white-space:nowrap; } .tg-tbl tbody tr:last-child td { border-bottom:none; }
.tg-xm { white-space:normal !important; max-width:300px; color:#b91c1c; }
.tg-h { display:inline-block; padding:2px 9px; border-radius:999px; font-size:11.5px; font-weight:600; } .tg-h.ok { background:#dcfce7; color:#166534; } .tg-h.bad { background:#fee2e2; color:#b91c1c; } .tg-h.kut { background:#fef3c7; color:#b45309; }
.tg-nav, .tg-fayl { display:flex; align-items:center; gap:4px; margin-top:3px; font-size:11.5px; color:var(--m); white-space:nowrap; }
.tg-xm.kut { color:#b45309; }
.tg-bosh { padding:26px; text-align:center; color:var(--m); font-size:13px; }
.tg-sah { display:flex; align-items:center; justify-content:center; gap:12px; margin-top:10px; }
</style>
