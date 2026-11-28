<script setup lang="ts">
/* AGENT OYLIK KPI (backend §30) — GET /agents/:id/kpi?oy=YYYY-MM (mobil ilovadagi KPI bilan bir xil hisob).
   Oy sahifa davridan mustaqil tanlanadi: oldingi / keyingi, kelajak oy yo'q. */
import { ref, computed, watch } from 'vue'
// @ts-ignore
import { agentApi } from '@/api/api'
import KpiKarta from './KpiKarta.vue'
import UstunGrafik from './UstunGrafik.vue'
import { fmt, fmtMiqdor, qisqa, foizFmt, IKON, RANG } from './hisobot'

const props = defineProps<{ agentId: number }>()

const pad = (v: number) => String(v).padStart(2, '0')
const oyKalit = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
const joriyOy = () => oyKalit(new Date())
const OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const oyQism = (k: string): [number, number] => { const q = k.split('-').map(Number); return [q[0] || new Date().getFullYear(), q[1] || 1] }
const oyNomi = (k: string) => { const [y, m] = oyQism(k); return `${OYLAR[m - 1] || ''} ${y}` }

const oy = ref(joriyOy())
const d = ref<any>(null)
const yuklanmoqda = ref(false)
const xato = ref('')
let navbat = 0

async function yukla() {
  const n = ++navbat
  yuklanmoqda.value = true; xato.value = ''
  try {
    const r = await agentApi.kpi(props.agentId, { oy: oy.value })
    if (n === navbat) d.value = r
  } catch (e: any) {
    // Backend xabari (400/403) o'zgarishsiz ko'rsatiladi
    if (n === navbat) { d.value = null; xato.value = e?.message || "KPI yuklab bo'lmadi" }
  } finally { if (n === navbat) yuklanmoqda.value = false }
}
function oySur(n: number) {
  const [y, m] = oyQism(oy.value)
  const k = oyKalit(new Date(y, m - 1 + n, 1))
  if (k <= joriyOy()) oy.value = k
}
watch([() => props.agentId, oy], yukla, { immediate: true })

const s = computed(() => d.value?.savdo || {})
const t = computed(() => d.value?.tashrif || {})
const m = computed(() => d.value?.marshrut || {})
const q = computed(() => d.value?.qarz_yigildi || {})
const rejaBor = computed(() => s.value.plan_foiz !== null && s.value.plan_foiz !== undefined)
const rejaEni = computed(() => Math.max(0, Math.min(100, Number(s.value.plan_foiz) || 0)))
const kunlik = computed(() => (d.value?.kunlik || []).map((x: any) => ({ k: x.sana, summa: Number(x.summa) || 0 })))
</script>

