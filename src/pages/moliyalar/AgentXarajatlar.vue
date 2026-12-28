<script setup>
/* AGENT XARAJATLARI (backend §43): agent mobil ilovada o'z qo'lidagi naqddan qilgan xarajatini kiritadi
   (toifa, summa, izoh, chek — ixtiyoriy). moliya:approve ruxsati bor xodim tasdiqlaydi — summa agent
   majburiyatidan (topshiradigan pulidan) ayiriladi va Xarajatlar ro'yxatiga tushadi — yoki sabab bilan rad etadi
   (agent ilovada sababni ko'radi). Tasdiqlanganini Admin/Programmer sabab bilan o'chiradi — summa agent qo'liga qaytadi. Agent kutilayotgan xarajatini bekor qila olmaydi. */
import { ref, reactive, computed, onMounted } from 'vue'
import { xarajatApi, kassalarApi, faylniOch } from '@/api/api'
import { authStore } from '@/stores/auth'
import { useToast } from '@/composables/useToast'
import { sababSora } from '@/composables/useTasdiq'

const emit = defineEmits(['ozgardi'])
const toast = useToast()

const tasdiqlaydi = computed(() => authStore.hasPerm('moliya', 'approve'))
const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')
const vaqt = (s) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? String(s) : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' }) }
const xatoMatn = (e) => (e?.message === 'session_expired' ? '' : e?.status === 403 && !e?.message ? "Ruxsat yo'q" : e?.status === 404 && !e?.message ? "Serverda hali yo'q — backend yangilanishi kerak" : e?.message || 'Xatolik')
const HOLAT = { kutilmoqda: ['Kutilmoqda', 'pl-bg--kut'], tasdiqlangan: ['Tasdiqlangan', 'pl-bg--ok'], rad_etildi: ['Rad etildi', 'pl-bg--rad'] }

const f = reactive({ holat: 'kutilmoqda', agent_id: '', kategoriya: '', dan: '', gacha: '', page: 1 })
const rows = ref([]), jami = ref({ soni: 0, summa: 0 }), holatlar = ref({}), turlar = ref([]), pages = ref(1)
const agentlar = ref([]), yuklanmoqda = ref(false), xato = ref(''), band = ref(false)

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

const am = reactive({ ochiq: false, amal: '', r: null, sabab: '', izoh: '', xato: '' })
function amalOch(amal, r) { Object.assign(am, { ochiq: true, amal, r, sabab: '', izoh: '', xato: '' }) }
async function bajar() {
  if (band.value) return
  const r = am.r, sabab = am.sabab.trim()
  am.xato = ''
  if (am.amal === 'rad' && (sabab.length < 3 || sabab.length > 500)) { am.xato = sabab.length < 3 ? 'Sababni yozing (kamida 3 ta belgi)' : 'Sabab 500 belgidan oshmasin'; return }
  band.value = true
  try {
    if (am.amal === 'tasdiqla') await xarajatApi.agentTasdiqla(r.id, am.izoh.trim() ? { izoh: am.izoh.trim().slice(0, 500) } : {})
    else await xarajatApi.agentRad(r.id, { sabab })
    am.ochiq = false
    toast.success(am.amal === 'tasdiqla' ? 'Agent xarajati tasdiqlandi' : 'Rad etildi', `${r.agent_nomi} · ${r.kategoriya_nomi} · ${fmt(r.summa)} so'm`)
    await yukla(); emit('ozgardi')
  } catch (e) {
    am.xato = xatoMatn(e)
    if (e?.status === 400) { yukla(); emit('ozgardi') }   // boshqa oynada hal qilingan yoki agent qo'lidagi naqd o'zgargan
  } finally { band.value = false }
}

async function ochir(r) {
  if (band.value) return
  const sabab = await sababSora({
    sarlavha: "Tasdiqlangan xarajatni o'chirish", tur: 'xavf', ha: "O'chirish", joy: "Nima uchun o'chirilyapti (kamida 3 ta belgi)",
    matn: `${r.agent_nomi} · ${r.kategoriya_nomi} · ${fmt(r.summa)} so'm. Xarajatlar ro'yxatidan ham o'chadi, summa agent qo'lidagi naqdga qaytadi.`,
  })
  if (sabab === null) return
  if (sabab.length < 3 || sabab.length > 500) { toast.error("O'chirilmadi", sabab.length < 3 ? 'Sababni yozing (kamida 3 ta belgi)' : 'Sabab 500 belgidan oshmasin'); return }
  band.value = true
  try {
    await xarajatApi.agentOchir(r.id, { sabab })
    toast.success("Agent xarajati o'chirildi", `${r.agent_nomi} · ${fmt(r.summa)} so'm agent qo'liga qaytdi`)
    if (rows.value.length === 1 && f.page > 1) f.page--
    await yukla(); emit('ozgardi')
  } catch (e) {
    const x = xatoMatn(e); if (x) toast.error("O'chirilmadi", x)
    if (e?.status === 400 || e?.status === 404) { yukla(); emit('ozgardi') }
  } finally { band.value = false }
}

onMounted(() => { yukla(); agentlarYukla() })
defineExpose({ yukla })
</script>

