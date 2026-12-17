<script setup lang="ts">
import AgentOptlar from '@/components/AgentOptlar.vue'
/* ALMASHTIRISHLAR JURNALI (backend §36). Almashtirish agent ilovasida qilinadi:
   mijoz tovarni qaytaradi, o'rniga boshqa tovar oladi; farq naqd yoki qarz orqali yopiladi.
     GET /avtolavka/almashtirishlar?dan&gacha&agent_id&mijoz_id&search&page&limit
   Javob: { jami: { soni, qaytgan, yangi, farq }, rows: [savdo_almashtirish + qaytgan[], berilgan[]] }, sahifada 100 ta.
   farq = yangi_summa − qaytgan_summa (musbat — mijoz qo'shimcha to'laydi); farq_usul: 'naqd' | 'balans'.
   Backendda matnli qidiruv yo'q — qidiruv yuklangan sahifa ichida (mijoz, raqam, agent) ishlaydi.
   2026-12-17 (backend §44): ADMIN TASDIG'I — holat kutilmoqda | tasdiqlangan | rad_etildi. Yangi sotuv darhol (qarzga);
   qaytgan tovar va farq tasdiqda. avtolavka:approve — Tasdiqlash / Rad (sabab); rad etilsa yangi sotuv qoladi. */
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
// @ts-ignore
import { avtolavkaApi, agentApi } from '@/api/api'
import { useQidiruv } from '@/composables/useQidiruv'
import { miqdorMatn } from '@/utils/birlik'
import { authStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'

const route = useRoute()
const toast = useToast()
const tasdiqlaydi = computed(() => authStore.hasPerm('avtolavka', 'approve'))
const HOLAT: Record<string, [string, string]> = { kutilmoqda: ['Tasdiq kutmoqda', 'pl-bg--kut'], tasdiqlangan: ['Tasdiqlangan', 'pl-bg--ok'], rad_etildi: ['Rad etildi', 'pl-bg--rad'] }
const holatNom = (h: string) => HOLAT[h || 'tasdiqlangan'] || [h, '']
const fmt = (v: unknown) => Math.round(Number(v) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')
const miq = (v: unknown) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(Number(v) || 0)
const vaqt = (s: any) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? String(s) : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const kun = (d: Date) => { const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
const xatoMatn = (e: any) => (e?.message === 'session_expired' ? '' : e?.status === 403 ? "Ruxsat yo'q" : e?.status === 404 ? "Bu bo'lim serverda hali yo'q — backend yangilanishi kerak" : e?.message || 'Xatolik')
const ol = (o: any, ...k: string[]) => { for (const x of k) { const v = x.split('.').reduce((a: any, p) => (a == null ? a : a[p]), o); if (v !== undefined && v !== null) return v } return undefined }
const massiv = (d: any, ...k: string[]): any[] => (Array.isArray(d) ? d : (k.map(x => ol(d, x)).find(Array.isArray) || []))

const bugun = new Date(), oyBoshi = new Date(bugun.getFullYear(), bugun.getMonth(), 1)
const f = reactive({ dan: kun(oyBoshi), gacha: kun(bugun), agent_id: route.query.agent ? String(route.query.agent) : '', mijoz_id: route.query.mijoz ? String(route.query.mijoz) : '', holat: typeof route.query.holat === 'string' ? route.query.holat : '', page: 1 })
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const LIMIT = 100
const rows = ref<any[]>([])
const jami = ref({ soni: 0, qaytgan: 0, berilgan: 0, farq: 0 })
const agentlar = ref<any[]>([])
const yuklanmoqda = ref(false), xato = ref('')

/* Qatorni bir xil ko'rinishga keltirish */
function qatorMap(r: any) {
  const qaytgan = Number(ol(r, 'qaytgan_summa', 'qaytarilgan_summa', 'qaytgan.summa', 'qaytarish_summa')) || 0
  const berilgan = Number(ol(r, 'berilgan_summa', 'berilgan.summa', 'yangi_summa', 'sotuv_summa')) || 0
  const farqXom = ol(r, 'farq', 'farq_summa')
  return {
    asl: r, id: ol(r, 'id'), raqam: String(ol(r, 'raqam') ?? '#' + ol(r, 'id')), sana: ol(r, 'sana', 'createdAt', 'vaqt'),
    agent: String(ol(r, 'agent.nomi', 'agent.fullname', 'agent_nomi') ?? '—'), mijoz: String(ol(r, 'mijoz.nomi', 'mijoz_nomi') ?? '—'),
    aslChek: ol(r, 'asl_sotuv.raqam', 'sotuv.raqam', 'asl_chek.raqam', 'asl_raqam', 'asl_chek'), yangiChek: ol(r, 'ariza_raqam', 'yangi_sotuv.raqam', 'yangi_chek.raqam', 'yangi_raqam', 'yangi_chek'),
    qaytgan, berilgan,
    // Farq: musbat — mijoz qo'shimcha to'laydi, manfiy — mijozga qaytariladi
    farq: farqXom !== undefined ? Number(farqXom) || 0 : berilgan - qaytgan,
    usul: String(ol(r, 'farq_usul', 'farq_usuli') ?? ''),
    holat: String(ol(r, 'holat') ?? 'tasdiqlangan'), radSababi: String(ol(r, 'rad_sababi') ?? ''),
    tasdiqlagan: String(ol(r, 'tasdiqlagan_nomi') ?? ''), tasdiqVaqt: ol(r, 'tasdiq_vaqt'),
  }
}
const naqdmi = (u: string) => /naq[dt]/i.test(u)
function farqBelgi(r: any): { nom: string; sinf: string } | null {
  if (r.holat === 'kutilmoqda') return { nom: naqdmi(r.usul) ? 'naqd · tasdiqda' : 'balans · tasdiqda', sinf: 'pl-bg--kut' }
  if (r.holat === 'rad_etildi') return { nom: 'qaytgan hisoblanmadi', sinf: 'pl-bg--rad' }
  if (Math.abs(r.farq) < 0.5) return { nom: 'farqsiz', sinf: '' }
  if (r.farq > 0) return naqdmi(r.usul) ? { nom: "naqd to'landi", sinf: 'pl-bg--ok' } : { nom: 'qarzga', sinf: 'pl-bg--kut' }
  return naqdmi(r.usul) ? { nom: 'naqd qaytarildi', sinf: 'pl-bg--kut' } : { nom: 'qarzdan ayirildi', sinf: 'pl-bg--ok' }
}

const qd = useQidiruv<any>({
  matn: ref(''), yuklanmoqda,
  kalit: () => [f.dan, f.gacha, f.agent_id, f.mijoz_id, f.holat, f.page],
  yukla: m => {
    xato.value = ''
    const p: Record<string, any> = Object.fromEntries(Object.entries({ ...f, limit: LIMIT }).filter(([, v]) => v !== '' && v != null))
    return avtolavkaApi.almashtirishlar(p)
  },
  qolla: d => {
    rows.value = massiv(d, 'data', 'rows').map(qatorMap)
    const j = d?.jami || {}
    const q = Number(ol(j, 'qaytgan', 'qaytgan_summa', 'qaytarilgan_summa')), b = Number(ol(j, 'yangi', 'berilgan_summa', 'berilgan', 'yangi_summa'))
    jami.value = {
      soni: Number(ol(j, 'soni')) || rows.value.length,
      qaytgan: Number.isFinite(q) ? q : rows.value.reduce((s, r) => s + r.qaytgan, 0),
      berilgan: Number.isFinite(b) ? b : rows.value.reduce((s, r) => s + r.berilgan, 0),
      farq: ol(j, 'farq', 'farq_summa') !== undefined ? Number(ol(j, 'farq', 'farq_summa')) || 0 : rows.value.reduce((s, r) => s + r.farq, 0),
    }
  },
  xato: e => { xato.value = xatoMatn(e); rows.value = [] },
})
const yukla = () => qd.qayta()
/* Qidiruv — yuklangan sahifa ichida */
const korinadi = computed(() => {
  const m = search.value.trim().toLowerCase()
  return m ? rows.value.filter(r => [r.mijoz, r.raqam, r.agent, r.aslChek, r.yangiChek].some(x => String(x || '').toLowerCase().includes(m))) : rows.value
})
function filtr() {
  if (f.dan && f.gacha && f.dan > f.gacha) { xato.value = "Boshlanish sanasi tugash sanasidan keyin bo'lmasin"; return }
  f.page = 1; yukla()
}
/* Chek jurnalda 90 kun orqadan qidiriladi (asl sotuv almashtirishdan oldin bo'lgan) */
const chekYol = (r: any, raqam: string) => { const g = new Date(r.sana || Date.now()), d = new Date(g); d.setDate(d.getDate() - 90); return { path: '/avtolavka/sotuvlar', query: { q: raqam, dan: kun(d), gacha: kun(isNaN(+g) ? new Date() : g) } } }

/* ── Tafsilot ── */
const t = reactive<{ ochiq: boolean; r: any; qaytgan: any[]; berilgan: any[]; yuklanmoqda: boolean; xato: string }>({ ochiq: false, r: null, qaytgan: [], berilgan: [], yuklanmoqda: false, xato: '' })
const tovarMap = (q: any) => ({
  tovar_id: ol(q, 'tovar_id', 'tovar.id') ?? null,
  nomi: String(ol(q, 'tovar_nomi', 'nomi', 'tovar.nomi') ?? '—'), dona: Number(ol(q, 'dona', 'jami_dona', 'miqdor')) || 0,
  narx: Number(ol(q, 'narx')) || 0, summa: Number(ol(q, 'summa')) || 0, yaroqsiz: q?.yaroqli === false || !!ol(q, 'yaroqsiz', 'brak') || Number(ol(q, 'yaroqsiz_dona', 'brak_dona')) > 0,
})
function tovarlarniOl(d: any) {
  t.qaytgan = massiv(d, 'qaytgan', 'qaytgan_tovarlar', 'qaytgan.qatorlar', 'qaytarilgan', 'qaytarish.qatorlar').map(tovarMap)
  t.berilgan = massiv(d, 'berilgan', 'berilgan_tovarlar', 'berilgan.qatorlar', 'yangi_sotuv.qatorlar').map(tovarMap)
}
/* Tasdiqlash / rad etish */
const am = reactive({ amal: '', sabab: '', xato: '', band: false })
async function bajar(amal: 'tasdiqla' | 'rad') {
  if (am.band || !t.r) return
  const sabab = am.sabab.trim()
  if (amal === 'rad' && (sabab.length < 3 || sabab.length > 500)) { am.amal = 'rad'; am.xato = sabab.length < 3 ? 'Sababni yozing (kamida 3 ta belgi)' : 'Sabab 500 belgidan oshmasin'; return }
  am.band = true; am.xato = ''
  try {
    if (amal === 'tasdiqla') await avtolavkaApi.almashtirishTasdiqla(t.r.id)
    else await avtolavkaApi.almashtirishRad(t.r.id, sabab)
    toast.success(amal === 'tasdiqla' ? 'Almashtirish tasdiqlandi' : 'Almashtirish rad etildi', `${t.r.raqam} · ${t.r.mijoz}`)
    am.amal = ''; am.sabab = ''
    t.ochiq = false
    yukla()
  } catch (e: any) { am.xato = xatoMatn(e) } finally { am.band = false }
}

async function och(r: any) {
  am.amal = ''; am.sabab = ''; am.xato = ''
  Object.assign(t, { ochiq: true, r, qaytgan: [], berilgan: [], yuklanmoqda: false, xato: '' })
  tovarlarniOl(r.asl)
  if (t.qaytgan.length || t.berilgan.length) return
  // Ro'yxatda tovarlar kelmagan bo'lsa — bitta hujjatni alohida so'raymiz
  t.yuklanmoqda = true
  try { const d = await avtolavkaApi.almashtirish(r.id); if (t.r === r) { tovarlarniOl(d); t.r = { ...r, ...qatorMap({ ...r.asl, ...d }) } } }
  catch (e: any) { if (t.r === r) t.xato = xatoMatn(e) }
  finally { t.yuklanmoqda = false }
}

onMounted(() => {
  agentApi.spravochnik().then((d: any) => { agentlar.value = d?.agentlar || [] }).catch(() => {})
  yukla()
})
</script>

<template>
  <div class="pl">
    <div class="pl-hd">
      <div><h1>Almashtirishlar</h1><p>Agent ilovada mijozning tovarini boshqasiga almashtirgan hujjatlar. Yangi tovar darhol sotiladi; qaytgan tovar va farq admin tasdiqlagach hisoblanadi</p></div>
      <div class="pl-hd-r"><button class="pl-btn" :disabled="yuklanmoqda" @click="yukla">Yangilash</button></div>
    </div>

    <div class="pl-kpi">
      <div class="pl-k"><small>Almashtirishlar</small><b>{{ jami.soni || 0 }}</b><em>ta · tanlangan davrda</em></div>
      <div class="pl-k"><small>Qaytgan</small><b>{{ fmt(jami.qaytgan) }}</b><em>so'm · mijoz qaytargan tovar</em></div>
      <div class="pl-k"><small>Berilgan</small><b>{{ fmt(jami.berilgan) }}</b><em>so'm · o'rniga berilgan tovar</em></div>
      <div class="pl-k"><small>Farq</small><b>{{ jami.farq > 0 ? '+' : '' }}{{ fmt(jami.farq) }}</b><em>so'm · {{ jami.farq >= 0 ? 'mijozlar qo\'shimcha to\'ladi' : 'mijozlarga qaytarildi' }}</em></div>
    </div>

    <div class="pl-fil">
      <input v-model="f.dan" type="date" :max="f.gacha || undefined" @change="filtr"/><span class="pl-mut">—</span><input v-model="f.gacha" type="date" :min="f.dan || undefined" @change="filtr"/>
      <Tanlov ikon="agent" v-model="f.agent_id" @change="filtr"><option value="">Barcha agentlar</option><AgentOptlar :royxat="agentlar"/></Tanlov>
      <Tanlov ikon="holat" v-model="f.holat" @change="filtr"><option value="">Barcha holatlar</option><option value="kutilmoqda">Tasdiq kutmoqda</option><option value="tasdiqlangan">Tasdiqlangan</option><option value="rad_etildi">Rad etilgan</option></Tanlov>
      <input v-model="search" class="al-q" maxlength="100" placeholder="Mijoz, agent yoki raqam" title="Yuklangan ro'yxat ichida qidiradi"/>
      <button v-if="f.mijoz_id" class="pl-btn sm" @click="f.mijoz_id = ''; filtr()">Mijoz filtri × </button>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>

    <div class="pl-card">
      <table class="pl-tbl">
        <thead><tr><th>Raqam</th><th>Sana</th><th>Agent</th><th>Mijoz</th><th>Asl chek</th><th class="r">Qaytgan</th><th class="r">Berilgan</th><th class="r">Farq</th><th>Holat</th></tr></thead>
        <tbody>
          <tr v-for="r in korinadi" :key="r.id" class="bos" title="Tafsilotni ochish" @click="och(r)">
            <td><b>{{ r.raqam }}</b></td>
            <td>{{ vaqt(r.sana) }}</td>
            <td>{{ r.agent }}</td>
            <td>{{ r.mijoz }}</td>
            <td @click.stop><RouterLink v-if="r.aslChek" :to="chekYol(r, r.aslChek)" class="pl-link" title="Asl sotuv chekini ochish">{{ r.aslChek }}</RouterLink><span v-else>—</span></td>
            <td class="r m">{{ fmt(r.qaytgan) }}</td>
            <td class="r m">{{ fmt(r.berilgan) }}</td>
            <td class="r m">
              {{ r.farq > 0 ? '+' : '' }}{{ fmt(r.farq) }}
              <small v-if="farqBelgi(r)"><span class="pl-bg" :class="farqBelgi(r)!.sinf">{{ farqBelgi(r)!.nom }}</span></small>
            </td>
            <td>
              <span class="pl-bg" :class="holatNom(r.holat)[1]">{{ holatNom(r.holat)[0] }}</span>
              <small v-if="r.holat === 'rad_etildi' && r.radSababi" class="pl-neg" :title="r.radSababi">{{ r.radSababi }}</small>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="rows.length"><tr><td colspan="5">Jami: {{ jami.soni }} ta</td><td class="r m">{{ fmt(jami.qaytgan) }}</td><td class="r m">{{ fmt(jami.berilgan) }}</td><td class="r m">{{ jami.farq > 0 ? '+' : '' }}{{ fmt(jami.farq) }}</td><td></td></tr></tfoot>
      </table>
      <div v-if="rows.length && !korinadi.length" class="pl-bosh"><b>Qidiruv bo'yicha topilmadi</b>Shu sahifadagi {{ rows.length }} ta hujjat ichida "{{ search }}" yo'q.</div>
      <div v-if="!rows.length && !yuklanmoqda && !xato" class="pl-bosh"><b>Bu davrda almashtirish yo'q</b>Agent ilovada tovarni almashtirganda shu yerda chiqadi.</div>
      <Skelet v-if="yuklanmoqda && !rows.length"/>
    </div>
    <div v-if="rows.length >= LIMIT || f.page > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="f.page <= 1" @click="f.page--; yukla()">‹ Oldingi</button><span>{{ f.page }}-sahifa</span><button class="pl-btn sm" :disabled="rows.length < LIMIT" @click="f.page++; yukla()">Keyingi ›</button>
    </div>

    <div v-if="t.ochiq" class="pl-ov" @mousedown.self="t.ochiq = false">
      <div class="pl-m pl-m--keng">
        <div class="pl-m-hd"><div><h3>Almashtirish — {{ t.r.raqam }}</h3><p>{{ t.r.agent }} · {{ t.r.mijoz }} · {{ vaqt(t.r.sana) }}</p></div><button class="pl-m-x" @click="t.ochiq = false">×</button></div>
        <div class="pl-m-bd">
          <div v-if="t.r.holat === 'kutilmoqda'" class="al-izoh">
            <b>Admin tasdig'ini kutmoqda.</b> Yangi tovar allaqachon mijozga sotilgan (qarzga). Qaytgan tovar omborga, uning qiymati mijoz balansiga va farq ({{ naqdmi(t.r.usul) ? 'naqd' : 'balans' }}) tasdiqlanganda hisoblanadi. Rad etilsa — yangi sotuv oddiy sotuv bo'lib qoladi. Summalar taxminiy.
          </div>
          <dl class="pl-kv">
            <dt>Holat</dt><dd><span class="pl-bg" :class="holatNom(t.r.holat)[1]">{{ holatNom(t.r.holat)[0] }}</span><template v-if="t.r.tasdiqlagan"> · {{ t.r.tasdiqlagan }}, {{ vaqt(t.r.tasdiqVaqt) }}</template></dd>
            <template v-if="t.r.radSababi"><dt>Rad sababi</dt><dd class="pl-neg">{{ t.r.radSababi }}</dd></template>
            <dt>Qaytgan</dt><dd>{{ fmt(t.r.qaytgan) }} so'm</dd>
            <dt>Berilgan</dt><dd>{{ fmt(t.r.berilgan) }} so'm</dd>
            <dt>Farq</dt><dd>{{ t.r.farq > 0 ? '+' : '' }}{{ fmt(t.r.farq) }} so'm<template v-if="farqBelgi(t.r)"> · {{ farqBelgi(t.r)!.nom }}</template></dd>
            <dt>Cheklar</dt>
            <dd>
              <RouterLink v-if="t.r.aslChek" :to="chekYol(t.r, t.r.aslChek)" class="pl-link">Asl chek {{ t.r.aslChek }}</RouterLink>
              <template v-if="t.r.aslChek && t.r.yangiChek"> · </template>
              <RouterLink v-if="t.r.yangiChek" :to="chekYol(t.r, t.r.yangiChek)" class="pl-link">Yangi sotuv {{ t.r.yangiChek }}</RouterLink>
              <template v-if="!t.r.aslChek && !t.r.yangiChek">—</template>
            </dd>
          </dl>
          <p v-if="t.xato" class="pl-err">{{ t.xato }}</p>
          <Skelet v-if="t.yuklanmoqda"/>
          <template v-else>
            <h4 class="al-h">Qaytgan tovarlar</h4>
            <table v-if="t.qaytgan.length" class="pl-tbl">
              <thead><tr><th>Tovar</th><th class="r">Miqdor</th><th class="r">Narx</th><th class="r">Summa</th></tr></thead>
              <tbody><tr v-for="(q, i) in t.qaytgan" :key="i"><td>{{ q.nomi }}<span v-if="q.yaroqsiz" class="pl-bg pl-bg--rad al-y">yaroqsiz</span></td><td class="r">{{ miqdorMatn(q.dona, q) }}</td><td class="r">{{ fmt(q.narx) }}</td><td class="r m">{{ fmt(q.summa) }}</td></tr></tbody>
            </table>
            <p v-else class="pl-mut">Ro'yxat kelmadi</p>
            <h4 class="al-h">Berilgan tovarlar</h4>
            <table v-if="t.berilgan.length" class="pl-tbl">
              <thead><tr><th>Tovar</th><th class="r">Miqdor</th><th class="r">Narx</th><th class="r">Summa</th></tr></thead>
              <tbody><tr v-for="(q, i) in t.berilgan" :key="i"><td>{{ q.nomi }}</td><td class="r">{{ miqdorMatn(q.dona, q) }}</td><td class="r">{{ fmt(q.narx) }}</td><td class="r m">{{ fmt(q.summa) }}</td></tr></tbody>
            </table>
            <p v-else class="pl-mut">Ro'yxat kelmadi</p>
          </template>
        </div>
        <div v-if="tasdiqlaydi && t.r.holat === 'kutilmoqda' && am.amal === 'rad'" class="pl-m-bd al-rad">
          <label class="pl-f"><span>Rad etish sababi <i>*</i></span><textarea v-model="am.sabab" rows="2" maxlength="500" placeholder="Nima uchun rad etilyapti — agent ilovada ko'radi"/></label>
        </div>
        <p v-if="am.xato" class="pl-err al-xato">{{ am.xato }}</p>
        <div class="pl-m-ft">
          <template v-if="tasdiqlaydi && t.r.holat === 'kutilmoqda'">
            <template v-if="am.amal === 'rad'">
              <button class="pl-btn" :disabled="am.band" @click="am.amal = ''; am.xato = ''">Orqaga</button>
              <button class="pl-btn pl-btn--x" :disabled="am.band" @click="bajar('rad')">Rad etish</button>
            </template>
            <template v-else>
              <button class="pl-btn pl-btn--x" :disabled="am.band" @click="am.amal = 'rad'; am.xato = ''">Rad etish…</button>
              <button class="pl-btn pl-btn--ok" :disabled="am.band" @click="bajar('tasdiqla')">{{ am.band ? 'Bajarilmoqda…' : 'Tasdiqlash' }}</button>
            </template>
          </template>
          <button class="pl-btn" @click="t.ochiq = false">Yopish</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.al-q { min-width:220px; }
.pl-tbl td small { display:block; margin-top:2px; }
.al-h { margin:14px 0 6px; font-size:13px; font-weight:600; }
.al-y { margin-left:6px; }
.al-izoh { margin-bottom:12px; padding:10px 12px; border-radius:10px; background:rgba(217,119,6,.1); color:#92400e; font-size:12.5px; line-height:1.5; }
.al-rad { padding-top:0; }
.al-xato { margin:0 22px 10px; }
</style>
