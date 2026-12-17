<script setup lang="ts">
/* BRAK QABUL (backend §35) — agentlarda yig'ilgan brak tovarni kompaniyaning "Brak ombori"ga qabul qilish.
     GET  /avtolavka/brak                 — brak tovari bor agentlar: agent, necha xil, jami dona
     GET  /avtolavka/brak?agent_id=       — shu agentdagi brak: tovar, dona, narx, summa
     POST /avtolavka/brak-qabul { agent_id, qatorlar?:[{tovar_id, dona}], izoh } — qatorlarsiz: hammasi. Javobda BQ-… raqami
   §35 matni qo'lda bo'lmagani uchun javob maydonlari bir nechta ehtimoliy nom bilan o'qiladi (pastdagi `ol`).
   Backend 400 xabari (masalan, brakdan ko'p kiritilsa) o'zgarishsiz ko'rsatiladi. */
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
// @ts-ignore
import { avtolavkaApi } from '@/api/api'
import { miqdorMatn, kgIshora } from '@/utils/birlik'

const route = useRoute()
const router = useRouter()

const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(Number(v) || 0))
const fmtDona = (v: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(Number(v) || 0)
const son = (v: unknown) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
/* Birinchi mavjud maydon */
const ol = (o: any, ...k: string[]) => { for (const x of k) { const v = x.split('.').reduce((a: any, p) => (a == null ? a : a[p]), o); if (v !== undefined && v !== null) return v } return undefined }
const massiv = (d: any, ...k: string[]): any[] => (Array.isArray(d) ? d : (k.map(x => d?.[x]).find(Array.isArray) || []))

const agentlar = ref<any[]>([])
const yuklanmoqda = ref(false)
const xato = ref('')
const yoq404 = ref(false)     // backend hali yangilanmagan
const natija = ref<{ raqam: string; agent: string; dona: number } | null>(null)

const agentId = ref<number | null>(Number(route.query.agent) || null)
const agent = computed(() => agentlar.value.find(a => a.id === agentId.value) || null)
const qatorlar = ref<{ tovar_id: number; nomi: string; olchov: string; dona: number; narx: number; qabul: string }[]>([])
const tYuklanmoqda = ref(false)
const tXato = ref('')
const izoh = ref('')

function agentMap(a: any) {
  return {
    id: Number(ol(a, 'agent_id', 'id', 'agent.id')),
    nomi: String(ol(a, 'agent_nomi', 'fullname', 'agent.fullname', 'agent.nomi', 'nomi') ?? '—'),
    xil: Number(ol(a, 'xil', 'tovar_soni', 'turlar', 'tovarlar_soni', 'soni')) || 0,
    dona: Number(ol(a, 'jami_dona', 'dona', 'brak_dona', 'brak')) || 0,
    summa: Number(ol(a, 'jami_summa', 'summa')) || 0,
  }
}
async function royxat() {
  yuklanmoqda.value = true; xato.value = ''; yoq404.value = false
  try {
    const d = await avtolavkaApi.brak()
    agentlar.value = massiv(d, 'agentlar', 'data', 'rows').map(agentMap).filter(a => a.id)
  } catch (e: any) {
    if (e?.status === 404) yoq404.value = true
    xato.value = e?.message || "Brak ro'yxatini yuklab bo'lmadi"
  } finally { yuklanmoqda.value = false }
}
async function tovarlar() {
  qatorlar.value = []; tXato.value = ''
  if (!agentId.value) return
  tYuklanmoqda.value = true
  const id = agentId.value
  try {
    const d = await avtolavkaApi.brak({ agent_id: id })
    if (agentId.value !== id) return
    qatorlar.value = massiv(d, 'qatorlar', 'tovarlar', 'data', 'rows').map((q: any) => {
      const dona = Number(ol(q, 'dona', 'brak_dona', 'qoldiq', 'brak')) || 0
      const narx = Number(ol(q, 'narx', 'kirim_narx', 'chakana_narx')) || 0
      return { tovar_id: Number(ol(q, 'tovar_id', 'id')), nomi: String(ol(q, 'tovar_nomi', 'nomi') ?? '—'), olchov: String(ol(q, 'olchov', 'olchov_birligi') ?? ''), dona, narx, qabul: String(dona) }
    }).filter(q => q.tovar_id && q.dona > 0)
  } catch (e: any) { if (agentId.value === id) tXato.value = e?.message || "Agent brakini yuklab bo'lmadi" }
  finally { if (agentId.value === id) tYuklanmoqda.value = false }
}
watch(agentId, (v) => { natija.value = null; tasdiq.value = false; izoh.value = ''; router.replace({ query: v ? { agent: String(v) } : {} }); tovarlar() })
onMounted(async () => { await royxat(); if (agentId.value) tovarlar() })

const tanlangan = computed(() => qatorlar.value.map(q => ({ ...q, v: son(q.qabul) })).filter(q => q.v > 0))
const jamiBrak = computed(() => qatorlar.value.reduce((s, q) => s + q.dona, 0))
const jamiQabul = computed(() => tanlangan.value.reduce((s, q) => s + q.v, 0))
const jamiSumma = computed(() => tanlangan.value.reduce((s, q) => s + q.v * q.narx, 0))
const hammasi = computed(() => qatorlar.value.length > 0 && qatorlar.value.every(q => Math.abs(son(q.qabul) - q.dona) < 0.0005))
const muammo = computed(() => {
  for (const q of qatorlar.value) { const v = son(q.qabul); if (!Number.isFinite(v) || v < 0) return `"${q.nomi}": miqdor 0 yoki undan katta son bo'lsin` }
  if (!tanlangan.value.length) return 'Qabul qilinadigan miqdorni kiriting'
  return ''
})
function hammasiniQoy() { qatorlar.value.forEach(q => { q.qabul = String(q.dona) }) }

const tasdiq = ref(false)
const band = ref(false)
async function qabulQil() {
  if (band.value || muammo.value || !agentId.value) return
  band.value = true; tXato.value = ''
  const nomi = agent.value?.nomi || ''
  const dona = jamiQabul.value
  try {
    // "Hammasini qabul qilish" — qatorlarsiz (backend o'zi butun brakni oladi)
    const body: any = { agent_id: agentId.value, izoh: izoh.value.trim() || null }
    if (!hammasi.value) body.qatorlar = tanlangan.value.map(q => ({ tovar_id: q.tovar_id, dona: q.v }))
    const r = await avtolavkaApi.brakQabul(body)
    natija.value = { raqam: String(ol(r, 'raqam', 'hujjat.raqam', 'data.raqam') ?? ''), agent: nomi, dona }
    tasdiq.value = false; izoh.value = ''
    await royxat(); await tovarlar()
  } catch (e: any) { tXato.value = e?.message || "Qabul qilib bo'lmadi"; tasdiq.value = false }
  finally { band.value = false }
}
</script>

<template>
  <div class="pl">
    <div class="pl-hd">
      <div><h1>Brak qabul</h1><p>Agentlarda yig'ilgan yaroqsiz tovarni kompaniyaning "Brak ombori"ga qabul qilish. Qabul qilingan brak agent zimmasidan chiqadi</p></div>
      <div class="pl-hd-r"><button class="pl-btn" :disabled="yuklanmoqda" @click="royxat(); tovarlar()">Yangilash</button></div>
    </div>

    <p v-if="yoq404" class="pl-err">Bu bo'lim serverda hali yoqilmagan (backend yangilanishi kerak). Server javobi: {{ xato }}</p>
    <p v-else-if="xato" class="pl-err">{{ xato }}</p>

    <div v-if="natija" class="bq-ok">
      <b>Qabul qilindi{{ natija.raqam ? ' · ' + natija.raqam : '' }}</b>
      <span>{{ natija.agent }} — {{ fmtDona(natija.dona) }} dona brak "Brak ombori"ga o'tdi.</span>
      <button class="pl-btn sm" @click="natija = null">Yopish</button>
    </div>

    <div class="bq-grid">
      <!-- Brakli agentlar -->
      <div class="pl-card">
        <table class="pl-tbl">
          <thead><tr><th>Agent</th><th class="r">Necha xil</th><th class="r">Jami dona</th></tr></thead>
          <tbody>
            <tr v-for="a in agentlar" :key="a.id" class="bos" :class="{ on: a.id === agentId }" @click="agentId = a.id">
              <td><b>{{ a.nomi }}</b></td><td class="r">{{ a.xil || '—' }}</td><td class="r m">{{ fmtDona(a.dona) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-if="!agentlar.length && !yuklanmoqda && !xato" class="pl-bosh"><b>Agentlarda brak yo'q</b>Agent mijozdan yaroqsiz tovar qaytarib olganda shu yerda ko'rinadi.</div>
        <div v-if="yuklanmoqda && !agentlar.length" class="pl-bosh">Yuklanmoqda…</div>
      </div>

      <!-- Tanlangan agent braki -->
      <div class="pl-card bq-ong">
        <div v-if="!agentId" class="pl-bosh"><b>Agentni tanlang</b>Chapdagi ro'yxatdan agentni bosing — undagi brak tovarlar chiqadi.</div>
        <template v-else>
          <div class="bq-hd">
            <div><b>{{ agent?.nomi || 'Agent #' + agentId }}</b><small>{{ qatorlar.length }} xil · jami {{ fmtDona(jamiBrak) }} dona brak</small></div>
            <button v-if="qatorlar.length && !hammasi" class="pl-btn sm" @click="hammasiniQoy">Hammasini qo'yish</button>
          </div>
          <p v-if="tXato" class="pl-err">{{ tXato }}</p>
          <table v-if="qatorlar.length" class="pl-tbl">
            <thead><tr><th>Tovar</th><th class="r">Brakda</th><th class="r">Narx</th><th class="r">Summa</th><th class="r">Qabul qilinadigan, dona</th></tr></thead>
            <tbody>
              <tr v-for="q in qatorlar" :key="q.tovar_id" :class="{ 'bq-ortiq': son(q.qabul) > q.dona + 0.0005 }">
                <td><b>{{ q.nomi }}</b></td>
                <td class="r">{{ miqdorMatn(q.dona, q) }}</td>
                <td class="r">{{ q.narx ? fmt(q.narx) : '—' }}</td>
                <td class="r m">{{ q.narx ? fmt((son(q.qabul) || 0) * q.narx) : '—' }}</td>
                <td class="r"><input v-model="q.qabul" class="bq-in" inputmode="decimal" :aria-label="`${q.nomi} qabul qilinadigan miqdori`"/><small v-if="kgIshora(son(q.qabul), q)" style="display:block">{{ kgIshora(son(q.qabul), q) }}</small></td>
              </tr>
            </tbody>
            <tfoot><tr><td>Jami</td><td class="r">{{ fmtDona(jamiBrak) }}</td><td/><td class="r m">{{ fmt(jamiSumma) }}</td><td class="r m">{{ fmtDona(jamiQabul) }}</td></tr></tfoot>
          </table>
          <div v-else-if="tYuklanmoqda" class="pl-bosh">Yuklanmoqda…</div>
          <div v-else-if="!tXato" class="pl-bosh"><b>Bu agentda brak yo'q</b>Hammasi qabul qilingan.</div>

          <div v-if="qatorlar.length" class="bq-ft">
            <input v-model="izoh" class="bq-izoh" maxlength="255" placeholder="Izoh (ixtiyoriy)"/>
            <span v-if="muammo" class="pl-mut">{{ muammo }}</span>
            <button class="pl-btn pl-btn--p" :disabled="!!muammo || band" @click="tasdiq = true">{{ hammasi ? 'Hammasini qabul qilish' : 'Qabul qilish' }}</button>
          </div>
        </template>
      </div>
    </div>

    <!-- Tasdiq -->
    <div v-if="tasdiq" class="pl-ov" @mousedown.self="band || (tasdiq = false)">
      <div class="pl-m">
        <div class="pl-m-hd"><div><h3>Brakni qabul qilish</h3><p>{{ agent?.nomi }}</p></div><button class="pl-m-x" @click="tasdiq = false">×</button></div>
        <div class="pl-m-bd">
          <dl class="pl-kv">
            <dt>Qabul qilinadi</dt><dd>{{ tanlangan.length }} xil · {{ fmtDona(jamiQabul) }} dona{{ hammasi ? ' (hammasi)' : '' }}</dd>
            <template v-if="jamiSumma"><dt>Summasi</dt><dd>{{ fmt(jamiSumma) }} so'm</dd></template>
            <template v-if="izoh.trim()"><dt>Izoh</dt><dd>{{ izoh }}</dd></template>
          </dl>
          <p class="pl-mut">Tovar agentning brak hisobidan chiqib, kompaniyaning "Brak ombori"ga o'tadi. Miqdorni tekshirib oling.</p>
        </div>
        <div class="pl-m-ft"><button class="pl-btn" :disabled="band" @click="tasdiq = false">Ortga</button><button class="pl-btn pl-btn--p" :disabled="band" @click="qabulQil">{{ band ? 'Saqlanmoqda…' : 'Ha, qabul qilish' }}</button></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.bq-grid { display:grid; grid-template-columns:minmax(260px, 360px) minmax(0, 1fr); gap:14px; align-items:start; }
.bq-ong { min-height:160px; }
.pl-tbl tr.on td { background:var(--acc-soft, #f5f3ff); }
.pl-tbl tr.on td:first-child { box-shadow:inset 3px 0 0 var(--acc, #7c3aed); }
.bq-hd { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 14px; border-bottom:1px solid var(--line); }
.bq-hd b { display:block; font-size:14.5px; } .bq-hd small { color:var(--mut); font-size:12px; }
.bq-in { width:110px; height:32px; text-align:right; padding:0 8px; border:1px solid var(--line); border-radius:7px; background:var(--surface); color:var(--ink); font:inherit; }
.bq-ortiq td { background:#fffbeb; } .bq-ortiq .bq-in { border-color:#f59e0b; }
.bq-ft { display:flex; align-items:center; gap:10px; padding:12px 14px; border-top:1px solid var(--line); flex-wrap:wrap; }
.bq-izoh { flex:1; min-width:180px; height:36px; padding:0 10px; border:1px solid var(--line); border-radius:8px; background:var(--surface); color:var(--ink); font:inherit; font-size:13px; }
.bq-ok { display:flex; align-items:center; gap:12px; flex-wrap:wrap; padding:12px 14px; margin-bottom:12px; border-radius:11px; background:#dcfce7; color:#166534; font-size:13.5px; }
.bq-ok span { flex:1; min-width:200px; }
.pl-tbl td small { color:var(--mut); font-size:11.5px; }
.bq-ong > .pl-err { margin:10px 14px 0; }
@media (max-width:900px) { .bq-grid { grid-template-columns:1fr; } }
</style>
