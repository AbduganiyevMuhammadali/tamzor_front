<script setup>
/* Oylik (KPI) sozlamalari — GET/PATCH /oylik/sozlama. Ikki bo'lim: Agent va Supervayzer.
   O'zgartirish faqat Admin (backend auth('Admin')); boshqalar uchun faqat ko'rish.
   Tekshiruv backend qoidalari bilan aynan bir xil (kpiOylik.utils.js sozlamaYoz / pogonaTekshir);
   PATCH ga faqat o'zgargan maydonlar yuboriladi. Sozlama faqat ochiq oylarga ta'sir qiladi. */
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { oylikApi } from '@/api/api'
import { xabarBer } from '@/composables/useToast'
import NumberInput from '@/components/NumberInput.vue'

const props = defineProps({
  adminmi: { type: Boolean, default: false },
  yopiq: { type: Boolean, default: false },
  oyNomi: { type: String, default: '' },
})
const emit = defineEmits(['yop', 'saqlandi'])

const MAYDON = {
  agent: [
    { k: 'kunlik_xarajat', nom: 'Kunlik xarajat', tur: 'pul', izoh: "Har ishlagan kun uchun, so'm" },
    { k: 'max_kun', nom: 'Ish kunlari, ko\'pi bilan', tur: 'kun', izoh: "Dushanba–shanba, oyiga (1–31)" },
    { k: 'yakshanba', nom: 'Yakshanba ishlasa', tur: 'bool', izoh: '+1 kunlik xarajat (maksimumdan tashqari)' },
    { k: 'doimiy_foiz', nom: 'Doimiy foiz', tur: 'foiz', izoh: 'Sof savdodan, %' },
    { k: 'plan_pogona', nom: "Plan bonusi pog'onalari", tur: 'pogona', izoh: 'Plan bajarilishi shu foizga yetsa — sof savdodan shu bonus foizi (eng yuqori yetgan pog\'ona)' },
    { k: 'akb_summa', nom: "AKB — har do'kon uchun", tur: 'pul', izoh: "Oyda kamida 1 marta xarid qilgan har do'kon, so'm" },
    { k: 'tashrif_foiz', nom: 'AKB sharti: tashrif', tur: 'foiz', izoh: 'Marshrut rejasi kamida shu foizga bajarilsa, %' },
    { k: 'qarz_bonus', nom: 'Qarz bonusi', tur: 'pul', izoh: "Oy oxirida mijozlar qarzi agent limitidan oshmasa, so'm" },
  ],
  super: [
    { k: 'fiksa', nom: 'Fiksa', tur: 'pul', izoh: "Belgilangan oylik, so'm" },
    { k: 'yangi_dokon', nom: "Yangi do'kon uchun", tur: 'pul', izoh: "Shu oyda qo'shilib, shu oyda xarid qilgan har do'kon, so'm" },
    { k: 'plan_pogona', nom: "Sotuv bonusi pog'onalari", tur: 'pogona', izoh: "Jamoa (o'zi bilan) plan bajarilishi shu foizga yetsa — jamoa savdosidan shu foiz" },
    { k: 'qarz_bonus', nom: 'Qarz bonusi — har agent uchun', tur: 'pul', izoh: "Jamoadagi limitdan oshmagan har agent uchun, so'm" },
  ],
}
const BOLIM_NOM = { agent: 'Agent', super: 'Supervayzer' }

const yuklanmoqda = ref(true), band = ref(false)
const asl = ref(null)                      // serverdagi sozlama
const f = reactive({ agent: {}, super: {} })
const xatolar = reactive({})               // 'agent.doimiy_foiz' → matn
const umumiyXato = ref('')
const bolim = ref('agent')
const tahrir = computed(() => props.adminmi)

