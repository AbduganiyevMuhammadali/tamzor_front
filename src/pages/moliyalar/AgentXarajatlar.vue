<script setup>
/* AGENT XARAJATLARI (backend §43): agent mobil ilovada o'z qo'lidagi naqddan qilgan xarajatini kiritadi
   (toifa, summa, izoh, chek — ixtiyoriy). moliya:approve ruxsati bor xodim tasdiqlaydi — summa agent
   majburiyatidan (topshiradigan pulidan) ayiriladi va Xarajatlar ro'yxatiga tushadi — yoki sabab bilan rad etadi
   (agent ilovada sababni ko'radi). Agent kutilayotgan xarajatini bekor qila olmaydi.
   2026-12-28: TASDIQLANGAN xarajatni sabab bilan tahrirlash (PATCH) va bekor qilish (DELETE) — kassa chiqimi
   o'chadi, summa agent qo'lidagi naqdga qaytadi, xarajat "bekor_qilindi" holatida qoladi. Tugmalar faqat server
   `amallar.tahrir / amallar.bekor` bersa va moliya:approve ruxsati bo'lsa chiqadi (eski backendda ko'rinmaydi).
   Hamma summa — serverniki: agent qo'lidagi naqd amaldan keyin ro'yxat bilan qayta o'qiladi. */
