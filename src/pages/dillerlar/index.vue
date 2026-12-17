<script setup>
import { tasdiqla } from '@/composables/useTasdiq'
/* DILLERLAR — kompaniya hamkorlari ro'yxati (backend §24).
   Diller tovarni kompaniyadan diller narxida oladi (to'liq to'lab, qisman yoki qarzga) va o'zi xohlagan narxda sotadi.
   Bu yerda: dillerning kompaniyaga qarzi, omboridagi tovar summasi, mijozlari soni. Diller faqat shu bo'limda
   yaratiladi, tahrirlanadi, faolsizlantiriladi va o'chiriladi (§39; DillerForma — POST/PATCH /agents). */
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { dillerApi, agentApi } from '@/api/api'
import { useQidiruv } from '@/composables/useQidiruv'
import { useToast } from '@/composables/useToast'
import { authStore } from '@/stores/auth'
import DillerForma from '@/components/DillerForma.vue'

const router = useRouter()
const toast = useToast()
// Yaratish/tahrirlash ruxsati avvalgidek: Agentlar bo'limi ochiq bo'lgan foydalanuvchi
const boshqaradi = computed(() => authStore.canView('supervayzer'))
const forma = ref({ ochiq: false, diller: null })
const formaOch = (d = null) => { forma.value = { ochiq: true, diller: d } }
function saqlandi() { toast.success(forma.value.diller ? 'Diller yangilandi' : "Diller qo'shildi"); forma.value = { ochiq: false, diller: null }; qd.qayta() }
async function faolAlmash(r) {
  if (r.faol && !await tasdiqla(`"${r.fullname}" faolsiz qilinsinmi? U ilovaga kira olmaydi.`)) return
  try { await agentApi.toggleFaol(r.id); toast.success(r.faol ? 'Faolsiz qilindi' : 'Faollashtirildi', r.fullname); qd.qayta() }
  catch (e) { if (e?.message !== 'session_expired') toast.error('Saqlanmadi', e?.message || '') }
}
async function ochir(r) {
  if (!await tasdiqla(`"${r.fullname}" dillerini o'chirasizmi? Mijozlari biriktirilmagan holda qoladi.`)) return
  try { await agentApi.delete(r.id); toast.success("Diller o'chirildi", r.fullname); qd.qayta() }
  catch (e) { if (e?.message !== 'session_expired') toast.error("O'chirib bo'lmadi", e?.message || '') }
}
const fmt = (v) => Math.round(Number(v) || 0).toLocaleString('ru-RU').replace(/,/g, ' ')
const sana = (s) => { if (!s) return '—'; const d = new Date(s); return isNaN(+d) ? '—' : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) }
const xatoMatn = (e) => (e?.message === 'session_expired' ? '' : e?.status === 403 ? "Ruxsat yo'q" : e?.status === 404 ? "Dillerlar bo'limi serverda hali yo'q — backend yangilanishi kerak" : e?.message || 'Xatolik')

const f = reactive({ territoriya_id: '' })
const qidiruv = ref(''), sahifa = ref(1), yuklanmoqda = ref(false), xato = ref('')
const rows = ref([]), jami = ref({ qarz: 0, soni: 0 }), viloyatlar = ref([])
const LIMIT = 50
const sahifalar = computed(() => Math.max(1, Math.ceil((jami.value.soni || 0) / LIMIT)))
const omborJami = computed(() => rows.value.reduce((s, r) => s + (Number(r.ombor_summa) || 0), 0))

const qd = useQidiruv({
  matn: qidiruv, sahifa, yuklanmoqda,
  kalit: () => [f.territoriya_id],
  yukla: (q) => dillerApi.royxat({ page: sahifa.value, limit: LIMIT, ...(f.territoriya_id ? { territoriya_id: f.territoriya_id } : {}), ...(q ? { qidiruv: q } : {}) }),
  qolla: (d) => { rows.value = d?.data || []; jami.value = d?.jami || { qarz: 0, soni: 0 }; xato.value = '' },
  xato: (e) => { xato.value = xatoMatn(e) },
})
onMounted(() => { agentApi.spravochnik().then(d => { viloyatlar.value = d?.territoriyalar || [] }).catch(() => {}); qd.qayta() })
</script>