function toldir(s) {
  for (const b of Object.keys(MAYDON)) {
    f[b] = {}
    for (const m of MAYDON[b]) {
      const v = s?.[b]?.[m.k]
      f[b][m.k] = m.tur === 'pogona' ? (Array.isArray(v) ? v.map(p => ({ dan: p.dan, foiz: p.foiz })) : []) : v
    }
  }
}
onMounted(async () => {
  try { asl.value = await oylikApi.sozlama(); toldir(asl.value) }
  catch (e) { if (e?.message !== 'session_expired') xabarBer(e?.message || 'Sozlama yuklanmadi', 'xato'); emit('yop') }
  finally { yuklanmoqda.value = false }
})

/* ── Tekshiruv (backend bilan bir xil) ── */
const son = (v) => (v === '' || v === null || v === undefined ? NaN : Number(v))
function pogonaTekshir(p) {
  if (!Array.isArray(p) || !p.length || p.length > 6) return "1–6 ta pog'ona bo'lsin"
  const t = p.map(x => ({ dan: son(x.dan), foiz: son(x.foiz) }))
  for (const x of t) {
    if (!(x.dan > 0 && x.dan <= 1000)) return "«dan» 0 dan katta, 1000 gacha bo'lsin"
    if (!(x.foiz >= 0 && x.foiz <= 100)) return "«foiz» 0–100 oralig'ida bo'lsin"
  }
  if (new Set(t.map(x => x.dan)).size !== t.length) return "«dan» qiymatlari takrorlanmasin"
  return ''
}
function maydonTekshir(m, v) {
  if (m.tur === 'pogona') return pogonaTekshir(v)
  if (m.tur === 'bool') return typeof v === 'boolean' ? '' : "true/false bo'lsin"
  const x = son(v)
  if (!Number.isFinite(x) || x < 0) return "Manfiy bo'lmagan son kiriting"
  if (/foiz$/.test(m.k) && x > 100) return "100 dan oshmasin"
  if (m.k === 'max_kun' && (x < 1 || x > 31 || !Number.isInteger(x))) return "1–31 butun son bo'lsin"
  return ''
}
const normPog = (p) => [...p].map(x => ({ dan: son(x.dan), foiz: son(x.foiz) })).sort((a, b) => a.dan - b.dan)
function ozgarganmi(m, v, eski) {
  if (m.tur === 'pogona') return JSON.stringify(normPog(v)) !== JSON.stringify(normPog(eski || []))
  if (m.tur === 'bool') return v !== eski
  return son(v) !== Number(eski)
}

async function saqla() {
  if (band.value || !tahrir.value) return
  Object.keys(xatolar).forEach(k => delete xatolar[k]); umumiyXato.value = ''
  const body = {}
  let birinchiXato = null
  for (const b of Object.keys(MAYDON)) {
    for (const m of MAYDON[b]) {
      const v = f[b][m.k]
      if (!ozgarganmi(m, v, asl.value?.[b]?.[m.k])) continue
      const x = maydonTekshir(m, v)
      if (x) { xatolar[`${b}.${m.k}`] = x; if (!birinchiXato) birinchiXato = b; continue }
      if (!body[b]) body[b] = {}
      body[b][m.k] = m.tur === 'pogona' ? normPog(v) : m.tur === 'bool' ? v : son(v)
    }
  }
  if (birinchiXato) { bolim.value = birinchiXato; umumiyXato.value = 'Belgilangan maydonlarni tuzating'; return }
  if (!Object.keys(body).length) { xabarBer("O'zgarish yo'q", 'info'); emit('yop'); return }
  band.value = true
  try {
    asl.value = await oylikApi.sozlamaYoz(body)
    toldir(asl.value)
    xabarBer('Oylik sozlamalari saqlandi — ochiq oylar qayta hisoblanadi', 'ok')
    emit('saqlandi')
  } catch (e) {
    if (e?.message !== 'session_expired') { umumiyXato.value = e?.message || 'Saqlanmadi'; xabarBer(umumiyXato.value, 'xato') }
  } finally { band.value = false }
}