import { ref, reactive, computed, onMounted } from 'vue'
import { xarajatApi, kassalarApi, faylniOch } from '@/api/api'
import { authStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'
import NumberInput from '@/components/NumberInput.vue'

const emit = defineEmits(['ozgardi'])
const toast = useToast()

const tasdiqlaydi = computed(() => authStore.hasPerm('moliya', 'approve'))
const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')
const vaqt = (s) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? String(s) : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const xatoMatn = (e) => (e?.message === 'session_expired' ? '' : e?.status === 403 && !e?.message ? "Ruxsat yo'q" : e?.status === 404 && !e?.message ? "Serverda hali yo'q — backend yangilanishi kerak" : e?.message || 'Xatolik')
const HOLAT = { kutilmoqda: ['Kutilmoqda', 'pl-bg--kut'], tasdiqlangan: ['Tasdiqlangan', 'pl-bg--ok'], rad_etildi: ['Rad etildi', 'pl-bg--rad'], bekor_qilindi: ['Bekor qilingan', 'ax-bg--bek'] }
const AMAL = { yaratildi: 'Kiritildi', tasdiqlandi: 'Tasdiqlandi', rad_etildi: 'Rad etildi', tahrirlandi: 'Tahrirlandi', bekor_qilindi: 'Bekor qilindi' }

const f = reactive({ holat: 'kutilmoqda', agent_id: '', kategoriya: '', dan: '', gacha: '', page: 1 })
const rows = ref([]), jami = ref({ soni: 0, summa: 0 }), holatlar = ref({}), turlar = ref([]), pages = ref(1)
const agentlar = ref([]), yuklanmoqda = ref(false), xato = ref(''), band = ref(false)

// "Bekor qilingan" segmenti — server holatlar.bekor_qilindi ni bergandagina (yangi backend)
const seglar = computed(() => [
  ['kutilmoqda', 'Kutilmoqda'], ['tasdiqlangan', 'Tasdiqlangan'], ['rad_etildi', 'Rad etilgan'],
  ...('bekor_qilindi' in holatlar.value || f.holat === 'bekor_qilindi' ? [['bekor_qilindi', 'Bekor qilingan']] : []),
  ['', 'Hammasi'],
])
const tahrirMumkin = (r) => !!r && tasdiqlaydi.value && r.holat === 'tasdiqlangan' && !!r.amallar?.tahrir
const bekorMumkin = (r) => !!r && tasdiqlaydi.value && r.holat === 'tasdiqlangan' && !!r.amallar?.bekor

async function yukla() {
  if (f.dan && f.gacha && f.dan > f.gacha) { xato.value = "Boshlanish sanasi tugash sanasidan keyin bo'lmasin"; return }
  yuklanmoqda.value = true; xato.value = ''
  try {
    const p = Object.fromEntries(Object.entries(f).filter(([, v]) => v !== '' && v != null))
    const d = await xarajatApi.agentlar(p)
    rows.value = d?.rows || []; jami.value = d?.jami || { soni: 0, summa: 0 }; holatlar.value = d?.holatlar || {}
    turlar.value = d?.turlar || []; pages.value = d?.pages || 1
  } catch (e) { xato.value = xatoMatn(e); rows.value = [] } finally { yuklanmoqda.value = false }
}
async function agentlarYukla() {
  try { agentlar.value = (await kassalarApi.agentlar()) || [] } catch { agentlar.value = [] }
}
const filtr = () => { f.page = 1; yukla() }
async function chekOch(y) { try { await faylniOch(y, 'chek') } catch (e) { const x = xatoMatn(e); if (x) toast.error('Chek ochilmadi', x) } }

/* ── Tafsilot: GET /xarajatlar/agent/:id — xarajat + audit (kim, qachon, nima o'zgardi) ── */
const tf = reactive({ ochiq: false, yuk: false, r: null, audit: [], xato: '' })
function tafsilotOch(r) { Object.assign(tf, { ochiq: true, r: { ...r }, audit: [], xato: '' }); tafsilotYukla(r.id) }
async function tafsilotYukla(id) {
  tf.yuk = true; tf.xato = ''
  try {
    const d = await xarajatApi.agentBitta(id)
    if (!tf.ochiq || tf.r?.id !== id) return
    const { audit, ...x } = d || {}
    tf.r = { ...tf.r, ...x }; tf.audit = Array.isArray(audit) ? audit : []
  } catch (e) { if (tf.r?.id === id) tf.xato = xatoMatn(e) } finally { tf.yuk = false }
}
const turNomi = (kod) => turlar.value.find(t => t.kod === kod)?.nomi || kod || '—'
const MAYDON = [
  ['summa', 'Summa', (v) => `${fmt(v)} so'm`, (a, b) => Number(a) === Number(b)],
  ['kategoriya', 'Toifa', (v, o) => (o?.kategoriya === v && o?.kategoriya_nomi) || turNomi(v)],
  ['izoh', 'Izoh', (v) => v || '—'],
]
/* eski/yangi — xarajat shakli; faqat ikkalasida bor maydonlar solishtiriladi */
function farqlar(a) {
  const e = a?.eski, y = a?.yangi
  if (!e || !y || typeof e !== 'object' || typeof y !== 'object') return []
  return MAYDON.filter(([k]) => k in e && k in y)
    .filter(([k, , , teng]) => !(teng ? teng(e[k], y[k]) : String(e[k] ?? '') === String(y[k] ?? '')))
    .map(([k, nom, ko]) => ({ nom, eski: ko(e[k], e), yangi: ko(y[k], y) }))
}

/* ── Amallar: tasdiqla / rad (kutilmoqda), tahrir / bekor (tasdiqlangan) ── */
const am = reactive({ ochiq: false, amal: '', r: null, sabab: '', izoh: '', xato: '', summa: null, kategoriya: '', izohT: '' })
function amalOch(amal, r) {
  Object.assign(am, { ochiq: true, amal, r, sabab: '', izoh: '', xato: '', summa: Number(r.summa) || null, kategoriya: r.kategoriya || '', izohT: r.izoh || '' })
}
const SARLAVHA = { tasdiqla: 'Tasdiqlash', rad: 'Rad etish', tahrir: 'Tahrirlash', bekor: 'Bekor qilish' }
const TUGMA = { tasdiqla: ['Tasdiqlash', 'pl-btn--ok'], rad: ['Rad etish', 'pl-btn--x'], tahrir: ['Saqlash', 'pl-btn--p'], bekor: ['Bekor qilish', 'pl-btn--x'] }
// Tahrirda toifa ro'yxati: faol turlar + joriy toifa (yashirilgan bo'lsa ham tanlovda tursin)
const turlarTanlov = computed(() => {
  const r = am.r
  if (!r || !r.kategoriya || turlar.value.some(t => t.kod === r.kategoriya)) return turlar.value
  return [{ kod: r.kategoriya, nomi: r.kategoriya_nomi || r.kategoriya }, ...turlar.value]
})
const farq = computed(() => (am.amal === 'tahrir' && am.r && Number(am.summa) > 0 ? Number(am.summa) - Number(am.r.summa) : 0))

function tahrirTana() {
  const r = am.r, b = {}
  const s = Number(am.summa)
  if (!(s > 0)) return "Summa 0 dan katta bo'lishi kerak"
  if (s !== Number(r.summa)) b.summa = s
  if (!am.kategoriya) return 'Xarajat turini tanlang'
  if (am.kategoriya !== r.kategoriya) b.kategoriya = am.kategoriya
  const iz = am.izohT.trim()
  if (iz !== (r.izoh || '').trim()) { if (iz.length < 3) return 'Izoh kamida 3 ta belgi'; b.izoh = iz.slice(0, 500) }
  return Object.keys(b).length ? b : "O'zgarish yo'q"
}

async function bajar() {
  if (band.value) return
  const r = am.r, amal = am.amal, sabab = am.sabab.trim()
  am.xato = ''
  if (amal !== 'tasdiqla' && (sabab.length < 3 || sabab.length > 500)) { am.xato = sabab.length < 3 ? 'Sababni yozing (kamida 3 ta belgi)' : 'Sabab 500 belgidan oshmasin'; return }
  let tana = null
  if (amal === 'tahrir') { const b = tahrirTana(); if (typeof b === 'string') { am.xato = b; return } tana = { ...b, sabab } }
  band.value = true
  try {
    let javob
    if (amal === 'tasdiqla') javob = await xarajatApi.agentTasdiqla(r.id, am.izoh.trim() ? { izoh: am.izoh.trim().slice(0, 500) } : {})
    else if (amal === 'rad') javob = await xarajatApi.agentRad(r.id, { sabab })
    else if (amal === 'tahrir') javob = await xarajatApi.agentTahrir(r.id, tana)
    else javob = await xarajatApi.agentBekor(r.id, sabab)
    // Javobdagi xarajat bilan qator darhol yangilanadi; keyin ro'yxat (sonlar, agent qo'lidagi naqd) serverdan qayta
    if (javob && javob.id === r.id) {
      const { audit, ...x } = javob
      const i = rows.value.findIndex(q => q.id === r.id)
      if (i >= 0) rows.value[i] = { ...rows.value[i], ...x }
      if (tf.ochiq && tf.r?.id === r.id) { tf.r = { ...tf.r, ...x }; if (Array.isArray(audit)) tf.audit = audit }
    }
    am.ochiq = false
    const qator = `${r.agent_nomi} · ${javob?.kategoriya_nomi || r.kategoriya_nomi} · ${fmt(javob?.summa ?? r.summa)} so'm`
    if (amal === 'tasdiqla') toast.success('Agent xarajati tasdiqlandi', qator)
    else if (amal === 'rad') toast.success('Rad etildi', qator)
    else if (amal === 'tahrir') toast.success('Xarajat tahrirlandi', qator)
    else toast.success('Xarajat bekor qilindi', `${fmt(r.summa)} so'm ${r.agent_nomi || 'agent'} qo'lidagi naqdga qaytdi`)
    await yukla(); emit('ozgardi')
    if (tf.ochiq && tf.r?.id === r.id) {
      const yangi = rows.value.find(q => q.id === r.id)
      if (yangi) tf.r = { ...tf.r, ...yangi }
      tafsilotYukla(r.id)
    }
  } catch (e) {
    am.xato = xatoMatn(e)
    if (e?.status === 400) { yukla(); emit('ozgardi') }   // boshqa oynada hal qilingan yoki agent qo'lidagi naqd o'zgargan
  } finally { band.value = false }
}

onMounted(() => { yukla(); agentlarYukla() })
defineExpose({ yukla })
</script>

<template>
  <div class="pl">
    <div class="pl-fil">
      <div class="pl-seg">
        <button v-for="h in seglar" :key="h[0]" :class="{ on: f.holat === h[0] }" @click="f.holat = h[0]; filtr()">{{ h[1] }}<template v-if="h[0] && holatlar[h[0]]?.soni"> · {{ holatlar[h[0]].soni }}</template></button>
      </div>
      <Tanlov ikon="agent" v-model="f.agent_id" @change="filtr"><option value="">Barcha agentlar</option><option v-for="a in agentlar" :key="a.id" :value="a.id">{{ a.fullname }}</option></Tanlov>
      <Tanlov ikon="turkum" v-model="f.kategoriya" @change="filtr"><option value="">Barcha toifalar</option><option v-for="t in turlar" :key="t.kod" :value="t.kod">{{ t.nomi }}</option></Tanlov>
      <input v-model="f.dan" type="date" :max="f.gacha || undefined" @change="filtr"/><span class="pl-mut">—</span><input v-model="f.gacha" type="date" :min="f.dan || undefined" @change="filtr"/>
    </div>
    <p v-if="xato" class="pl-err">{{ xato }}</p>
    <div class="pl-card">
      <table class="pl-tbl">
        <thead><tr><th>Sana</th><th>Agent</th><th>Toifa</th><th class="r">Summa</th><th>Izoh</th><th>Chek</th><th>Holat</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="ax-tr" :class="{ 'ax-tr--bek': r.holat === 'bekor_qilindi' }" title="Batafsil — bosing" @click="tafsilotOch(r)">
            <td>{{ vaqt(r.sana) }}</td>
            <td>{{ r.agent_nomi || '—' }}<small v-if="r.territoriya">{{ r.territoriya }}</small><small :class="{ 'pl-neg': r.holat === 'kutilmoqda' && r.agent_qolda < r.summa }">qo'lida {{ fmt(r.agent_qolda) }}</small></td>
            <td>{{ r.kategoriya_nomi }}</td>
            <td class="r m"><span :class="{ 'ax-chiz': r.holat === 'bekor_qilindi' }">{{ fmt(r.summa) }}</span></td>
            <td style="max-width:240px">{{ r.izoh || '—' }}</td>
            <td><button v-if="r.chek_rasm" class="pl-link" @click.stop="chekOch(r.chek_rasm)">Chek</button><span v-else class="pl-mut">—</span></td>
            <td>
              <span class="pl-bg" :class="HOLAT[r.holat]?.[1]">{{ HOLAT[r.holat]?.[0] || r.holat }}</span>
              <small v-if="r.tahrir_soni > 0" class="ax-tahr">tahrirlangan ({{ r.tahrir_soni }})</small>
              <template v-if="r.holat === 'bekor_qilindi'">
                <small v-if="r.bekor_qilgan_nomi || r.bekor_vaqt">{{ r.bekor_qilgan_nomi || '—' }} · {{ vaqt(r.bekor_vaqt) }}</small>
                <small v-if="r.bekor_sababi" class="pl-mut">{{ r.bekor_sababi }}</small>
              </template>
              <template v-else>
                <small v-if="r.tasdiqlagan_nomi">{{ r.tasdiqlagan_nomi }} · {{ vaqt(r.tasdiq_vaqt) }}</small>
                <small v-if="r.tasdiq_izoh">{{ r.tasdiq_izoh }}</small>
                <small v-if="r.rad_sababi" class="pl-neg">{{ r.rad_sababi }}</small>
              </template>
            </td>
            <td @click.stop>
              <div v-if="r.holat === 'kutilmoqda' && tasdiqlaydi" class="pl-amal">
                <button class="pl-btn sm pl-btn--ok" @click="amalOch('tasdiqla', r)">Tasdiqlash</button>
                <button class="pl-btn sm pl-btn--x" @click="amalOch('rad', r)">Rad etish</button>
              </div>
              <div v-else-if="tahrirMumkin(r) || bekorMumkin(r)" class="pl-amal">
                <button v-if="tahrirMumkin(r)" class="pl-btn sm" @click="amalOch('tahrir', r)">Tahrirlash</button>
                <button v-if="bekorMumkin(r)" class="pl-btn sm pl-btn--x" @click="amalOch('bekor', r)">Bekor qilish</button>
              </div>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="rows.length"><tr><td colspan="3">Jami: {{ jami.soni }} ta</td><td class="r m">{{ fmt(jami.summa) }}</td><td colspan="4"></td></tr></tfoot>
      </table>
      <div v-if="!rows.length && !yuklanmoqda && !xato" class="pl-bosh"><b>{{ f.holat === 'kutilmoqda' ? "Tasdiq kutayotgan agent xarajati yo'q" : f.holat === 'bekor_qilindi' ? "Bekor qilingan agent xarajati yo'q" : "Bu filtr bo'yicha xarajat yo'q" }}</b>Agent mobil ilovada o'z naqdidan xarajat kiritganda shu yerda chiqadi.</div>
      <Skelet v-if="yuklanmoqda && !rows.length"/>
    </div>
    <div v-if="pages > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="f.page <= 1" @click="f.page--; yukla()">‹ Oldingi</button><span>{{ f.page }} / {{ pages }}</span><button class="pl-btn sm" :disabled="f.page >= pages" @click="f.page++; yukla()">Keyingi ›</button>
    </div>

    <!-- Tafsilot: ma'lumot, bekor qilingan bo'lsa kim/qachon/sabab, audit tarixi -->
    <div v-if="tf.ochiq" class="pl-ov" @mousedown.self="tf.ochiq = false">
      <div class="pl-m">
        <div class="pl-m-hd"><div><h3>Agent xarajati #{{ tf.r.id }}</h3><p>{{ tf.r.agent_nomi }} · {{ vaqt(tf.r.sana) }}</p></div><button class="pl-m-x" @click="tf.ochiq = false">×</button></div>
        <div class="pl-m-bd">
          <dl class="pl-kv">
            <dt>Holat</dt><dd><span class="pl-bg" :class="HOLAT[tf.r.holat]?.[1]">{{ HOLAT[tf.r.holat]?.[0] || tf.r.holat }}</span><small v-if="tf.r.tahrir_soni > 0" class="ax-tahr ax-tahr--q">tahrirlangan ({{ tf.r.tahrir_soni }})</small></dd>
            <dt>Toifa</dt><dd>{{ tf.r.kategoriya_nomi || '—' }}</dd>
            <dt>Summa</dt><dd><span :class="{ 'ax-chiz': tf.r.holat === 'bekor_qilindi' }">{{ fmt(tf.r.summa) }} so'm</span></dd>
            <template v-if="tf.r.agent_qolda != null"><dt>Agent qo'lida</dt><dd>{{ fmt(tf.r.agent_qolda) }} so'm</dd></template>
            <dt>Izoh</dt><dd>{{ tf.r.izoh || '—' }}</dd>
            <dt>Chek</dt><dd><button v-if="tf.r.chek_rasm" class="pl-link" @click="chekOch(tf.r.chek_rasm)">Chekni ochish</button><span v-else class="pl-mut">yo'q</span></dd>
            <template v-if="tf.r.tasdiqlagan_nomi"><dt>{{ tf.r.holat === 'rad_etildi' ? 'Rad etdi' : 'Tasdiqladi' }}</dt><dd>{{ tf.r.tasdiqlagan_nomi }} · {{ vaqt(tf.r.tasdiq_vaqt) }}</dd></template>
            <template v-if="tf.r.tasdiq_izoh"><dt>Tasdiq izohi</dt><dd>{{ tf.r.tasdiq_izoh }}</dd></template>
            <template v-if="tf.r.rad_sababi"><dt>Rad sababi</dt><dd class="pl-neg">{{ tf.r.rad_sababi }}</dd></template>
            <template v-if="tf.r.kassa_yozuv_id"><dt>Kassa yozuvi</dt><dd>#{{ tf.r.kassa_yozuv_id }}</dd></template>
          </dl>
          <div v-if="tf.r.holat === 'bekor_qilindi'" class="ax-bekor">
            <b>Bekor qilingan</b>
            <span>{{ tf.r.bekor_qilgan_nomi || '—' }} · {{ vaqt(tf.r.bekor_vaqt) }}</span>
            <span>Sabab: {{ tf.r.bekor_sababi || '—' }}</span>
            <small>Summa agent qo'lidagi naqdga qaytarilgan, kassa jurnalidagi chiqim o'chirilgan.</small>
          </div>
          <div>
            <div class="ax-h">Tarix</div>
            <Skelet v-if="tf.yuk && !tf.audit.length" tur="qator" :qator="3"/>
            <div v-else-if="tf.audit.length" class="pl-audit">
              <div v-for="a in tf.audit" :key="a.id" :class="'ax-a ax-a--' + a.amal">
                <b>{{ AMAL[a.amal] || a.amal }}</b> <small>· {{ a.user_nomi || '—' }} · {{ vaqt(a.vaqt) }}</small>
                <ul v-if="farqlar(a).length" class="ax-farq"><li v-for="d in farqlar(a)" :key="d.nom">{{ d.nom }}: <s>{{ d.eski }}</s> → <b>{{ d.yangi }}</b></li></ul>
                <small v-if="a.sabab" class="ax-sabab">{{ a.amal === 'yaratildi' ? 'Izoh' : 'Sabab' }}: {{ a.sabab }}</small>
              </div>
            </div>
            <p v-else-if="!tf.xato" class="pl-mut" style="margin:0;font-size:12.5px">Tarix yozuvi yo'q</p>
          </div>
          <p v-if="tf.xato" class="pl-err">{{ tf.xato }}</p>
        </div>
        <div class="pl-m-ft">
          <button class="pl-btn" @click="tf.ochiq = false">Yopish</button>
          <template v-if="tf.r.holat === 'kutilmoqda' && tasdiqlaydi">
            <button class="pl-btn pl-btn--x" @click="amalOch('rad', tf.r)">Rad etish</button>
            <button class="pl-btn pl-btn--ok" @click="amalOch('tasdiqla', tf.r)">Tasdiqlash</button>
          </template>
          <button v-if="bekorMumkin(tf.r)" class="pl-btn pl-btn--x" @click="amalOch('bekor', tf.r)">Bekor qilish</button>
          <button v-if="tahrirMumkin(tf.r)" class="pl-btn pl-btn--p" @click="amalOch('tahrir', tf.r)">Tahrirlash</button>
        </div>
      </div>
    </div>

    <div v-if="am.ochiq" class="pl-ov" @mousedown.self="am.ochiq = false">
      <div class="pl-m">
        <div class="pl-m-hd"><div><h3>Agent xarajati — {{ SARLAVHA[am.amal] }}</h3><p>{{ am.r.agent_nomi }} · {{ vaqt(am.r.sana) }}</p></div><button class="pl-m-x" @click="am.ochiq = false">×</button></div>
        <div class="pl-m-bd">
          <dl class="pl-kv">
            <dt>Toifa</dt><dd>{{ am.r.kategoriya_nomi }}</dd>
            <dt>Summa</dt><dd>{{ fmt(am.r.summa) }} so'm</dd>
            <template v-if="am.r.agent_qolda != null"><dt>Agent qo'lida</dt><dd :class="{ 'pl-neg': am.amal === 'tasdiqla' && am.r.agent_qolda < am.r.summa }">{{ fmt(am.r.agent_qolda) }} so'm</dd></template>
            <template v-if="am.amal !== 'tahrir'"><dt>Izoh</dt><dd>{{ am.r.izoh || '—' }}</dd></template>
            <dt>Chek</dt><dd><button v-if="am.r.chek_rasm" class="pl-link" @click="chekOch(am.r.chek_rasm)">Chekni ochish</button><span v-else class="pl-mut">yo'q</span></dd>
          </dl>

          <template v-if="am.amal === 'tasdiqla'">
            <p class="pl-mut" style="margin:0;font-size:12.5px">Tasdiqlansa, {{ fmt(am.r.summa) }} so'm agentning topshiradigan pulidan ayiriladi va Xarajatlar ro'yxatiga tushadi.<b v-if="am.r.agent_qolda < am.r.summa" class="pl-neg"> Agent qo'lidagi naqd yetmaydi — rad eting.</b></p>
            <label class="pl-f"><span>Izoh</span><input v-model="am.izoh" maxlength="500" placeholder="Ixtiyoriy"/></label>
          </template>

          <template v-else-if="am.amal === 'rad'">
            <p class="pl-mut" style="margin:0;font-size:12.5px">Rad etilsa, summa agent qo'lidagi naqdda qoladi (topshirishi kerak). Sababni agent ilovada ko'radi.</p>
            <label class="pl-f"><span>Sabab <i>*</i></span><textarea v-model="am.sabab" rows="2" maxlength="500" placeholder="Nima uchun rad etilyapti — agent ko'radi"/></label>
          </template>

          <template v-else-if="am.amal === 'tahrir'">
            <div class="ax-2">
              <label class="pl-f"><span>Summa (so'm) <i>*</i></span><NumberInput v-model="am.summa" :bosh="null" placeholder="0"/></label>
              <label class="pl-f"><span>Toifa <i>*</i></span><Tanlov v-model="am.kategoriya" ikon="turkum"><option value="" disabled>Toifani tanlang</option><option v-for="t in turlarTanlov" :key="t.kod" :value="t.kod">{{ t.nomi }}</option></Tanlov></label>
            </div>
            <label class="pl-f"><span>Izoh</span><input v-model="am.izohT" maxlength="500" placeholder="Kamida 3 ta belgi"/></label>
            <p class="ax-ogoh">Summa kamaysa farq agent qo'lidagi naqdga qaytadi; oshsa — agent qo'lidan ayiriladi.</p>
            <p v-if="farq < 0" class="ax-farq-m ax-farq-m--ok">{{ fmt(-farq) }} so'm agent qo'lidagi naqdga qaytadi.</p>
            <p v-else-if="farq > 0" class="ax-farq-m" :class="{ 'ax-farq-m--x': am.r.agent_qolda != null && am.r.agent_qolda < farq }">
              Agent qo'lidan yana {{ fmt(farq) }} so'm ayiriladi.<template v-if="am.r.agent_qolda != null && am.r.agent_qolda < farq"> Agent qo'lida {{ fmt(am.r.agent_qolda) }} so'm — yetmaydi.</template>
            </p>
            <label class="pl-f"><span>Sabab <i>*</i></span><textarea v-model="am.sabab" rows="2" maxlength="500" placeholder="Nima uchun o'zgartirilyapti"/></label>
          </template>

          <template v-else>
            <p class="ax-ogoh"><b>{{ fmt(am.r.summa) }} so'm</b> agent qo'lidagi naqdga qaytadi. Davom etasizmi?</p>
            <p class="pl-mut" style="margin:0;font-size:12.5px">Kassa jurnalidagi chiqim yozuvi o'chadi, xarajat Xarajatlar ro'yxatidan chiqadi. Xarajat o'zi "Bekor qilingan" holatida qoladi — kim, qachon, nima sababdan saqlanadi.</p>
            <label class="pl-f"><span>Sabab <i>*</i></span><textarea v-model="am.sabab" rows="2" maxlength="500" placeholder="Masalan: agent xato kiritgan"/></label>
          </template>

          <p v-if="am.xato" class="pl-err">{{ am.xato }}</p>
        </div>
        <div class="pl-m-ft">
          <button class="pl-btn" @click="am.ochiq = false">Yopish</button>
          <button class="pl-btn" :class="TUGMA[am.amal][1]" :disabled="band" @click="bajar">{{ band ? 'Bajarilmoqda…' : TUGMA[am.amal][0] }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ax-tr { cursor: pointer; }
.ax-tr:hover td { background: var(--hov); }
.ax-tr--bek td { color: var(--mut); }
.ax-chiz { text-decoration: line-through; color: var(--mut); }
.ax-bg--bek { background: rgba(100,116,139,.16); color: #475569; }
.ax-tahr { display: block; margin-top: 3px; font-size: 11px; font-weight: 600; color: var(--acc-ink, #6d28d9); }
.ax-tahr--q { display: inline; margin: 0 0 0 8px; }
.ax-bekor { display: flex; flex-direction: column; gap: 3px; padding: 10px 14px; border-radius: 11px; background: rgba(100,116,139,.1); border-left: 3px solid #64748b; font-size: 13px; }
.ax-bekor small { color: var(--mut); font-size: 12px; }
.ax-h { font-size: 12px; font-weight: 700; color: var(--ink2); text-transform: uppercase; letter-spacing: .04em; margin: 0 0 8px; }
.ax-a--tahrirlandi { border-left-color: var(--acc) !important; }
.ax-a--bekor_qilindi { border-left-color: #64748b !important; }
.ax-a--tasdiqlandi { border-left-color: #059669 !important; }
.ax-a--rad_etildi { border-left-color: #dc2626 !important; }
.ax-farq { margin: 4px 0 2px; padding-left: 16px; }
.ax-farq s { color: var(--mut); }
.ax-sabab { display: block; margin-top: 2px; }
.ax-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ax-ogoh { margin: 0; padding: 9px 12px; border-radius: 10px; background: rgba(217,119,6,.1); color: #92400e; font-size: 12.5px; }
.ax-farq-m { margin: 0; font-size: 12.5px; font-weight: 600; color: var(--ink2); }
.ax-farq-m--ok { color: #047857; }
.ax-farq-m--x { color: #b91c1c; }
.shell.dark .ax-bg--bek { background: rgba(148,163,184,.18); color: #cbd5e1; }
.shell.dark .ax-ogoh { background: rgba(217,119,6,.16); color: #fcd34d; }
.shell.dark .ax-farq-m--ok { color: #34d399; }
.shell.dark .ax-farq-m--x { color: #f87171; }
</style>
