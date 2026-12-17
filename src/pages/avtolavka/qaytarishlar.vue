<script setup>
import AgentOptlar from '@/components/AgentOptlar.vue'
/* QAYTARISHLAR — agent mijozdan qaytarib olgan tovarlar tarixi (backend §19, GET /avtolavka/qaytarishlar).
   Qaytarish aniq bir sotuvga bog'langan: sotuv summasi qaytarilgan qismga kamayadi.
   To'lov: 'qarz' — mijoz balansiga (qarzdan ayirildi), 'naqd' — agent mijozga naqd qaytardi.
   2026-12-17 (backend §44): agent vozvrati 'kutilmoqda' — ombor, balans, kassa, KPI faqat tasdiqda.
   avtolavka:approve bor foydalanuvchi tasdiqlaydi yoki sabab bilan rad etadi. Almashtirishning qaytarishi ham shu yerda. */
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { avtolavkaApi, agentApi } from '@/api/api'
import { miqdorMatn } from '@/utils/birlik'
import { authStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'

const route = useRoute()
const toast = useToast()
const tasdiqlaydi = computed(() => authStore.hasPerm('avtolavka', 'approve'))
const HOLAT = { kutilmoqda: ['Tasdiq kutmoqda', 'pl-bg--kut'], tasdiqlangan: ['Tasdiqlangan', 'pl-bg--ok'], rad_etildi: ['Rad etildi', 'pl-bg--rad'] }
const holatNom = (h) => (HOLAT[h || 'tasdiqlangan'] || [h, ''])
const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')
const miq = (v) => { const n = Number(v) || 0; return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, '') }
const vaqt = (s) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? String(s) : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const kun = (d) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` }
const xatoMatn = (e) => (e?.message === 'session_expired' ? '' : e?.status === 403 ? "Ruxsat yo'q" : e?.status === 404 ? "Bu bo'lim serverda hali yo'q — backend yangilanishi kerak" : e?.message || 'Xatolik')

const bugun = new Date(), oyBoshi = new Date(bugun.getFullYear(), bugun.getMonth(), 1)
const f = reactive({ dan: kun(oyBoshi), gacha: kun(bugun), agent_id: route.query.agent ? String(route.query.agent) : '', mijoz_id: route.query.mijoz ? String(route.query.mijoz) : '', viloyat_id: '', holat: typeof route.query.holat === 'string' ? route.query.holat : '', page: 1 })
const LIMIT = 50
const rows = ref([]), jami = ref({ soni: 0, summa: 0, naqd: 0, balansga: 0, kutilmoqda: 0 })
const agentlar = ref([]), viloyatlar = ref([])
const yuklanmoqda = ref(false), xato = ref('')

async function yukla() {
  if (f.dan && f.gacha && f.dan > f.gacha) { xato.value = "Boshlanish sanasi tugash sanasidan keyin bo'lmasin"; return }
  yuklanmoqda.value = true; xato.value = ''
  try {
    const p = Object.fromEntries(Object.entries({ ...f, limit: LIMIT }).filter(([, v]) => v !== '' && v != null))
    const d = await avtolavkaApi.qaytarishlar(p)
    rows.value = d?.data || []; jami.value = d?.jami || { soni: 0, summa: 0, naqd: 0, balansga: 0 }
  } catch (e) { xato.value = xatoMatn(e); rows.value = [] } finally { yuklanmoqda.value = false }
}
const filtr = () => { f.page = 1; yukla() }
const dillermi = (id) => !!agentlar.value.find(a => a.id === id)?.diller
// Sotuv qaytarishdan oldin bo'lgan — jurnal 90 kun orqadan qidiradi
const sotuvYol = (r) => { const g = new Date(r.sana), d = new Date(g); d.setDate(d.getDate() - 90); return { path: '/avtolavka/sotuvlar', query: { q: r.sotuv.raqam, dan: kun(d), gacha: kun(g) } } }

const t = reactive({ ochiq: false, r: null, qatorlar: [], yuklanmoqda: false, xato: '' })
async function och(r) {
  Object.assign(t, { ochiq: true, r, qatorlar: [], yuklanmoqda: true, xato: '' })
  am.amal = ''; am.sabab = ''; am.xato = ''
  try { const d = await avtolavkaApi.qaytarish(r.id); t.r = { ...r, ...d }; t.qatorlar = d?.qatorlar || [] }
  catch (e) { t.xato = xatoMatn(e) } finally { t.yuklanmoqda = false }
}

/* Tasdiqlash / rad etish (faqat holat 'kutilmoqda' va avtolavka:approve) */
const am = reactive({ amal: '', sabab: '', xato: '', band: false })
async function bajar(amal) {
  if (am.band || !t.r) return
  const sabab = am.sabab.trim()
  if (amal === 'rad' && (sabab.length < 3 || sabab.length > 500)) { am.amal = 'rad'; am.xato = sabab.length < 3 ? 'Sababni yozing (kamida 3 ta belgi)' : 'Sabab 500 belgidan oshmasin'; return }
  am.band = true; am.xato = ''
  try {
    const d = amal === 'tasdiqla' ? await avtolavkaApi.qaytarishTasdiqla(t.r.id) : await avtolavkaApi.qaytarishRad(t.r.id, sabab)
    t.r = { ...t.r, ...d }; t.qatorlar = d?.qatorlar || t.qatorlar
    am.amal = ''; am.sabab = ''
    toast.success(amal === 'tasdiqla' ? 'Vozvrat tasdiqlandi' : 'Vozvrat rad etildi', `${t.r.mijoz?.nomi || ''} · ${fmt(t.r.summa)} so'm`)
    yukla()
  } catch (e) { am.xato = xatoMatn(e) } finally { am.band = false }
}