const pogQosh = (b, k) => { const p = f[b][k]; if (p.length >= 6) return; const max = p.reduce((s, x) => Math.max(s, Number(x.dan) || 0), 0); p.push({ dan: Math.min(1000, max ? max + 10 : 100), foiz: '' }) }
const pogOchir = (b, k, i) => { f[b][k].splice(i, 1) }

const esc = (e) => { if (e.key === 'Escape' && !band.value) emit('yop') }
onMounted(() => window.addEventListener('keydown', esc))
onBeforeUnmount(() => window.removeEventListener('keydown', esc))
</script>

<template>
  <Teleport to="body">
    <div class="pl-ov" @click.self="!band && emit('yop')">
      <div class="pl-m pl-m--keng os">
        <div class="pl-m-hd">
          <div>
            <h3>Oylik sozlamalari</h3>
            <p>Stavkalar, foizlar va pog'onalar. O'zgarish faqat ochiq (yopilmagan) oylarga ta'sir qiladi.</p>
          </div>
          <button class="pl-m-x" @click="emit('yop')" :disabled="band" aria-label="Yopish">×</button>
        </div>

        <div class="pl-m-bd">
          <Skelet v-if="yuklanmoqda" tur="qator" :qator="6"/>
          <template v-else>
            <p v-if="!tahrir" class="os-not">Faqat ko'rish — sozlamani Admin o'zgartiradi.</p>
            <p v-if="yopiq" class="os-not os-not--ogoh">{{ oyNomi }} yopilgan: u yopilgan paytdagi sozlama bilan qotgan, bu o'zgarishlar unga ta'sir qilmaydi.</p>

            <div class="pl-seg os-seg">
              <button v-for="(n, b) in BOLIM_NOM" :key="b" type="button" :class="{ on: bolim === b }" @click="bolim = b">
                {{ n }}<i v-if="Object.keys(xatolar).some(k => k.startsWith(b + '.'))" class="os-nuqta"/>
              </button>
            </div>

            <div class="os-grid">
              <div v-for="m in MAYDON[bolim]" :key="bolim + m.k" class="os-r" :class="{ 'os-r--keng': m.tur === 'pogona', xato: xatolar[bolim + '.' + m.k] }">
                <div class="os-l"><b>{{ m.nom }}</b><small v-if="m.izoh">{{ m.izoh }}</small></div>

                <div v-if="m.tur === 'pul'" class="os-v"><NumberInput v-model="f[bolim][m.k]" :bosh="null" :disabled="!tahrir" css-class="os-inp"/><span class="os-bir">so'm</span></div>
                <div v-else-if="m.tur === 'foiz'" class="os-v"><input v-model.number="f[bolim][m.k]" type="number" min="0" max="100" step="0.1" :disabled="!tahrir" class="os-inp"/><span class="os-bir">%</span></div>
                <div v-else-if="m.tur === 'kun'" class="os-v"><input v-model.number="f[bolim][m.k]" type="number" min="1" max="31" step="1" :disabled="!tahrir" class="os-inp"/><span class="os-bir">kun</span></div>
                <label v-else-if="m.tur === 'bool'" class="os-chk"><input type="checkbox" v-model="f[bolim][m.k]" :disabled="!tahrir"/> {{ f[bolim][m.k] ? 'Hisoblanadi' : 'Hisoblanmaydi' }}</label>

                <div v-else class="os-pog">
                  <div class="os-pog-h"><span>Plan bajarilishi, % dan</span><span>Bonus, %</span><span/></div>
                  <div v-for="(p, i) in f[bolim][m.k]" :key="i" class="os-pog-r">
                    <div class="os-v"><input v-model.number="p.dan" type="number" min="1" max="1000" step="1" :disabled="!tahrir" class="os-inp"/><span class="os-bir">%</span></div>
                    <div class="os-v"><input v-model.number="p.foiz" type="number" min="0" max="100" step="0.1" :disabled="!tahrir" class="os-inp"/><span class="os-bir">%</span></div>
                    <button v-if="tahrir" type="button" class="pl-btn sm pl-btn--x" :disabled="f[bolim][m.k].length <= 1" @click="pogOchir(bolim, m.k, i)" title="Pog'onani o'chirish"><Ikon n="ochir" :o="14"/></button>
                    <span v-else/>
                  </div>
                  <button v-if="tahrir && f[bolim][m.k].length < 6" type="button" class="pl-link os-pog-q" @click="pogQosh(bolim, m.k)">+ Pog'ona qo'shish</button>
                </div>

                <small v-if="xatolar[bolim + '.' + m.k]" class="os-xato">{{ xatolar[bolim + '.' + m.k] }}</small>
              </div>
            </div>
            <p v-if="umumiyXato" class="pl-err">{{ umumiyXato }}</p>
          </template>
        </div>

        <div class="pl-m-ft">
          <button class="pl-btn" @click="emit('yop')" :disabled="band">{{ tahrir ? 'Bekor qilish' : 'Yopish' }}</button>
          <button v-if="tahrir" class="pl-btn pl-btn--p" :disabled="band || yuklanmoqda" @click="saqla">{{ band ? 'Saqlanmoqda…' : 'Saqlash' }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.os { max-width:720px; }
.os-not { margin:0; padding:8px 12px; border-radius:10px; background:var(--hov); color:var(--ink2); font-size:12.5px; }
.os-not--ogoh { background:rgba(245,158,11,.12); color:#b45309; }
.os-seg { align-self:flex-start; }
.os-seg button { position:relative; }
.os-nuqta { position:absolute; top:4px; right:4px; width:6px; height:6px; border-radius:50%; background:#dc2626; }
.os-grid { display:flex; flex-direction:column; border:1.5px solid var(--line); border-radius:12px; overflow:hidden; }
.os-r { display:grid; grid-template-columns:1fr 220px; gap:6px 14px; align-items:center; padding:11px 14px; border-bottom:1px solid var(--line); }
.os-r:last-child { border-bottom:0; }
.os-r--keng { grid-template-columns:1fr; }
.os-r.xato { background:rgba(239,68,68,.06); }
.os-l b { display:block; font-size:13px; font-weight:700; }
.os-l small { display:block; font-size:11.5px; color:var(--mut); margin-top:2px; line-height:1.35; }
.os-v { display:flex; align-items:center; gap:6px; }
.os-v :deep(.os-inp), .os-inp { flex:1; min-width:0; height:34px; padding:0 10px; border:1.5px solid var(--line); border-radius:9px; font-size:13px; background:var(--surface); color:var(--ink); outline:none; font-family:inherit; text-align:right; font-variant-numeric:tabular-nums; }
.os-v :deep(.os-inp:focus), .os-inp:focus { border-color:var(--acc); }
.os-v :deep(.os-inp:disabled), .os-inp:disabled { background:var(--hov); color:var(--ink2); cursor:not-allowed; }
.os-bir { font-size:12px; color:var(--mut); min-width:26px; }
.os-chk { display:inline-flex; align-items:center; gap:8px; font-size:13px; cursor:pointer; }
.os-chk input { accent-color:var(--acc); }
.os-pog { display:flex; flex-direction:column; gap:6px; max-width:460px; }
.os-pog-h, .os-pog-r { display:grid; grid-template-columns:1fr 1fr 36px; gap:10px; align-items:center; }
.os-pog-h span { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:.3px; color:var(--mut); }
.os-pog-q { align-self:flex-start; font-size:12.5px; }
.os-xato { grid-column:1 / -1; color:#dc2626; font-size:12px; font-weight:600; }
@media (max-width:640px) { .os-r { grid-template-columns:1fr; } }
</style>
