<script setup lang="ts">
import AgentOptlar from '@/components/AgentOptlar.vue'
/* MIJOZLAR FAOLLIGI (backend §29) — oy bo'yicha reyting: kim nechta zakaz berdi, kim bermadi.
   GET /hisobot/mijoz-faollik?oy=YYYY-MM&min_zakaz=&agent_id=&holat=faol|nofaol&search=&page=
   Zakaz — bekor qilinmagan sotuv. Faol: shu oyda kamida N ta zakaz; nofaol: faol kartali, lekin zakazi N dan kam. */
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
// @ts-ignore
import { hisobotApi, agentApi } from '@/api/api'
import { useQidiruv } from '@/composables/useQidiruv'

const router = useRouter()
const LIMIT = 100
const pad = (v: number) => String(v).padStart(2, '0')
const oyKalit = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const joriyOy = () => oyKalit(new Date())
const OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const oyQism = (k: string): [number, number] => { const q = k.split('-').map(Number); return [q[0] || new Date().getFullYear(), q[1] || 1] }
const oyNomi = (k: string) => { const [y, m] = oyQism(k); return `${OYLAR[m - 1] || ''} ${y}` }

const f = reactive({ oy: joriyOy(), min: 1 as number | string, agent_id: '' as number | '', holat: 'faol' as 'faol' | 'nofaol', page: 1 })
const search = ref('')
const data = ref<any>(null)
const yuklanmoqda = ref(false)
const xato = ref('')
const agentlar = ref<any[]>([])

const rows = computed<any[]>(() => data.value?.rows || [])
const jami = computed(() => data.value?.jami || { soni: 0, summa: 0, zakaz: 0 })
const minSon = computed(() => { const n = Math.floor(Number(f.min)); return Number.isFinite(n) && n >= 1 ? Math.min(n, 1000) : 1 })
const nofaol = computed(() => f.holat === 'nofaol')
const sahifalar = computed(() => Math.max(1, Math.ceil((jami.value.soni || 0) / LIMIT)))

const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(Number(v) || 0))
const OY_Q = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek']
const sana = (s: string | null) => { if (!s) return ''; const d = new Date(s); return isNaN(+d) ? '' : `${d.getDate()}-${OY_Q[d.getMonth()]} ${d.getFullYear()}` }

const qd = useQidiruv<any>({
  matn: search, yuklanmoqda,
  kalit: () => [f.oy, minSon.value, f.agent_id, f.holat, f.page],
  yukla: m => {
    xato.value = ''
    return hisobotApi.mijozFaollik({ oy: f.oy, min_zakaz: minSon.value, holat: f.holat, page: f.page, ...(f.agent_id ? { agent_id: f.agent_id } : {}), ...(m ? { search: m } : {}) })
  },
  qolla: d => { data.value = d },
  // Backend xabari (masalan, min_zakaz chegarasi) o'zgarishsiz ko'rsatiladi
  xato: e => { xato.value = e?.message || "Yuklab bo'lmadi" },
})
const yukla = () => qd.qayta()
/* Filtr o'zgarsa birinchi sahifadan */
function filtr() { f.page = 1; yukla() }
function tab(h: 'faol' | 'nofaol') { if (f.holat !== h) { f.holat = h; filtr() } }
function oySur(n: number) {
  const [y, m] = oyQism(f.oy)
  const k = oyKalit(new Date(y, m - 1 + n, 1))
  if (k <= joriyOy()) { f.oy = k; filtr() }
}
function sahifaga(n: number) { f.page = Math.min(Math.max(1, n), sahifalar.value); yukla() }
const mijozga = (r: any) => router.push(`/mijozlar/oldi-berdi?mijoz=${r.id}`)

onMounted(() => {
  yukla()
  // Agent filtri — dillerlar ham ro'yxatda. Ruxsat bo'lmasa filtr shunchaki bo'sh qoladi
  agentApi.getAll().then((a: any) => {
    agentlar.value = (Array.isArray(a) ? a : a?.data || []).map((x: any) => ({ id: x.id, nomi: x.fullname, diller: !!x.diller }))
      .sort((x: any, y: any) => Number(x.diller) - Number(y.diller) || String(x.nomi).localeCompare(String(y.nomi)))
  }).catch(() => { agentlar.value = [] })
})
</script>