onMounted(() => {
  agentApi.spravochnik().then(d => { agentlar.value = d?.agentlar || []; viloyatlar.value = d?.territoriyalar || [] }).catch(() => {})
  yukla()
})
</script>

<template>
  <div class="pl">
    <div class="pl-hd">
      <div><h1>Qaytarishlar</h1><p>Agent mijozdan qaytarib olgan tovarlar. Har qaytarish o'z sotuviga bog'langan — sotuv summasi shu qismga kamaygan</p></div>
      <div class="pl-hd-r"><button class="pl-btn" :disabled="yuklanmoqda" @click="yukla">Yangilash</button></div>
    </div>

    <div class="pl-kpi">
      <div class="pl-k"><small>Qaytarishlar</small><b>{{ jami.soni || 0 }}</b><em>ta · tanlangan davrda</em></div>
      <div class="pl-k bos" title="Faqat kutilayotganlarni ko'rsatish" @click="f.holat = 'kutilmoqda'; filtr()"><small>Tasdiq kutmoqda</small><b :class="{ 'q-kut': jami.kutilmoqda }">{{ jami.kutilmoqda || 0 }}</b><em>ta · ombor va pulga hali tushmagan</em></div>
      <div class="pl-k"><small>Jami summa</small><b>{{ fmt(jami.summa) }}</b><em>so'm · faqat tasdiqlangan</em></div>
      <div class="pl-k"><small>Balansga</small><b>{{ fmt(jami.balansga) }}</b><em>so'm · mijoz qarzidan ayirildi</em></div>
      <div class="pl-k"><small>Naqd qaytarildi</small><b>{{ fmt(jami.naqd) }}</b><em>so'm · agent mijozga berdi</em></div>
    </div>

    <div class="pl-fil">
      <input v-model="f.dan" type="date" :max="f.gacha || undefined" @change="filtr"/><span class="pl-mut">—</span><input v-model="f.gacha" type="date" :min="f.dan || undefined" @change="filtr"/>
      <Tanlov ikon="agent" v-model="f.agent_id" @change="filtr"><option value="">Barcha agentlar</option><AgentOptlar :royxat="agentlar"/></Tanlov>
      <Tanlov ikon="holat" v-model="f.holat" @change="filtr"><option value="">Barcha holatlar</option><option value="kutilmoqda">Tasdiq kutmoqda</option><option value="tasdiqlangan">Tasdiqlangan</option><option value="rad_etildi">Rad etilgan</option></Tanlov>
      <Tanlov ikon="hudud" v-model="f.viloyat_id" @change="filtr"><option value="">Barcha viloyatlar</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov>
      <button v-if="f.mijoz_id" class="pl-btn sm" @click="f.mijoz_id = ''; filtr()">Mijoz filtri × </button>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>

    <div class="pl-card">
      <table class="pl-tbl">
        <thead><tr><th>Sana</th><th>Agent</th><th>Mijoz</th><th>Viloyat</th><th>Sotuv</th><th class="r">Summa</th><th>Qayerga</th><th>Holat</th><th class="r">Qator</th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="bos" @click="och(r)">
            <td>{{ vaqt(r.sana) }}</td>
            <td>{{ r.agent?.nomi || '—' }}<span v-if="dillermi(r.agent?.id)" class="pl-bg pl-bg--pl" style="margin-left:6px" title="Dillerning o'z mijozidan qaytarishi">diller</span></td>
            <td>{{ r.mijoz?.nomi || '—' }}</td>
            <td>{{ r.viloyat?.nomi || '—' }}</td>
            <td @click.stop><RouterLink v-if="r.sotuv?.raqam" :to="sotuvYol(r)" class="pl-link" title="Sotuv chekini ochish">{{ r.sotuv.raqam }}</RouterLink><span v-else>—</span></td>
            <td class="r m">{{ fmt(r.summa) }}<small v-if="r.holat === 'kutilmoqda'" class="pl-mut">taxminiy</small><small v-else-if="Number(r.yaroqsiz_summa)">yaroqsiz {{ fmt(r.yaroqsiz_summa) }}</small></td>
            <td><span class="pl-bg" :class="r.tolov === 'naqd' ? 'pl-bg--kut' : 'pl-bg--ok'" :title="r.tolov_nomi || ''">{{ r.tolov === 'naqd' ? 'Naqd' : 'Balansga' }}</span></td>
            <td>
              <span class="pl-bg" :class="holatNom(r.holat)[1]">{{ holatNom(r.holat)[0] }}</span>
              <small v-if="r.almashtirish_raqam" class="pl-mut">almashtirish {{ r.almashtirish_raqam }}</small>
              <small v-if="r.holat === 'rad_etildi' && r.rad_sababi" class="pl-neg" :title="r.rad_sababi">{{ r.rad_sababi }}</small>
            </td>
            <td class="r">{{ r.qator_soni ?? '—' }}</td>
          </tr>
        </tbody>
        <tfoot v-if="rows.length"><tr><td colspan="5">Jami: {{ jami.soni }} ta · balansga {{ fmt(jami.balansga) }} · naqd {{ fmt(jami.naqd) }}</td><td class="r m">{{ fmt(jami.summa) }}</td><td colspan="3"></td></tr></tfoot>
      </table>
      <div v-if="!rows.length && !yuklanmoqda && !xato" class="pl-bosh"><b>Bu davrda qaytarish yo'q</b>Agent ilovada sotuvni ochib qaytarish qilganda shu yerda chiqadi.</div>
      <Skelet v-if="yuklanmoqda && !rows.length"/>
    </div>
    <div v-if="rows.length >= LIMIT || f.page > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="f.page <= 1" @click="f.page--; yukla()">‹ Oldingi</button><span>{{ f.page }}-sahifa</span><button class="pl-btn sm" :disabled="rows.length < LIMIT" @click="f.page++; yukla()">Keyingi ›</button>
    </div>

    <div v-if="t.ochiq" class="pl-ov" @mousedown.self="t.ochiq = false">
      <div class="pl-m pl-m--keng">
        <div class="pl-m-hd"><div><h3>Qaytarish — {{ t.r.sotuv?.raqam || '#' + t.r.id }}</h3><p>{{ t.r.agent?.nomi }} · {{ t.r.mijoz?.nomi }} · {{ vaqt(t.r.sana) }}</p></div><button class="pl-m-x" @click="t.ochiq = false">×</button></div>
        <div class="pl-m-bd">
          <div v-if="t.r.holat === 'kutilmoqda'" class="q-izoh">
            <b>Admin tasdig'ini kutmoqda.</b> Ombor, sotuv summasi, mijoz balansi va naqd hali o'zgarmagan — tasdiqlanganda shu paytdagi sotuv holati bo'yicha qayta hisoblanadi. Summalar taxminiy.
            <template v-if="t.r.almashtirish_raqam"><br>Bu {{ t.r.almashtirish_raqam }} almashtirishining qaytarishi: yangi tovar allaqachon sotilgan; tasdiqda farq ham hisoblanadi, rad etilsa yangi sotuv qoladi.</template>
          </div>
          <dl class="pl-kv">
            <dt>Holat</dt><dd><span class="pl-bg" :class="holatNom(t.r.holat)[1]">{{ holatNom(t.r.holat)[0] }}</span><template v-if="t.r.tasdiqlagan_nomi"> · {{ t.r.tasdiqlagan_nomi }}, {{ vaqt(t.r.tasdiq_vaqt) }}</template></dd>
            <template v-if="t.r.rad_sababi"><dt>Rad sababi</dt><dd class="pl-neg">{{ t.r.rad_sababi }}</dd></template>
            <dt>Qaytarilgan summa</dt><dd>{{ fmt(t.r.summa) }} so'm</dd>
            <dt>Sotuv summasi</dt><dd>{{ fmt(t.r.eski_jami) }} → {{ fmt(t.r.yangi_jami) }} so'm</dd>
            <dt>Pul</dt><dd>{{ t.r.tolov_nomi || (t.r.tolov === 'naqd' ? 'Naqd qaytarildi' : 'Balansga') }}</dd>
            <dt>Yaroqli / yaroqsiz</dt><dd>{{ fmt(t.r.yaroqli_summa) }} / {{ fmt(t.r.yaroqsiz_summa) }} so'm</dd>
            <template v-if="t.r.izoh"><dt>Izoh</dt><dd>{{ t.r.izoh }}</dd></template>
          </dl>
          <p v-if="t.xato" class="pl-err">{{ t.xato }}</p>
          <Skelet v-if="t.yuklanmoqda"/>
          <div v-else-if="t.qatorlar.length" class="pl-card">
            <table class="pl-tbl">
              <thead><tr><th>Tovar</th><th class="r">Miqdor</th><th class="r">Narx</th><th class="r">Summa</th><th>Holat</th><th>Sabab</th></tr></thead>
              <tbody>
                <tr v-for="q in t.qatorlar" :key="q.id">
                  <td>{{ q.tovar_nomi }}<small v-if="q.ombor">{{ q.ombor }}</small></td>
                  <td class="r m">{{ miqdorMatn(q.miqdor, q) }}</td>
                  <td class="r">{{ fmt(q.narx) }}</td>
                  <td class="r m">{{ fmt(q.summa) }}</td>
                  <td><span class="pl-bg" :class="q.holat === 'yaroqsiz' ? 'pl-bg--rad' : 'pl-bg--ok'">{{ q.holat === 'yaroqsiz' ? 'Yaroqsiz (brak)' : 'Yaroqli' }}</span></td>
                  <td>{{ q.sabab || '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <div v-if="tasdiqlaydi && t.r.holat === 'kutilmoqda' && am.amal === 'rad'" class="pl-m-bd q-rad">
          <label class="pl-f"><span>Rad etish sababi <i>*</i></span><textarea v-model="am.sabab" rows="2" maxlength="500" placeholder="Nima uchun rad etilyapti — agent ilovada ko'radi"/></label>
        </div>
        <p v-if="am.xato" class="pl-err q-xato">{{ am.xato }}</p>
        <div class="pl-m-ft">
          <template v-if="tasdiqlaydi && t.r.holat === 'kutilmoqda' && !t.yuklanmoqda">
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
.q-izoh { margin-bottom:12px; padding:10px 12px; border-radius:10px; background:rgba(217,119,6,.1); color:#92400e; font-size:12.5px; line-height:1.5; }
.q-kut { color:#b45309; }
.q-rad { padding-top:0; }
.q-xato { margin:0 22px 10px; }
.pl-tbl td small { display:block; margin-top:2px; }
.pl-k.bos { cursor:pointer; }
</style>