<template>
  <div class="pl">
    <div class="pl-hd">
      <div><h1>Dillerlar</h1><p>Hamkor sotuvchilar: kompaniyadan tovarni diller narxida oladi, o'z narxida sotadi. Kompaniyaga faqat tovar qarzini to'laydi</p></div>
      <div class="pl-hd-r">
        <button class="pl-btn" :disabled="yuklanmoqda" @click="qd.qayta()">Yangilash</button>
        <!-- 2026-12-15 diller ajratildi: <RouterLink to="/agentlar/royxat" class="pl-btn" title="Yangi diller: agent qo'shib, &quot;Diller&quot; belgisini qo'ying">+ Diller qo'shish</RouterLink> -->
        <button v-if="boshqaradi" class="pl-btn pl-btn--p" @click="formaOch()">+ Yangi diller</button>
      </div>
    </div>

    <div class="pl-kpi">
      <div class="pl-k"><small>Dillerlar</small><b>{{ jami.soni || 0 }}</b><em>ta</em></div>
      <div class="pl-k" :class="{ 'pl-k--warn': jami.qarz > 0 }"><small>Jami qarzi</small><b>{{ fmt(jami.qarz) }}</b><em>so'm · kompaniyaga to'lashi kerak</em></div>
      <div class="pl-k"><small>Dillerlar omborida</small><b>{{ fmt(omborJami) }}</b><em>so'm · olgan narxida{{ sahifalar > 1 ? ' (shu sahifa)' : '' }}</em></div>
    </div>

    <div class="pl-fil">
      <input v-model="qidiruv" maxlength="100" placeholder="Diller qidirish…" style="min-width:220px" @keydown.enter="qd.darhol()"/>
      <Tanlov ikon="hudud" v-model="f.territoriya_id" @change="qd.filtr()"><option value="">Barcha viloyatlar</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov>
    </div>
    <p v-if="xato" class="pl-err">{{ xato }}</p>

    <div class="pl-card">
      <table class="pl-tbl">
        <thead><tr><th>Diller</th><th>Viloyat</th><th class="r">Qarzi</th><th class="r">Omboridagi tovar</th><th class="r">Mijozlari</th><th>Oxirgi berish</th><th>Holat</th><th v-if="boshqaradi"></th></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" class="bos" @click="router.push(`/dillerlar/${r.id}`)">
            <td><b>{{ r.fullname }}</b></td>
            <td>{{ r.territoriya?.nomi || '—' }}</td>
            <td class="r m" :class="{ 'pl-neg': r.qarz > 0 }">{{ fmt(r.qarz) }}</td>
            <td class="r m">{{ fmt(r.ombor_summa) }}</td>
            <td class="r">{{ r.mijozlar_soni }}</td>
            <td>{{ sana(r.oxirgi_berish_sana) }}</td>
            <td><span class="pl-bg" :class="r.faol ? 'pl-bg--ok' : ''">{{ r.faol ? 'Faol' : 'Faolsiz' }}</span></td>
            <td v-if="boshqaradi" class="r dl-amal" @click.stop>
              <button class="pl-link" @click="formaOch(r)">Tahrirlash</button>
              <button class="pl-link" @click="faolAlmash(r)">{{ r.faol ? 'Faolsiz qilish' : 'Faollashtirish' }}</button>
              <button class="pl-link dl-x" @click="ochir(r)">O'chirish</button>
            </td>
          </tr>
        </tbody>
        <tfoot v-if="rows.length"><tr><td colspan="2">Jami: {{ jami.soni }} ta diller</td><td class="r m">{{ fmt(jami.qarz) }}</td><td :colspan="boshqaradi ? 5 : 4"></td></tr></tfoot>
      </table>
      <div v-if="!rows.length && !yuklanmoqda && !xato" class="pl-bosh"><b>{{ qidiruv || f.territoriya_id ? 'Diller topilmadi' : "Hali diller yo'q" }}</b>{{ boshqaradi ? 'Yuqoridagi "+ Yangi diller" tugmasi bilan qo\'shing.' : '' }}</div>
      <Skelet v-if="yuklanmoqda && !rows.length"/>
    </div>
    <div v-if="sahifalar > 1" class="pl-sah">
      <button class="pl-btn sm" :disabled="sahifa <= 1" @click="sahifa--; qd.qayta()">‹ Oldingi</button><span>{{ sahifa }} / {{ sahifalar }}</span><button class="pl-btn sm" :disabled="sahifa >= sahifalar" @click="sahifa++; qd.qayta()">Keyingi ›</button>
    </div>
    <DillerForma :ochiq="forma.ochiq" :diller="forma.diller" :viloyatlar="viloyatlar" @yop="forma.ochiq = false" @saqlandi="saqlandi"/>
  </div>
</template>

<style scoped>
.dl-amal { white-space:nowrap; }
.dl-amal .pl-link { border:none; background:none; padding:0; margin-left:12px; font:inherit; font-size:12.5px; cursor:pointer; }
.dl-amal .dl-x { color:#dc2626; }
</style>
