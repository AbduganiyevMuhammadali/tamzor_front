<script setup>
import { tasdiqla } from '@/composables/useTasdiq'
/* VILOYAT VA AGENT NARXLARI (backend §20, §39) — avval viloyat tanlanadi, keyin bitta jadval:
   Tovar | Turkum | Viloyat narxi (umumiy) | shu viloyatning har bir faol agenti uchun alohida ustun.
   Agent katagi bo'sh — agent umumiy narxda sotadi; narx kiritilsa — o'zining alohida narxi; tozalansa — narx: null (umumiyga qaytadi).
   Saqlash bitta so'rov: PUT /tovar/viloyat-narxlari/:tid { narxlar: [o'zgargan], agent_narxlar: [o'zgargan] } — xato bo'lsa hech narsa saqlanmaydi.
   Jadvalga faqat faol savdo tovarlari kiradi. Diller ustuni yo'q (uning o'z diller narxi bor). Saqlash — ombor:edit. */
// 2026-12-15 optom yashirildi: optom narx ustuni ko'rsatilmaydi va PUT'ga optom_narx yuborilmaydi (backend uni o'zgartirmaydi)
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import NumberInput from '@/components/NumberInput.vue'
import { viloyatNarxApi, agentApi } from '@/api/api'
import { authStore } from '@/stores/auth'
import { useQidiruv } from '@/composables/useQidiruv'

const tahrir = computed(() => authStore.hasPerm('ombor', 'edit'))
const viloyatlar = ref([]), viloyatId = ref(''), qidiruv = ref(''), faqatYoq = ref(false)
const rows = ref([]), jami = ref(0), sahifa = ref(1), limit = ref(100)
// null — backend agentlar[] bermadi (agent narxlari hali yo'q); [] — viloyatda faol agent yo'q
const agentlar = ref(null), shaklNotanish = ref(false)
const yuklanmoqda = ref(false), band = ref(false), xato = ref(''), xabar = ref('')

