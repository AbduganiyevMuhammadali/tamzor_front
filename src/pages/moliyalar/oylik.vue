<script setup>
/* OYLIK (KPI) — Moliya → Oylik: agent va supervayzer (super agent) oyligi (backend utils/kpiOylik.utils.js, GET /oylik).
   Hamma summa backendda hisoblanadi — sahifa faqat ko'rsatadi (jami qatori ko'rinib turgan qatorlarning yig'indisi).
   Ruxsat: ko'rish — moliya:view; qo'shimcha summa, oyni yopish/ochish — moliya:approve; sozlama — faqat Admin.
   Oy tez almashtirilsa eski so'rov bekor qilinadi (signalBilan) — ekranda faqat oxirgi tanlangan oy qoladi. */
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { oylikApi, signalBilan, bekorXatomi } from '@/api/api'
import { authStore } from '@/stores/auth'
import { xabarBer } from '@/composables/useToast'
import { tasdiqla } from '@/composables/useTasdiq'
import { fmtMiqdor, OYLAR } from '@/pages/dashboard/format'
import OylikKarta from './OylikKarta.vue'
import OylikSozlama from './OylikSozlama.vue'
import { fmtSum, foiz1, sababMatn, qarzManba } from './oylikYordam'

const tasdiqlaydi = computed(() => authStore.hasPerm('moliya', 'approve'))
const adminmi = computed(() => authStore.user.value?.role === 'Admin')

/* ── Oy ── */
const pad = (n) => String(n).padStart(2, '0')
const joriyOy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }
const oy = ref(joriyOy())
const oyNomi = computed(() => { const [y, m] = oy.value.split('-').map(Number); const n = OYLAR[m - 1] || ''; return `${n.charAt(0).toUpperCase()}${n.slice(1)} ${y}` })
function oySur(q) {
  const [y, m] = oy.value.split('-').map(Number)
  const d = new Date(y, m - 1 + q, 1)
  const v = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
  if (v <= joriyOy()) oy.value = v
}
function oyKiritildi(e) { const v = e.target.value; oy.value = v && v <= joriyOy() ? v : joriyOy(); e.target.value = oy.value }

/* ── Yuklash (oxirgi so'rov g'olib) ── */
const d = ref(null), yuklanmoqda = ref(true), band = ref(false)
let ctrl = null
function xatoKorsat(e) {
  if (bekorXatomi(e) || e?.message === 'session_expired') return
  xabarBer(e?.message || 'Xatolik', 'xato')
}
async function yukla() {
  ctrl?.abort()
  const c = new AbortController(); ctrl = c
  yuklanmoqda.value = true
  try {
    const r = await signalBilan(c.signal, () => oylikApi.hisob(oy.value))
    if (ctrl !== c) return
    d.value = r
  } catch (e) {
    if (ctrl !== c) return
    d.value = null; xatoKorsat(e)
  } finally { if (ctrl === c) yuklanmoqda.value = false }
}
watch(oy, () => { tanlangan.value = null; yukla() })
onMounted(yukla)
onBeforeUnmount(() => ctrl?.abort())

const yopiq = computed(() => d.value?.holat === 'yopilgan')
const holatBelgi = computed(() => {
  if (!d.value) return null
  if (yopiq.value) {
    const v = d.value.yopilgan_vaqt ? new Date(d.value.yopilgan_vaqt).toLocaleDateString('ru-RU') : ''
    return { matn: `Yopilgan: ${d.value.yopgan_nomi || '—'}${v ? ', ' + v : ''}`, cls: 'pl-bg--ok' }
  }
  return d.value.joriy ? { matn: 'Ochiq — oy tugamagan', cls: 'pl-bg--kut', izoh: "Raqamlar oy davomida o'zgarib turadi" } : { matn: 'Ochiq', cls: 'pl-bg--pl' }
})