<template>
  <section class="hs-karta ak">
    <div class="hs-karta-hd">
      <span class="hs-karta-ic"><svg viewBox="0 0 24 24" v-html="IKON.pirog"/></span>
      <div class="hs-kt"><h2>Oylik KPI</h2><p>{{ oyNomi(oy) }} · agent ilovasidagi KPI bilan bir xil hisob</p></div>
      <div class="ak-oy">
        <button class="hs-btn hs-btn--s" title="Oldingi oy" @click="oySur(-1)">‹</button>
        <input v-model="oy" type="month" :max="joriyOy()" aria-label="Oy" @change="oy || (oy = joriyOy())"/>
        <button class="hs-btn hs-btn--s" title="Keyingi oy" :disabled="oy >= joriyOy()" @click="oySur(1)">›</button>
      </div>
    </div>

    <div class="hs-karta-b">
      <p v-if="xato" class="ak-xato">{{ xato }}</p>
      <div v-else-if="!d" class="hs-grid hs-grid--kpi"><div v-for="i in 4" :key="i" class="hs-skelet" style="height:96px"/></div>

      <template v-else>
        <!-- Oylik savdo / reja -->
        <div class="ak-reja" :class="{ xira: yuklanmoqda }">
          <div class="ak-reja-t">
            <div><small>Oylik savdo</small><b>{{ fmt(s.summa) }} <i>so'm</i></b></div>
            <div v-if="rejaBor" class="r"><small>Reja</small><b>{{ fmt(s.plan) }} <i>so'm</i></b></div>
            <div v-else class="r"><small>Reja</small><b class="yoq">Reja belgilanmagan</b></div>
          </div>
          <template v-if="rejaBor">
            <div class="ak-bar"><i :style="{ width: rejaEni + '%' }" :class="{ ok: s.plan_foiz >= 100 }"/></div>
            <div class="ak-reja-f">
              <span><b>{{ foizFmt(s.plan_foiz) }}</b> bajarildi</span>
              <span v-if="s.qolgan > 0">Qolgan: <b>{{ fmt(s.qolgan) }}</b> so'm</span>
              <span v-else class="ok">Reja bajarildi</span>
            </div>
          </template>
        </div>

        <div class="hs-grid hs-grid--kpi ak-grid" :class="{ xira: yuklanmoqda }">
          <KpiKarta nom="Bonus" :ikon="IKON.osish" :qiymat="s.bonus" birlik="so'm" ton="ok" :izoh="s.bonus_foiz ? `savdoning ${s.bonus_foiz}%` : 'bonus foizi belgilanmagan'"/>
          <KpiKarta nom="Cheklar soni" :ikon="IKON.chek" :qiymat="fmt(s.cheklar)" birlik="ta" izoh="yetkazilgan sotuvlar"/>
          <KpiKarta nom="Sotilgan dona" :ikon="IKON.savat" :qiymat="fmtMiqdor(s.dona)" izoh="barcha tovarlar jami"/>
          <KpiKarta nom="Mijozlar" :ikon="IKON.dokon" :qiymat="fmt(s.mijozlar)" birlik="ta" izoh="shu oyda xarid qilgan"/>
          <KpiKarta nom="O'rtacha chek" :ikon="IKON.pirog" :qiymat="s.ortacha_chek" birlik="so'm" izoh="savdo ÷ cheklar"/>
          <KpiKarta nom="Yangi mijozlar" :ikon="IKON.agent" :qiymat="fmt(d.yangi_mijozlar)" birlik="ta" izoh="shu oyda qo'shilgan"/>
          <KpiKarta nom="Yig'ilgan qarz" :ikon="IKON.osish" :qiymat="q.jami" birlik="so'm"
            :izoh="`naqd ${qisqa(q.naqd)} · plastik ${qisqa(q.plastik)} · ${q.tolovlar_soni || 0} ta to'lov`">
            <span v-if="q.plastik_kutilmoqda > 0" class="ak-kut">+ {{ qisqa(q.plastik_kutilmoqda) }} plastik tasdiq kutmoqda</span>
          </KpiKarta>
          <KpiKarta nom="Tashriflar" :ikon="IKON.agent" :qiymat="fmt(t.soni)" birlik="ta"
            :izoh="`savdo ${t.savdo || 0} · sotilmadi ${t.sotmaslik || 0} · ${t.mijozlar || 0} ta mijoz`"/>
          <KpiKarta nom="Marshrut bajarilishi" :ikon="IKON.pirog" :qiymat="m.foiz === null || m.foiz === undefined ? '—' : foizFmt(m.foiz)"
            :ton="m.foiz === null || m.foiz === undefined ? 'neytral' : m.foiz >= 80 ? 'ok' : m.foiz >= 50 ? 'warn' : 'err'"
            :izoh="m.reja ? `reja ${m.reja} · bajarildi ${m.bajarilgan}` : 'marshrut rejasi yo\'q'"/>
        </div>

        <div class="ak-gr">
          <h3>Kunlik savdo</h3>
          <UstunGrafik :data="kunlik" guruh="kun" :balandlik="200" :seriyalar="[{ k: 'summa', nom: 'Savdo', rang: RANG.brand }]"/>
        </div>
      </template>
    </div>
  </section>
</template>

<style scoped>
.ak-oy { margin-left:auto; display:inline-flex; align-items:center; gap:4px; }
.ak-oy input { height:34px; padding:0 8px; border:1px solid var(--line); border-radius:8px; background:var(--surface); color:var(--ink); font:inherit; font-size:13px; }
.ak-xato { margin:0; padding:10px 12px; border-radius:9px; background:color-mix(in srgb, #dc2626 8%, transparent); color:#b91c1c; font-size:13px; }
.xira { opacity:.55; transition:opacity .15s; }
.ak-reja { padding:14px 16px; border:1px solid var(--line); border-radius:12px; margin-bottom:14px; }
.ak-reja-t { display:flex; justify-content:space-between; gap:16px; }
.ak-reja-t small { display:block; font-size:12px; color:var(--mut); }
.ak-reja-t b { font-size:20px; font-weight:700; font-variant-numeric:tabular-nums; }
.ak-reja-t b i { font-style:normal; font-size:12.5px; font-weight:400; color:var(--mut); }
.ak-reja-t .r { text-align:right; }
.ak-reja-t b.yoq { font-size:14px; font-weight:500; color:var(--mut); }
.ak-bar { height:10px; border-radius:5px; background:var(--hov); overflow:hidden; margin:12px 0 8px; }
.ak-bar i { display:block; height:100%; border-radius:5px; background:#7c3aed; transition:width .3s; }
.ak-bar i.ok { background:#059669; }
.ak-reja-f { display:flex; justify-content:space-between; gap:12px; font-size:13px; color:var(--mut); }
.ak-reja-f b { color:var(--ink); }
.ak-reja-f .ok { color:#059669; font-weight:600; }
.ak-kut { display:block; margin-top:2px; color:#b45309; }
.ak-gr { margin-top:16px; }
.ak-gr h3 { margin:0 0 6px; font-size:13px; font-weight:600; color:var(--mut); }
</style>
