<script setup lang="ts">
import { tasdiqla } from '@/composables/useTasdiq'
/* MIJOZ KARTASI — TELEGRAM (backend §34)
     GET    /telegram/mijoz/:id → { boglar: [{ id, telefon, ism, holat: 'faol'|'bloklangan', xato, oxirgi_xabar }], xabarlar: [oxirgi 50] }
     DELETE /telegram/mijoz/:id/:bogId — bog'lanishni o'chirish (faqat Admin)
     GET    /telegram/sozlama → bot havolasi ("Mijozga yuboring") va tur nomlari */
import { ref, computed, watch } from 'vue'
// @ts-ignore
import { api } from '@/api/api'
import { authStore } from '@/stores/auth'

const props = defineProps<{ mijozId: number; agentId?: number | string | null }>()
const admin = authStore.state.user?.role === 'Admin'
const boglar = ref<any[]>([])
const xabarlar = ref<any[]>([])
const soz = ref<any>(null)
const yuklanmoqda = ref(false)
const xato = ref('')
const nusxa = ref(false)
const ochiq = ref<number | null>(null)

/* §42 navbat: kutilmoqda (qayta urinadi) | yuborildi | xato */
const HOLAT: Record<string, [string, string]> = { kutilmoqda: ['Navbatda', 'kut'], yuborildi: ['Yuborildi', 'ok'], xato: ['Xato', 'bad'] }
const holatB = (h: string) => HOLAT[h] || [h || '—', '']
const vaqt = (s: any) => { if (!s) return '—'; const x = new Date(s); return isNaN(+x) ? String(s) : x.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
/* Mijozning agenti bo'lsa — agent havolasi (start=a<id>): bot raqamni faqat shu agent mijozlari orasidan qidiradi */
const havola = computed(() => { const h = soz.value?.bot?.havola; return h ? (Number(props.agentId) > 0 ? `${h}?start=a${Number(props.agentId)}` : h) : '' })
const turNomi = (k: string) => soz.value?.tur_nomlari?.[k] || k

async function yukla() {
  yuklanmoqda.value = true; xato.value = ''
  try {
    const [d, s] = await Promise.all([api.get(`/telegram/mijoz/${props.mijozId}`), soz.value ? soz.value : api.get('/telegram/sozlama').catch(() => null)])
    boglar.value = d?.boglar || []; xabarlar.value = d?.xabarlar || []; soz.value = s
  } catch (e: any) { xato.value = e?.status === 404 ? "Bu bo'lim serverda hali yoqilmagan (backend yangilanishi kerak)" : e?.message || "Yuklab bo'lmadi" }
  finally { yuklanmoqda.value = false }
}
watch(() => props.mijozId, yukla, { immediate: true })

async function ochir(b: any) {
  if (!await tasdiqla(`${b.ism || b.telefon || 'Bu'} bog'lanishi o'chirilsinmi?\n\nMijoz qayta ulanishi uchun botni yana /start qilishi kerak bo'ladi.`)) return
  xato.value = ''
  try { await api.delete(`/telegram/mijoz/${props.mijozId}/${b.id}`); boglar.value = boglar.value.filter(x => x.id !== b.id) }
  catch (e: any) { xato.value = e?.message || "O'chirib bo'lmadi" }
}
async function nusxaOl() {
  const h = havola.value
  if (!h) return
  try { await navigator.clipboard.writeText(h) }
  catch { const t = document.createElement('textarea'); t.value = h; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove() }
  nusxa.value = true; setTimeout(() => { nusxa.value = false }, 1800)
}
</script>

<template>
  <div class="mt">
    <p v-if="xato" class="mt-xato">{{ xato }}</p>

    <div v-if="havola" class="mt-hav">
      <span>Mijozga yuboring: <a :href="havola" target="_blank" rel="noopener">{{ havola }}</a><small>Mijoz havolani ochib, "Start" bosadi va o'z telefon raqamini yuboradi — raqam mijoz kartasidagi telefon bilan mos kelsa ulanadi.</small></span>
      <button type="button" class="mt-btn" @click="nusxaOl">{{ nusxa ? 'Nusxalandi' : 'Havolani nusxalash' }}</button>
    </div>
    <p v-else-if="soz && !soz.bot?.sozlangan" class="mt-ogoh">Bot sozlanmagan (serverda token yo'q) — mijoz hozircha ulana olmaydi.</p>

    <b class="mt-h">Bog'lanishlar</b>
    <div class="mt-tw">
      <table v-if="boglar.length" class="mt-t">
        <thead><tr><th>Telefon</th><th>Ism</th><th>Holat</th><th>Oxirgi xabar</th><th/></tr></thead>
        <tbody>
          <tr v-for="b in boglar" :key="b.id">
            <td>{{ b.telefon || '—' }}</td><td>{{ b.ism || '—' }}</td>
            <td><span class="mt-bg" :class="b.holat === 'faol' ? 'ok' : 'bad'" :title="b.xato || ''">{{ b.holat === 'faol' ? 'Ulangan' : 'Bloklagan' }}</span></td>
            <td>{{ vaqt(b.oxirgi_xabar) }}</td>
            <td class="r"><button v-if="admin" type="button" class="mt-lnk" @click="ochir(b)">O'chirish</button></td>
          </tr>
        </tbody>
      </table>
      <div v-else class="mt-bosh">{{ yuklanmoqda ? 'Yuklanmoqda…' : 'Mijoz Telegram botga ulanmagan' }}</div>
    </div>

    <b class="mt-h">Oxirgi xabarlar <small>{{ xabarlar.length ? `(${xabarlar.length})` : '' }}</small></b>
    <div class="mt-tw">
      <table v-if="xabarlar.length" class="mt-t">
        <thead><tr><th>Vaqt</th><th>Tur</th><th>Holat</th><th>Kim</th></tr></thead>
        <tbody>
          <template v-for="x in xabarlar" :key="x.id">
            <tr class="bos" title="Matnni ko'rish" @click="ochiq = ochiq === x.id ? null : x.id">
              <td>{{ vaqt(x.createdAt) }}</td><td>{{ turNomi(x.tur) }}</td>
              <td><span class="mt-bg" :class="holatB(x.holat)[1]" :title="x.yuborildi_vaqt ? 'Yuborildi: ' + vaqt(x.yuborildi_vaqt) : ''">{{ holatB(x.holat)[0] }}</span><small v-if="x.holat === 'kutilmoqda' && (x.urinish || x.keyingi)" class="mt-nav">{{ x.urinish ? `${x.urinish} marta urinildi` : '' }}{{ x.urinish && x.keyingi ? ' · ' : '' }}{{ x.keyingi ? `keyingisi ${vaqt(x.keyingi)}` : '' }}</small><small v-if="x.xato" class="mt-xm" :class="{ kut: x.holat === 'kutilmoqda' }">{{ x.xato }}</small><small v-if="x.fayl_nomi" class="mt-nav">{{ x.fayl_nomi }}</small></td>
              <td>{{ x.kim || '—' }}</td>
            </tr>
            <tr v-if="ochiq === x.id"><td colspan="4"><pre class="mt-matn">{{ x.matn || '(matn saqlanmagan)' }}</pre></td></tr>
          </template>
        </tbody>
      </table>
      <div v-else class="mt-bosh">{{ yuklanmoqda ? 'Yuklanmoqda…' : "Bu mijozga hali xabar yuborilmagan" }}</div>
    </div>
  </div>
</template>

<style scoped>
.mt { --l:var(--card-border, var(--line, #e5e7eb)); --i:var(--title, var(--ink, #111827)); --m:var(--muted, var(--mut, #6b7280)); --s:var(--card-bg, var(--surface, #fff));
  display:flex; flex-direction:column; gap:10px; color:var(--i); font-size:13px; }
.mt-xato { margin:0; padding:9px 12px; border-radius:9px; background:#fef2f2; color:#b91c1c; }
.mt-ogoh { margin:0; padding:9px 12px; border-radius:9px; background:#fffbeb; color:#92400e; }
.mt-hav { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; padding:11px 13px; border:1px solid #ddd6fe; border-radius:11px; background:#f5f3ff; }
.mt-hav a { color:#6d28d9; font-weight:600; word-break:break-all; } .mt-hav small { display:block; margin-top:3px; color:var(--m); font-size:12px; }
.mt-btn { height:32px; padding:0 12px; border-radius:8px; border:1px solid #c4b5fd; background:#fff; color:#6d28d9; font:inherit; font-size:12.5px; font-weight:600; cursor:pointer; white-space:nowrap; }
.mt-h { margin-top:6px; font-size:13.5px; } .mt-h small { color:var(--m); font-weight:400; }
.mt-tw { border:1px solid var(--l); border-radius:11px; overflow-x:auto; max-height:320px; overflow-y:auto; }
.mt-t { width:100%; border-collapse:collapse; }
.mt-t th { position:sticky; top:0; text-align:left; padding:8px 11px; font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--m); border-bottom:1px solid var(--l); background:var(--s); white-space:nowrap; }
.mt-t td { padding:8px 11px; border-bottom:1px solid var(--l); vertical-align:top; } .mt-t tbody tr:last-child td { border-bottom:none; }
.mt-t .r { text-align:right; } .mt-t tr.bos { cursor:pointer; }
.mt-bg { display:inline-block; padding:2px 9px; border-radius:999px; font-size:11.5px; font-weight:600; } .mt-bg.ok { background:#dcfce7; color:#166534; } .mt-bg.bad { background:#fee2e2; color:#b91c1c; }
.mt-xm { display:block; margin-top:3px; color:#b91c1c; font-size:11.5px; }
.mt-bg.kut { background:#fef3c7; color:#b45309; } .mt-xm.kut { color:#b45309; }
.mt-nav { display:block; margin-top:3px; color:var(--mut, #64748b); font-size:11.5px; }
.mt-lnk { border:none; background:none; color:#dc2626; font:inherit; font-size:12.5px; cursor:pointer; } .mt-lnk:hover { text-decoration:underline; }
.mt-matn { margin:0; padding:10px 12px; border-radius:8px; background:var(--mini-bg, var(--hov, #f8fafc)); font:12.5px/1.5 inherit; white-space:pre-wrap; word-break:break-word; }
.mt-bosh { padding:22px; text-align:center; color:var(--m); }
</style>