<template>
  <div class="pl">
    <div class="pl-hd">
      <div><h1>Mijozlar faolligi</h1><p>Tanlangan oyda kim nechta zakaz berdi va kim bermadi. Zakaz — bekor qilinmagan sotuv; reyting summa bo'yicha</p></div>
      <div class="pl-hd-r"><button class="pl-btn" :disabled="yuklanmoqda" @click="yukla">Yangilash</button></div>
    </div>

    <div class="pl-fil">
      <div class="mf-oy">
        <button class="pl-btn sm" title="Oldingi oy" @click="oySur(-1)">‹</button>
        <input v-model="f.oy" type="month" :max="joriyOy()" aria-label="Oy" @change="f.oy ? filtr() : (f.oy = joriyOy(), filtr())"/>
        <button class="pl-btn sm" title="Keyingi oy" :disabled="f.oy >= joriyOy()" @click="oySur(1)">›</button>
      </div>
      <label class="mf-min" title="Shu oyda kamida shuncha zakaz bergan mijoz faol hisoblanadi">Kamida
        <input v-model="f.min" type="number" min="1" max="1000" step="1" @change="f.min = minSon; filtr()"/> ta zakaz
      </label>
      <Tanlov ikon="agent" v-model="f.agent_id" @change="filtr">
        <option value="">Barcha agentlar</option>
        <!-- 2026-12-15 diller ajratildi: <option v-for="a in agentlar" :key="a.id" :value="a.id">{{ a.nomi }}{{ a.diller ? ' (diller)' : '' }}</option> -->
        <AgentOptlar :royxat="agentlar"/>
      </Tanlov>
      <input v-model="search" class="mf-q" maxlength="100" placeholder="Mijoz nomi yoki telefon" @input="f.page = 1" @keydown.enter="qd.darhol()"/>
    </div>

    <div class="pl-tabs">
      <button class="pl-tab" :class="{ on: !nofaol }" @click="tab('faol')">Faol ({{ data ? fmt(data.faol_soni) : '…' }})</button>
      <button class="pl-tab" :class="{ on: nofaol }" @click="tab('nofaol')">Zakaz bermaganlar ({{ data ? fmt(data.nofaol_soni) : '…' }})</button>
    </div>

    <div v-if="!nofaol" class="pl-kpi">
      <div class="pl-k"><small>Faol mijozlar</small><b>{{ fmt(jami.soni) }}</b><em>ta · {{ oyNomi(f.oy) }}</em></div>
      <div class="pl-k"><small>Zakazlar</small><b>{{ fmt(jami.zakaz) }}</b><em>ta</em></div>
      <div class="pl-k"><small>Summa</small><b>{{ fmt(jami.summa) }}</b><em>so'm</em></div>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>

    <div class="pl-card">
      <table v-if="!nofaol" class="pl-tbl">
        <thead><tr><th class="mf-o">O'rin</th><th>Mijoz</th><th>Telefon</th><th>Agent</th><th class="r">Zakazlar soni</th><th class="r">Summa</th><th>Oxirgi zakaz</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="bos" title="Mijoz kartasini ochish" @click="mijozga(r)">
            <td class="mf-o"><span :class="{ top: r.orin <= 3 }">{{ r.orin }}</span></td>
            <td><b class="pl-link">{{ r.nomi }}</b><small v-if="r.manzil">{{ r.manzil }}</small></td>
            <td>{{ r.telefon || '—' }}</td>
            <td>{{ r.agent_nomi || '—' }}<span v-if="r.diller" class="pl-bg pl-bg--pl mf-d">diller</span></td>
            <td class="r m">{{ fmt(r.zakaz_soni) }}</td>
            <td class="r m">{{ fmt(r.summa) }}</td>
            <td>{{ sana(r.oxirgi_zakaz) || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <table v-else class="pl-tbl">
        <thead><tr><th>Mijoz</th><th>Telefon</th><th>Agent</th><th class="r">Shu oydagi zakazlar</th><th>Oxirgi zakaz (umuman)</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="bos" title="Mijoz kartasini ochish" @click="mijozga(r)">
            <td><b class="pl-link">{{ r.nomi }}</b><small v-if="r.manzil">{{ r.manzil }}</small></td>
            <td>{{ r.telefon || '—' }}</td>
            <td>{{ r.agent_nomi || '—' }}<span v-if="r.diller" class="pl-bg pl-bg--pl mf-d">diller</span></td>
            <td class="r m">{{ fmt(r.zakaz_soni) }}<small v-if="r.zakaz_soni > 0">{{ minSon }} tadan kam</small></td>
            <td><template v-if="r.oxirgi_zakaz_umuman">{{ sana(r.oxirgi_zakaz_umuman) }}</template><span v-else class="pl-neg">hech qachon</span></td>
          </tr>
        </tbody>
      </table>
      <div v-if="!rows.length && !yuklanmoqda && !xato" class="pl-bosh">
        <template v-if="nofaol"><b>Zakaz bermagan mijoz yo'q</b>{{ oyNomi(f.oy) }}da barcha faol mijozlar kamida {{ minSon }} ta zakaz bergan.</template>
        <template v-else><b>{{ oyNomi(f.oy) }}da faol mijoz yo'q</b>Shu oyda kamida {{ minSon }} ta zakaz bergan mijoz topilmadi. Oyni yoki filtrni o'zgartirib ko'ring.</template>
      </div>
      <div v-if="yuklanmoqda && !rows.length" class="pl-bosh">Yuklanmoqda…</div>
    </div>

    <div v-if="sahifalar > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="f.page <= 1 || yuklanmoqda" @click="sahifaga(f.page - 1)">‹ Oldingi</button>
      <span>{{ f.page }} / {{ sahifalar }}-sahifa · jami {{ fmt(jami.soni) }} ta</span>
      <button class="pl-btn sm" :disabled="f.page >= sahifalar || yuklanmoqda" @click="sahifaga(f.page + 1)">Keyingi ›</button>
    </div>
  </div>
</template>

<style scoped>
.mf-oy { display:inline-flex; align-items:center; gap:4px; }
.mf-min { display:inline-flex; align-items:center; gap:6px; font-size:13px; color:var(--ink2, var(--ink)); white-space:nowrap; }
.mf-min input { width:64px; text-align:center; }
.mf-q { min-width:220px; flex:1; max-width:320px; }
.mf-o { width:56px; }
.mf-o span { display:inline-flex; min-width:26px; height:24px; padding:0 6px; align-items:center; justify-content:center; border-radius:7px; background:var(--hov); font-weight:600; font-size:12.5px; font-variant-numeric:tabular-nums; }
.mf-o span.top { background:#fef3c7; color:#92400e; }
.mf-d { margin-left:6px; }
.pl-tbl td small { display:block; font-size:11.5px; color:var(--mut); font-weight:400; }
</style>