/* ── Tab, qidiruv, filtr (hammasi client tomonda) ── */
const tab = ref('agent')
const qidir = ref('')
const yashir = ref(true)          // jami 0 bo'lgan nofaol xodimlar yashiriladi
const norm = (s) => String(s || '').toLowerCase().replace(/[ʻʼ‘’`']/g, '').trim()
const mos = (x) => (!qidir.value.trim() || norm(x.fullname).includes(norm(qidir.value))) && (!yashir.value || x.faol || Number(x.jami) !== 0)
const agentlar = computed(() => (d.value?.agentlar || []).filter(mos))
const superlar = computed(() => (d.value?.superlar || []).filter(mos))
const yashirildi = computed(() => {
  if (!yashir.value || !d.value) return 0
  const l = tab.value === 'agent' ? d.value.agentlar : d.value.superlar
  return (l || []).filter(x => !x.faol && Number(x.jami) === 0).length
})
const yig = (l, f) => l.reduce((s, x) => s + (Number(f(x)) || 0), 0)
const agentJami = computed(() => {
  const l = agentlar.value
  return { xarajat: yig(l, x => x.xarajat.summa), kg: yig(l, x => x.savdo.kg), savdo: yig(l, x => x.savdo.summa), doimiy: yig(l, x => x.doimiy.summa),
    plan: yig(l, x => x.plan_bonus.summa), akb: yig(l, x => x.akb.summa), qarz: yig(l, x => x.qarz.summa), qosh: yig(l, x => x.qoshimcha.summa), jami: yig(l, x => x.jami) }
})
const superJami = computed(() => {
  const l = superlar.value
  return { agent: yig(l, x => x.jamoa.length), savdo: yig(l, x => x.savdo.summa), fiksa: yig(l, x => x.fiksa), yangi: yig(l, x => x.yangi_dokon.summa),
    sotuv: yig(l, x => x.sotuv_bonus.summa), qarz: yig(l, x => x.qarz.summa), qosh: yig(l, x => x.qoshimcha.summa), jami: yig(l, x => x.jami) }
})
/* Yuqori kartalar — butun oy bo'yicha (filtrsiz) */
const umumiy = computed(() => {
  const a = d.value?.agentlar || [], s = d.value?.superlar || []
  return { agent: yig(a, x => x.jami), aSoni: a.length, super: yig(s, x => x.jami), sSoni: s.length,
    qosh: yig(a, x => x.qoshimcha.summa) + yig(s, x => x.qoshimcha.summa), qSoni: [...a, ...s].reduce((n, x) => n + (x.qoshimcha.royxat?.length || 0), 0) }
})

/* Bonus kataklari: shart bajarilmagan — kulrang, sabab tooltipda */
const planIzoh = (x) => {
  if (!(x.savdo.plan > 0)) return 'Plan belgilanmagan — plan bonusi yo\'q'
  if (x.plan_bonus.summa > 0) return ''
  const pog = d.value?.sozlama?.agent?.plan_pogona || []
  const min = pog.length ? Math.min(...pog.map(p => Number(p.dan))) : null
  return `Plan ${foiz1(x.savdo.plan_foiz)} bajarilgan${min !== null ? ` — eng quyi pog'ona ${min}% ga yetmagan` : ''}`
}
const qarzIzoh = (q) => [q.sabab ? sababMatn(q.sabab) : '', qarzManba(q)].filter(Boolean).join(' · ')

/* ── Batafsil karta ── */
const tanlangan = ref(null)       // { rol, id }
const kartaNatija = computed(() => {
  const t = tanlangan.value; if (!t || !d.value) return null
  return (t.rol === 'super' ? d.value.superlar : d.value.agentlar).find(x => x.agent_id === t.id) || null
})
const och = (x) => { tanlangan.value = { rol: x.rol === 'super' ? 'super' : 'agent', id: x.agent_id } }

/* ── Amallar ── */
async function excel() {
  if (band.value) return
  band.value = true
  try { await oylikApi.excel(oy.value) } catch (e) { xatoKorsat(e) } finally { band.value = false }
}
async function oyniYop() {
  if (band.value || !d.value || d.value.joriy) return
  const ok = await tasdiqla({ sarlavha: `${oyNomi.value} oyini yopish`, ha: 'Oyni yopish', tur: 'ogoh',
    matn: "Natija qotadi: bundan keyingi vozvrat, sozlama yoki plan o'zgarishlari bu oyga ta'sir qilmaydi. Yopilgan oyga qo'shimcha summa qo'shib yoki o'chirib bo'lmaydi." })
  if (!ok) return
  band.value = true
  try {
    const r = await oylikApi.yop(oy.value)
    xabarBer(`${oyNomi.value} yopildi: ${r.soni} xodim, jami ${fmtSum(r.jami)} so'm`, 'ok')
    await yukla()
  } catch (e) { xatoKorsat(e) } finally { band.value = false }
}
async function oyniOch() {
  if (band.value) return
  const ok = await tasdiqla({ sarlavha: `${oyNomi.value} oyini qayta ochish`, ha: 'Oyni ochish', tur: 'xavf',
    matn: "Raqamlar hozirgi ma'lumot va sozlama bilan qayta hisoblanadi. Yopilgan paytdagi natija saqlanmaydi." })
  if (!ok) return
  band.value = true
  try {
    await oylikApi.och(oy.value)
    xabarBer(`${oyNomi.value} qayta ochildi`, 'ok')
    await yukla()
  } catch (e) { xatoKorsat(e) } finally { band.value = false }
}
const sozlamaOchiq = ref(false)
function sozlamaSaqlandi() { sozlamaOchiq.value = false; yukla() }
</script>