<template>
  <div class="pl">
    <div class="pl-fil">
      <div class="pl-seg">
        <button v-for="h in [['kutilmoqda', 'Kutilmoqda'], ['tasdiqlangan', 'Tasdiqlangan'], ['rad_etildi', 'Rad etilgan'], ['', 'Hammasi']]" :key="h[0]" :class="{ on: f.holat === h[0] }" @click="f.holat = h[0]; filtr()">{{ h[1] }}<template v-if="h[0] && holatlar[h[0]]?.soni"> · {{ holatlar[h[0]].soni }}</template></button>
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
          <tr v-for="r in rows" :key="r.id">
            <td>{{ vaqt(r.sana) }}</td>
            <td>{{ r.agent_nomi || '—' }}<small v-if="r.territoriya">{{ r.territoriya }}</small><small :class="{ 'pl-neg': r.holat === 'kutilmoqda' && r.agent_qolda < r.summa }">qo'lida {{ fmt(r.agent_qolda) }}</small></td>
            <td>{{ r.kategoriya_nomi }}</td>
            <td class="r m">{{ fmt(r.summa) }}</td>
            <td style="max-width:240px">{{ r.izoh || '—' }}</td>
            <td><button v-if="r.chek_rasm" class="pl-link" @click="chekOch(r.chek_rasm)">Chek</button><span v-else class="pl-mut">—</span></td>
            <td>
              <span class="pl-bg" :class="HOLAT[r.holat]?.[1]">{{ HOLAT[r.holat]?.[0] || r.holat }}</span>
              <small v-if="r.tasdiqlagan_nomi">{{ r.tasdiqlagan_nomi }} · {{ vaqt(r.tasdiq_vaqt) }}</small>
              <small v-if="r.tasdiq_izoh">{{ r.tasdiq_izoh }}</small>
              <small v-if="r.rad_sababi" class="pl-neg">{{ r.rad_sababi }}</small>
            </td>
            <td>
              <div v-if="r.holat === 'kutilmoqda' && tasdiqlaydi" class="pl-amal">
                <button class="pl-btn sm pl-btn--ok" @click="amalOch('tasdiqla', r)">Tasdiqlash</button>
                <button class="pl-btn sm pl-btn--x" @click="amalOch('rad', r)">Rad etish</button>
              </div>
              <div v-else-if="r.holat === 'tasdiqlangan' && authStore.isAdmin.value" class="pl-amal">
                <button class="pl-btn sm pl-btn--x" :disabled="band" @click="ochir(r)">O'chirish</button>
              </div>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="rows.length"><tr><td colspan="3">Jami: {{ jami.soni }} ta</td><td class="r m">{{ fmt(jami.summa) }}</td><td colspan="4"></td></tr></tfoot>
      </table>
      <div v-if="!rows.length && !yuklanmoqda && !xato" class="pl-bosh"><b>{{ f.holat === 'kutilmoqda' ? "Tasdiq kutayotgan agent xarajati yo'q" : "Bu filtr bo'yicha xarajat yo'q" }}</b>Agent mobil ilovada o'z naqdidan xarajat kiritganda shu yerda chiqadi.</div>
      <Skelet v-if="yuklanmoqda && !rows.length"/>
    </div>
    <div v-if="pages > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="f.page <= 1" @click="f.page--; yukla()">‹ Oldingi</button><span>{{ f.page }} / {{ pages }}</span><button class="pl-btn sm" :disabled="f.page >= pages" @click="f.page++; yukla()">Keyingi ›</button>
    </div>

    <div v-if="am.ochiq" class="pl-ov" @mousedown.self="am.ochiq = false">
      <div class="pl-m">
        <div class="pl-m-hd"><div><h3>Agent xarajati — {{ am.amal === 'tasdiqla' ? 'Tasdiqlash' : 'Rad etish' }}</h3><p>{{ am.r.agent_nomi }} · {{ vaqt(am.r.sana) }}</p></div><button class="pl-m-x" @click="am.ochiq = false">×</button></div>
        <div class="pl-m-bd">
          <dl class="pl-kv">
            <dt>Toifa</dt><dd>{{ am.r.kategoriya_nomi }}</dd>
            <dt>Summa</dt><dd>{{ fmt(am.r.summa) }} so'm</dd>
            <dt>Agent qo'lida</dt><dd :class="{ 'pl-neg': am.r.agent_qolda < am.r.summa }">{{ fmt(am.r.agent_qolda) }} so'm</dd>
            <dt>Izoh</dt><dd>{{ am.r.izoh || '—' }}</dd>
            <dt>Chek</dt><dd><button v-if="am.r.chek_rasm" class="pl-link" @click="chekOch(am.r.chek_rasm)">Chekni ochish</button><span v-else class="pl-mut">yo'q</span></dd>
          </dl>
          <p v-if="am.amal === 'tasdiqla'" class="pl-mut" style="margin:0;font-size:12.5px">Tasdiqlansa, {{ fmt(am.r.summa) }} so'm agentning topshiradigan pulidan ayiriladi va Xarajatlar ro'yxatiga tushadi.<b v-if="am.r.agent_qolda < am.r.summa" class="pl-neg"> Agent qo'lidagi naqd yetmaydi — rad eting.</b></p>
          <p v-else class="pl-mut" style="margin:0;font-size:12.5px">Rad etilsa, summa agent qo'lidagi naqdda qoladi (topshirishi kerak). Sababni agent ilovada ko'radi.</p>
          <label v-if="am.amal === 'tasdiqla'" class="pl-f"><span>Izoh</span><input v-model="am.izoh" maxlength="500" placeholder="Ixtiyoriy"/></label>
          <label v-else class="pl-f"><span>Sabab <i>*</i></span><textarea v-model="am.sabab" rows="2" maxlength="500" placeholder="Nima uchun rad etilyapti — agent ko'radi"/></label>
          <p v-if="am.xato" class="pl-err">{{ am.xato }}</p>
        </div>
        <div class="pl-m-ft">
          <button class="pl-btn" @click="am.ochiq = false">Yopish</button>
          <button class="pl-btn" :class="am.amal === 'tasdiqla' ? 'pl-btn--ok' : 'pl-btn--x'" :disabled="band" @click="bajar">{{ band ? 'Bajarilmoqda…' : am.amal === 'tasdiqla' ? 'Tasdiqlash' : 'Rad etish' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