const son = (v) => (v === '' || v == null ? null : Number(v) > 0 ? Number(v) : null)
const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')
const vaqt = (s) => { if (!s) return ''; const d = new Date(s); return isNaN(+d) ? '' : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const xatoMatn = (e) => (e?.message === 'session_expired' ? '' : e?.status === 404 ? "Viloyat narxlari serverda hali yo'q — backend yangilanishi kerak" : e?.message || 'Xatolik')

const ustunlar = computed(() => agentlar.value || [])
const agentSoni = ref(new Map())
const viloyatNomi = (v) => { const n = agentSoni.value.get(v.id); return n ? `${v.nomi} — ${n} ta agent` : v.nomi }
const agOzgargan = (r, id) => son(r.a[id]) !== (r.a0[id] ?? null)
// 2026-12-15 optom yashirildi: const ozgarganmi = (r) => son(r.c) !== r.c0 || son(r.o) !== r.o0
const vilOzgargan = (r) => son(r.c) !== r.c0
const ozgarganmi = (r) => vilOzgargan(r) || ustunlar.value.some(a => agOzgargan(r, a.id))
const ozgarganQator = computed(() => rows.value.filter(ozgarganmi))
/* O'zgargan KATAKLAR — tugma va ogohlantirishda shu son ko'rinadi */
const ozgargan = computed(() => ozgarganQator.value.flatMap(r => [...(vilOzgargan(r) ? [`v${r.tovar_id}`] : []), ...ustunlar.value.filter(a => agOzgargan(r, a.id)).map(a => `a${r.tovar_id}-${a.id}`)]))
/* Agent shu tovarni sota olmaydi: umumiy narx ham, o'zining narxi ham yo'q */
const sotolmaydi = (r, id) => !son(r.c) && !son(r.a[id])
const narxiYoq = (r) => !son(r.c) && (!ustunlar.value.length || ustunlar.value.some(a => !son(r.a[a.id])))
const korinadi = computed(() => (faqatYoq.value ? rows.value.filter(r => narxiYoq(r) || ozgarganmi(r)) : rows.value))
const narxsiz = computed(() => rows.value.filter(narxiYoq).length)
const sahifalar = computed(() => Math.max(1, Math.ceil(jami.value / limit.value)))
// Saqlanmagan o'zgarish bo'lsa — davom etishdan oldin so'raladi (viloyat, sahifa, qidiruv almashganda ham)
const tashlaymi = async () => !ozgargan.value.length || await tasdiqla(`${ozgargan.value.length} ta narx saqlanmagan. Tashlab yuborilsinmi?`)

/* Qatordagi agent narxlari: [{ agent_id, narx }] yoki { agentId: narx }. §39 matni qo'lda yo'q — ikkala ko'rinish ham o'qiladi */
function agentNarxlari(r, umumiy) {
  const x = r.agent_narxlar ?? r.agent_narxlari ?? r.agentlar
  const m = {}
  if (Array.isArray(x)) for (const y of x) m[y.agent_id ?? y.id] = son(y.narx)
  else if (x && typeof x === 'object') for (const k of Object.keys(x)) m[k] = son(x[k]?.narx ?? x[k])
  else if (Array.isArray(umumiy)) { for (const y of umumiy) if (y.tovar_id === r.tovar_id) m[y.agent_id] = son(y.narx) }
  else return null
  return m
}

const qd = useQidiruv({
  matn: qidiruv, sahifa, yuklanmoqda,
  kalit: () => [viloyatId.value, limit.value],
  yukla: (q) => viloyatNarxApi.viloyat({ territoriya_id: viloyatId.value, page: sahifa.value, limit: limit.value, ...(q ? { qidiruv: q } : {}) }),
  qolla: (d) => {
    agentlar.value = Array.isArray(d?.agentlar) ? d.agentlar.filter(a => !a.diller).map(a => ({ id: a.id ?? a.agent_id, nomi: a.fullname ?? a.nomi ?? a.agent_nomi })) : null
    let notanish = false
    rows.value = (d?.data || []).map(r => {
      const m = agentNarxlari(r, d?.agent_narxlar)
      if (!m && agentlar.value?.length) notanish = true
      // 2026-12-15 optom yashirildi: o: son(r.optom_narx), o0: son(r.optom_narx)
      return { ...r, c: son(r.chakana_narx), c0: son(r.chakana_narx), a: { ...m }, a0: { ...m } }
    })
    shaklNotanish.value = notanish
    jami.value = d?.jami || 0; xato.value = ''
  },
  xato: (e) => { xato.value = xatoMatn(e) },
})
const yukla = () => (viloyatId.value ? qd.qayta() : null)

let eskiViloyat = ''
async function viloyatAlmash() {
  if (!await tashlaymi()) { viloyatId.value = eskiViloyat; return }
  eskiViloyat = viloyatId.value; xabar.value = ''; sahifa.value = 1; yukla()
}
async function sahifaga(n) { if (n < 1 || n > sahifalar.value || !await tashlaymi()) return; sahifa.value = n; xabar.value = ''; yukla() }
// "Narxi yo'qlar" filtri joriy sahifada ishlaydi — hammasini bir sahifada ko'rish uchun hajm kattalashtiriladi
async function yoqFiltr() { if (faqatYoq.value && limit.value < 1000) { if (!await tashlaymi()) { faqatYoq.value = false; return } limit.value = 1000; sahifa.value = 1; yukla() } }

async function saqla() {
  if (band.value || !ozgargan.value.length) return
  band.value = true; xato.value = ''; xabar.value = ''
  try {
    // 2026-12-15 optom yashirildi: ...(son(r.o) !== r.o0 ? { optom_narx: son(r.o) } : {})
    const narxlar = ozgarganQator.value.filter(vilOzgargan).map(r => ({ tovar_id: r.tovar_id, chakana_narx: son(r.c) }))
    const agentNarx = ozgarganQator.value.flatMap(r => ustunlar.value.filter(a => agOzgargan(r, a.id)).map(a => ({ tovar_id: r.tovar_id, agent_id: a.id, narx: son(r.a[a.id]) })))
    const d = await viloyatNarxApi.viloyatSaqla(viloyatId.value, narxlar, agentlar.value ? agentNarx : undefined)
    await yukla()
    const q = [[d?.saqlandi ?? narxlar.length, 'viloyat narxi'], [d?.agent_saqlandi ?? agentNarx.length, 'agent narxi']].filter(x => x[0]).map(x => x.join(' ta '))
    xabar.value = `${q.join(', ') || 'Narxlar'} saqlandi — darhol kuchga kirdi`
  } catch (e) { xato.value = xatoMatn(e) } finally { band.value = false }
}
function bekor() { rows.value.forEach(r => { r.c = r.c0; r.a = { ...r.a0 } }) }

// Qidiruv matni o'zgarganda saqlanmagan o'zgarishlar yo'qoladi — shuning uchun qidiruv faqat toza holatda ishlaydi
watch(qidiruv, () => { xabar.value = '' })
const chiqish = (e) => { if (ozgargan.value.length) { e.preventDefault(); e.returnValue = '' } }
onMounted(async () => {
  window.addEventListener('beforeunload', chiqish)
  try { const d = await agentApi.spravochnik(); viloyatlar.value = d?.territoriyalar || []
    const m = new Map()
    for (const a of d?.agentlar || []) if (!a.diller && a.faol !== false && a.territoriya_id) m.set(a.territoriya_id, (m.get(a.territoriya_id) || 0) + 1)
    agentSoni.value = m
    if (viloyatlar.value.length) { viloyatId.value = (viloyatlar.value.find(v => m.has(v.id)) || viloyatlar.value[0]).id; eskiViloyat = viloyatId.value; yukla() } }
  catch (e) { xato.value = xatoMatn(e) }
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', chiqish))
onBeforeRouteLeave(() => tashlaymi())
defineExpose({ ozgargan })
</script>

<template>
  <div class="pl vnp">
    <div class="pl-hd">
      <!-- 2026-12-15 optom yashirildi: "Har viloyat uchun tovarning chakana va optom narxi" -->
      <div><h1>Viloyat va agent narxlari</h1><p>Agent o'z viloyatining umumiy narxida sotadi. Agent ustuniga narx yozilsa — faqat o'sha agent shu narxda sotadi; katak tozalansa umumiy narxga qaytadi</p></div>
      <div class="pl-hd-r">
        <span v-if="ozgargan.length" class="vnp-kut">{{ ozgargan.length }} ta saqlanmagan</span>
        <button v-if="tahrir" class="pl-btn" :disabled="band || !ozgargan.length" @click="bekor">Bekor qilish</button>
        <button v-if="tahrir" class="pl-btn pl-btn--p" :disabled="band || !ozgargan.length" @click="saqla">{{ band ? 'Saqlanmoqda…' : 'Saqlash' }}</button>
      </div>
    </div>

    <div class="pl-fil">
      <Tanlov ikon="hudud" v-model="viloyatId" aria-label="Viloyat" @change="viloyatAlmash"><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ viloyatNomi(v) }}</option></Tanlov>
      <input v-model="qidiruv" maxlength="100" placeholder="Tovar qidirish…" :disabled="!!ozgargan.length" :title="ozgargan.length ? 'Avval o\'zgarishlarni saqlang yoki bekor qiling' : ''" style="min-width:220px" @keydown.enter="qd.darhol()"/>
      <label class="vnp-chk"><input v-model="faqatYoq" type="checkbox" @change="yoqFiltr"/> Narxi yo'qlar</label>
      <span class="pl-mut" style="font-size:12.5px">{{ jami }} ta tovar<template v-if="ustunlar.length"> · {{ ustunlar.length }} ta agent</template><template v-if="narxsiz"> · <b class="pl-neg">{{ narxsiz }} tasida narx yo'q</b></template></span>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>
    <p v-if="xabar" class="vnp-ok">{{ xabar }}</p>
    <p v-if="agentlar && !agentlar.length && rows.length" class="vnp-izoh">Bu viloyatda faol agent yo'q — faqat umumiy narx ko'rsatiladi.</p>
    <p v-else-if="!agentlar && rows.length" class="vnp-izoh">Agentlar uchun alohida narx serverda hali yoqilmagan — backend yangilangach agent ustunlari shu yerda chiqadi.</p>
    <p v-if="shaklNotanish" class="pl-err">Agent narxlari server javobida topilmadi — kataklar bo'sh ko'rinayotgan bo'lishi mumkin. Saqlashdan oldin dasturchiga ayting.</p>
    <p v-if="!tahrir" class="pl-mut" style="margin:0;font-size:12.5px">Faqat ko'rish: narxni o'zgartirish uchun "Ombor → Tahrirlash" ruxsati kerak.</p>

    <div class="pl-card vnp-w">
      <table v-if="rows.length" class="pl-tbl vnp-t">
        <thead><tr>
          <th class="q1">Tovar</th><th class="q2">Turkum</th><th class="q3 r">Viloyat narxi<small>umumiy</small></th>
          <!-- 2026-12-15 optom yashirildi: <th class="r">Optom narx</th> -->
          <th v-for="a in ustunlar" :key="a.id" class="r ag" :title="a.nomi">{{ a.nomi }}<small>alohida narxi</small></th>
          <th v-if="ustunlar.length" class="bosh"/>
          <th v-if="!ustunlar.length">O'zgargan sana</th>
        </tr></thead>
        <tbody>
          <tr v-for="r in korinadi" :key="r.tovar_id">
            <td class="q1"><b>{{ r.nomi }}</b><small v-if="!ustunlar.length && !son(r.c)" class="pl-neg"><Ikon n="ogoh" :o="12"/> Narx yo'q — agentlar sotolmaydi</small></td>
            <td class="q2">{{ r.turkum || '—' }}</td>
            <td class="q3 r" :class="{ oz: vilOzgargan(r) }"><NumberInput v-model="r.c" :bosh="null" :disabled="!tahrir || band" css-class="vnp-in" placeholder="narx yozing" :title="r.updatedAt ? 'O\'zgargan: ' + vaqt(r.updatedAt) : ''" :aria-label="`${r.nomi} viloyat narxi`"/></td>
            <!-- 2026-12-15 optom yashirildi: <td class="r"><NumberInput v-model="r.o" :bosh="null" :disabled="!tahrir" css-class="vnp-in" placeholder="—" :aria-label="`${r.nomi} optom narx`"/></td> -->
            <td v-for="a in ustunlar" :key="a.id" class="r ag" :class="{ oz: agOzgargan(r, a.id) }">
              <NumberInput v-model="r.a[a.id]" :bosh="null" :disabled="!tahrir || band" :css-class="son(r.a[a.id]) ? 'vnp-in alohida' : 'vnp-in'" :placeholder="son(r.c) ? 'umumiy: ' + fmt(r.c) : 'narx yozing'" :title="son(r.a[a.id]) ? `${a.nomi} — alohida narx. Tozalasangiz umumiy narxga qaytadi` : `${a.nomi} umumiy narxda sotadi`" :aria-label="`${r.nomi}, ${a.nomi} narxi`"/>
              <small v-if="sotolmaydi(r, a.id)" class="pl-neg">Narx yo'q — sotilmaydi</small>
            </td>
            <td v-if="ustunlar.length" class="bosh"/>
            <td v-if="!ustunlar.length">{{ vaqt(r.updatedAt) || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!korinadi.length && !yuklanmoqda && !xato" class="pl-bosh"><b>{{ faqatYoq ? "Narxi yo'q tovar qolmadi" : 'Tovar topilmadi' }}</b>{{ viloyatlar.length ? '' : "Avval Sozlamalar → Hudud bo'limida viloyat qo'shing." }}</div>
      <Skelet v-if="yuklanmoqda && !rows.length"/>
    </div>
    <div v-if="sahifalar > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="sahifa <= 1" @click="sahifaga(sahifa - 1)">‹ Oldingi</button><span>{{ sahifa }} / {{ sahifalar }}</span><button class="pl-btn sm" :disabled="sahifa >= sahifalar" @click="sahifaga(sahifa + 1)">Keyingi ›</button>
    </div>
  </div>
</template>

<style scoped>
.vnp { padding:4px 2px; }
/* Tovar, turkum va umumiy narx chapda qotib turadi; agent ustunlari gorizontal aylanadi, sarlavha tepada qoladi */
.vnp-w { overflow:auto; max-height:max(260px, calc(100vh - 290px)); }
.vnp-t { border-collapse:separate; border-spacing:0; width:max-content; min-width:100%; }
.vnp-t th { position:sticky; top:0; z-index:2; background:var(--surface, #fff); } .vnp-t th small { display:block; font-weight:400; text-transform:none; letter-spacing:0; }
.vnp-t .q1, .vnp-t .q2, .vnp-t .q3 { position:sticky; z-index:1; background:var(--surface, #fff); box-sizing:border-box; }
.vnp-t th.q1, .vnp-t th.q2, .vnp-t th.q3 { z-index:3; }
.vnp-t .q1 { left:0; width:210px; min-width:210px; max-width:210px; white-space:normal; } .vnp-t .q2 { left:210px; width:120px; min-width:120px; max-width:120px; overflow:hidden; text-overflow:ellipsis; }
.vnp-t .q3 { left:330px; width:164px; min-width:164px; border-right:2px solid var(--line, #e2e8f0); }
.vnp-t .ag { width:168px; min-width:168px; } .vnp-t .bosh { width:auto; padding:0; } .vnp-t th.ag { max-width:168px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.vnp-t td small { display:block; margin-top:3px; font-size:11px; }
.vnp-t td.oz { background:#f5f3ff; } .shell.dark .vnp-t td.oz { background:#2e2350; }
@media (max-width:820px) { .vnp-t .q2, .vnp-t .q3 { position:static; } .vnp-t th.q2, .vnp-t th.q3 { position:sticky; left:auto; z-index:2; } .vnp-t .q1 { width:140px; min-width:140px; max-width:140px; } }
.vnp :deep(.vnp-in) { width:140px; height:34px; padding:0 10px; border:1.5px solid var(--line, #e2e8f0); border-radius:8px; text-align:right; font-size:13.5px; font-variant-numeric:tabular-nums; background:var(--surface, #fff); color:var(--ink, #0f172a); outline:none; }
.vnp :deep(.vnp-in::placeholder) { color:#94a3b8; font-size:12.5px; }
.vnp :deep(.vnp-in.alohida) { border-color:#8b5cf6; background:rgba(124,58,237,.1); color:#6d28d9; font-weight:700; } .shell.dark .vnp :deep(.vnp-in.alohida) { color:#c4b5fd; }
.vnp :deep(.vnp-in:focus) { border-color:var(--acc, #7c3aed); }
.vnp :deep(.vnp-in:disabled) { background:var(--hov, #f8fafc); }
.vnp-kut { color:#b45309; font-weight:600; font-size:12.5px; }
.vnp-izoh { margin:0; padding:9px 12px; border-radius:9px; background:var(--hov, #f3f1f9); color:var(--mut, #64748b); font-size:12.5px; }
.vnp-ok { margin:0; padding:9px 12px; border-radius:9px; background:rgba(5,150,105,.1); color:#047857; font-size:12.5px; font-weight:600; }
.vnp-chk { display:inline-flex; align-items:center; gap:6px; font-size:13px; cursor:pointer; }
</style>