<template>
  <div class="pl oy">
    <!-- Sarlavha -->
    <div class="pl-hd">
      <div class="oy-hd-l">
        <span class="oy-hd-ic"><Ikon n="kassa" :o="20"/></span>
        <div>
          <h1>Oylik (KPI)</h1>
          <p>Agent va supervayzer oyligi: xarajat, savdo bonuslari, AKB, qarz bonusi va qo'shimcha summalar</p>
        </div>
      </div>
      <div class="pl-hd-r">
        <div class="oy-oy">
          <button class="pl-btn sm" title="Oldingi oy" @click="oySur(-1)">‹</button>
          <input :value="oy" type="month" :max="joriyOy()" aria-label="Oy" @change="oyKiritildi"/>
          <button class="pl-btn sm" title="Keyingi oy" :disabled="oy >= joriyOy()" @click="oySur(1)">›</button>
        </div>
        <span v-if="holatBelgi" class="pl-bg" :class="holatBelgi.cls" :title="holatBelgi.izoh || ''">{{ holatBelgi.matn }}</span>
        <button class="pl-btn" :disabled="band || !d" @click="excel" title="Agentlar va Supervayzerlar varaqlari bilan .xlsx">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Excel
        </button>
        <template v-if="tasdiqlaydi && d">
          <button v-if="yopiq" class="pl-btn" :disabled="band" @click="oyniOch">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/></svg>
            Oyni ochish
          </button>
          <span v-else :title="d.joriy ? 'Oy tugagach yopiladi' : ''">
            <button class="pl-btn pl-btn--p" :disabled="band || d.joriy" @click="oyniYop">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>
              Oyni yopish
            </button>
          </span>
        </template>
        <button class="pl-btn" @click="sozlamaOchiq = true" :title="adminmi ? 'Stavkalar, foizlar va pog\'onalar' : 'Faqat ko\'rish — o\'zgartirish Admin uchun'">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
          Sozlamalar
        </button>
      </div>
    </div>

    <Skelet v-if="yuklanmoqda && !d" tur="qator" :qator="8"/>
    <div v-else-if="!d" class="pl-card pl-bosh"><b>Ma'lumot yuklanmadi</b><button class="pl-link" @click="yukla">Qayta urinish</button></div>

    <template v-else>
      <div class="pl-kpi" :class="{ 'oy-xira': yuklanmoqda }">
        <div class="pl-k"><small>Agentlar oyligi</small><b>{{ fmtSum(umumiy.agent) }}</b><em>{{ umumiy.aSoni }} agent</em></div>
        <div class="pl-k"><small>Supervayzerlar oyligi</small><b>{{ fmtSum(umumiy.super) }}</b><em>{{ umumiy.sSoni }} supervayzer</em></div>
        <div class="pl-k"><small>Jami oylik fondi</small><b>{{ fmtSum(umumiy.agent + umumiy.super) }}</b><em>{{ oyNomi }}</em></div>
        <div class="pl-k"><small>Qo'shimcha summalar</small><b>{{ fmtSum(umumiy.qosh) }}</b><em>{{ umumiy.qSoni }} ta yozuv</em></div>
      </div>

      <div class="pl-tabs">
        <button class="pl-tab" :class="{ on: tab === 'agent' }" @click="tab = 'agent'">Agentlar <span class="oy-soni">{{ d.agentlar.length }}</span></button>
        <button class="pl-tab" :class="{ on: tab === 'super' }" @click="tab = 'super'">Supervayzerlar <span class="oy-soni">{{ d.superlar.length }}</span></button>
      </div>

      <div class="pl-fil">
        <label class="oy-qidir"><Ikon n="qidir" :o="15"/><input v-model="qidir" placeholder="Ism bo'yicha qidirish" aria-label="Qidirish"/></label>
        <label class="oy-chk"><input type="checkbox" v-model="yashir"/> Nofaol va oyligi 0 bo'lganlarni yashirish</label>
        <span v-if="yashirildi" class="pl-mut oy-kichik">{{ yashirildi }} ta yashirildi</span>
      </div>

      <!-- AGENTLAR -->
      <div v-if="tab === 'agent'" class="pl-card" :class="{ 'oy-xira': yuklanmoqda }">
        <table v-if="agentlar.length" class="pl-tbl oy-tbl">
          <thead>
            <tr>
              <th>Agent</th><th>Supervayzer</th><th class="r">Xarajat</th><th class="r">Sotuv kg</th><th class="r">Sotuv summasi</th><th class="r">Plan %</th>
              <th class="r">Doimiy</th><th class="r">Plan bonusi</th><th class="r">AKB</th><th class="r">Qarz bonusi</th><th class="r">Qo'shimcha</th><th class="r">Jami</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="x in agentlar" :key="x.agent_id" class="bos" @click="och(x)">
              <td class="oy-nom"><b>{{ x.fullname }}</b><span v-if="!x.faol" class="pl-bg oy-nofaol">nofaol</span></td>
              <td>{{ x.super_agent_nomi || '—' }}</td>
              <td class="r m">{{ fmtSum(x.xarajat.summa) }}<small>{{ x.xarajat.ish_kunlari }} + {{ x.xarajat.yakshanbalar }} yaksh. → {{ x.xarajat.hisoblangan_kunlar }} kun</small></td>
              <td class="r m">{{ fmtMiqdor(x.savdo.kg) }}</td>
              <td class="r m">{{ fmtSum(x.savdo.summa) }}<small>plan {{ x.savdo.plan > 0 ? fmtSum(x.savdo.plan) : '—' }}</small></td>
              <td class="r m">{{ x.savdo.plan_foiz === null ? '—' : foiz1(x.savdo.plan_foiz) }}</td>
              <td class="r m">{{ fmtSum(x.doimiy.summa) }}<small>{{ x.doimiy.foiz }}%</small></td>
              <td class="r m" :class="{ kul: !(x.plan_bonus.summa > 0) }" :title="planIzoh(x)">{{ fmtSum(x.plan_bonus.summa) }}<small>{{ x.plan_bonus.foiz }}%</small></td>
              <td class="r m" :class="{ kul: !!x.akb.sabab }" :title="x.akb.sabab ? sababMatn(x.akb.sabab, x.akb) : ''">
                {{ fmtSum(x.akb.summa) }}<small>{{ x.akb.soni }} do'kon · tashrif {{ x.akb.tashrif_foiz === null ? '—' : foiz1(x.akb.tashrif_foiz) }}</small>
              </td>
              <td class="r m" :class="{ kul: !!x.qarz.sabab }" :title="qarzIzoh(x.qarz)">
                <span v-if="x.qarz.manba === 'surat_oxirgi_emas'" class="oy-ogoh"><Ikon n="ogoh" :o="13"/></span>{{ fmtSum(x.qarz.summa) }}
                <small>{{ x.qarz.qarz === null ? "ma'lumot yo'q" : fmtSum(x.qarz.qarz) + ' / ' + (x.qarz.limit > 0 ? fmtSum(x.qarz.limit) : 'limitsiz') }}</small>
              </td>
              <td class="r m" :class="{ kul: !(x.qoshimcha.summa > 0) }">{{ x.qoshimcha.summa ? fmtSum(x.qoshimcha.summa) : '—' }}<small v-if="x.qoshimcha.royxat?.length">{{ x.qoshimcha.royxat.length }} ta</small></td>
              <td class="r m oy-jami">{{ fmtSum(x.jami) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>Jami <small>{{ agentlar.length }} agent</small></td><td></td>
              <td class="r m">{{ fmtSum(agentJami.xarajat) }}</td>
              <td class="r m">{{ fmtMiqdor(agentJami.kg) }}</td>
              <td class="r m">{{ fmtSum(agentJami.savdo) }}</td>
              <td></td>
              <td class="r m">{{ fmtSum(agentJami.doimiy) }}</td>
              <td class="r m">{{ fmtSum(agentJami.plan) }}</td>
              <td class="r m">{{ fmtSum(agentJami.akb) }}</td>
              <td class="r m">{{ fmtSum(agentJami.qarz) }}</td>
              <td class="r m">{{ fmtSum(agentJami.qosh) }}</td>
              <td class="r m oy-jami">{{ fmtSum(agentJami.jami) }}</td>
            </tr>
          </tfoot>
        </table>
        <div v-else class="pl-bosh"><b>{{ d.agentlar.length ? 'Qidiruvga mos agent yo\'q' : 'Bu oyda agentlar yo\'q' }}</b></div>
      </div>

      <!-- SUPERVAYZERLAR -->
      <div v-else class="pl-card" :class="{ 'oy-xira': yuklanmoqda }">
        <table v-if="superlar.length" class="pl-tbl oy-tbl">
          <thead>
            <tr>
              <th>Supervayzer</th><th class="r">Agent soni</th><th class="r">Oylik savdo</th><th class="r">Plan %</th><th class="r">Fiksa</th>
              <th class="r">Yangi do'kon</th><th class="r">Sotuv bonusi</th><th class="r">Qarz bonusi</th><th class="r">Qo'shimcha</th><th class="r">Jami oylik</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="x in superlar" :key="x.agent_id" class="bos" @click="och(x)">
              <td class="oy-nom"><b>{{ x.fullname }}</b><span v-if="!x.faol" class="pl-bg oy-nofaol">nofaol</span></td>
              <td class="r m">{{ x.jamoa.length }}</td>
              <td class="r m">{{ fmtSum(x.savdo.summa) }}<small>o'zi {{ fmtSum(x.savdo.ozi) }} + jamoa {{ fmtSum(x.savdo.jamoa) }}</small></td>
              <td class="r m">{{ x.savdo.plan_foiz === null ? '—' : foiz1(x.savdo.plan_foiz) }}<small>plan {{ x.savdo.plan > 0 ? fmtSum(x.savdo.plan) : '—' }}</small></td>
              <td class="r m">{{ fmtSum(x.fiksa) }}</td>
              <td class="r m" :class="{ kul: !(x.yangi_dokon.summa > 0) }">{{ fmtSum(x.yangi_dokon.summa) }}<small>{{ x.yangi_dokon.soni }} do'kon</small></td>
              <td class="r m" :class="{ kul: !(x.sotuv_bonus.summa > 0) }" :title="x.sotuv_bonus.summa > 0 ? '' : (x.savdo.plan > 0 ? `Plan ${foiz1(x.savdo.plan_foiz)} — pog'onaga yetmagan` : 'Jamoa plani belgilanmagan')">
                {{ fmtSum(x.sotuv_bonus.summa) }}<small>{{ x.sotuv_bonus.foiz }}%</small>
              </td>
              <td class="r m" :class="{ kul: !(x.qarz.summa > 0) }">{{ fmtSum(x.qarz.summa) }}<small>{{ x.qarz.limitdan_oshmagan }} / {{ x.qarz.agentlar_soni }} agent</small></td>
              <td class="r m" :class="{ kul: !(x.qoshimcha.summa > 0) }">{{ x.qoshimcha.summa ? fmtSum(x.qoshimcha.summa) : '—' }}<small v-if="x.qoshimcha.royxat?.length">{{ x.qoshimcha.royxat.length }} ta</small></td>
              <td class="r m oy-jami">{{ fmtSum(x.jami) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>Jami <small>{{ superlar.length }} supervayzer</small></td>
              <td class="r m">{{ superJami.agent }}</td>
              <td class="r m">{{ fmtSum(superJami.savdo) }}</td>
              <td></td>
              <td class="r m">{{ fmtSum(superJami.fiksa) }}</td>
              <td class="r m">{{ fmtSum(superJami.yangi) }}</td>
              <td class="r m">{{ fmtSum(superJami.sotuv) }}</td>
              <td class="r m">{{ fmtSum(superJami.qarz) }}</td>
              <td class="r m">{{ fmtSum(superJami.qosh) }}</td>
              <td class="r m oy-jami">{{ fmtSum(superJami.jami) }}</td>
            </tr>
          </tfoot>
        </table>
        <div v-else class="pl-bosh">
          <b>{{ d.superlar.length ? 'Qidiruvga mos supervayzer yo\'q' : 'Bu oyda supervayzer yo\'q' }}</b>
          <template v-if="!d.superlar.length">Agentlar bo'limida agentga «Super agent» belgisini qo'ying va jamoasini biriktiring.</template>
        </div>
      </div>
    </template>

    <OylikKarta v-if="kartaNatija" :natija="kartaNatija" :oy="oy" :oy-nomi="oyNomi" :yopiq="yopiq" :joriy="!!d?.joriy" :sozlama="d?.sozlama"
                :tasdiqlaydi="tasdiqlaydi" @yop="tanlangan = null" @yangilandi="yukla"/>
    <OylikSozlama v-if="sozlamaOchiq" :adminmi="adminmi" :yopiq="yopiq" :oy-nomi="oyNomi" @yop="sozlamaOchiq = false" @saqlandi="sozlamaSaqlandi"/>
  </div>
</template>

<style scoped>
.oy-hd-l { display:flex; align-items:center; gap:12px; }
.oy-hd-l h1 { margin:0; font-size:21px; font-weight:800; letter-spacing:-.3px; }
.oy-hd-l p { margin:2px 0 0; font-size:12.5px; color:var(--mut); }
.oy-hd-ic { width:42px; height:42px; border-radius:12px; background:var(--acc-soft); color:var(--acc); display:flex; align-items:center; justify-content:center; flex-shrink:0; }
.oy-oy { display:flex; align-items:center; gap:4px; }
.oy-oy input { height:30px; padding:0 8px; border:1.5px solid var(--line); border-radius:8px; background:var(--surface); color:var(--ink); font-size:13px; font-family:inherit; outline:none; }
.oy-oy input:focus { border-color:var(--acc); }
.oy-soni { font-size:11px; font-weight:800; color:var(--sub); margin-left:4px; }
.oy-qidir { display:flex; align-items:center; gap:7px; height:36px; padding:0 10px; border:1.5px solid var(--line); border-radius:9px; background:var(--surface); color:var(--mut); min-width:240px; }
.oy-qidir:focus-within { border-color:var(--acc); }
.oy-qidir input { border:0 !important; height:auto !important; padding:0 !important; outline:none; background:none; flex:1; color:var(--ink); }
.oy-chk { display:inline-flex; align-items:center; gap:7px; font-size:12.5px; color:var(--ink2); cursor:pointer; }
.oy-chk input { accent-color:var(--acc); height:auto !important; }
.oy-kichik { font-size:12px; }
.oy-xira { opacity:.55; transition:opacity .15s; pointer-events:none; }
.oy-tbl td { white-space:nowrap; }
.oy-tbl .oy-nom { position:sticky; left:0; background:var(--surface); z-index:1; }
.oy-tbl thead th:first-child { position:sticky; left:0; background:var(--surface); z-index:2; }
.oy-tbl tbody tr.bos:hover .oy-nom { background:var(--hov); }
.oy-tbl tfoot td:first-child { position:sticky; left:0; z-index:1; }
.oy-nom b { font-weight:700; }
.oy-nofaol { margin-left:7px; font-size:10.5px; padding:1px 7px; }
.oy-jami { color:var(--acc-ink); font-weight:800 !important; }
.kul, .kul small { color:var(--sub) !important; }
.kul { cursor:help; }
.oy-ogoh { color:#d97706; margin-right:4px; }
</style>
