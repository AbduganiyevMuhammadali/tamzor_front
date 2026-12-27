<script setup>
/* Oylik (KPI) — bitta agent yoki supervayzerning batafsil kartasi: har qism formula ko'rinishida (raqamlar backenddan,
   bu yerda qayta hisoblanmaydi), qo'shimcha summalar ro'yxati va qo'shish formasi (moliya:approve, oy ochiq bo'lsa).
   Qo'shish/o'chirishdan keyin ota sahifa GET /oylik ni qayta yuklaydi (emit 'yangilandi'). */
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { oylikApi } from '@/api/api'
import { xabarBer } from '@/composables/useToast'
import { tasdiqla } from '@/composables/useTasdiq'
import NumberInput from '@/components/NumberInput.vue'
import { fmtMiqdor } from '@/pages/dashboard/format'
import { fmtSum, foiz1, foizS, sababMatn, qarzManba, vaqt } from './oylikYordam'

const props = defineProps({
  natija: { type: Object, required: true },
  oy: { type: String, required: true },
  oyNomi: { type: String, default: '' },
  yopiq: { type: Boolean, default: false },
  joriy: { type: Boolean, default: false },
  sozlama: { type: Object, default: null },
  tasdiqlaydi: { type: Boolean, default: false },
})
const emit = defineEmits(['yop', 'yangilandi'])

const x = computed(() => props.natija)
const superMi = computed(() => x.value.rol === 'super')
const tahrir = computed(() => props.tasdiqlaydi && !props.yopiq)
const SA = computed(() => props.sozlama?.agent || {})
const SS = computed(() => props.sozlama?.super || {})

/* ── Agent formulalari ── */
const xarajat = computed(() => {
  const v = x.value.xarajat
  const yaksh = SA.value.yakshanba === false ? "yakshanba hisoblanmaydi" : `yakshanba ${v.yakshanbalar}`
  return { f: `${v.hisoblangan_kunlar} kun × ${fmtSum(v.kunlik)} = ${fmtSum(v.summa)}`,
    s: `Ish kunlari ${v.ish_kunlari}${SA.value.max_kun ? ` (maks. ${SA.value.max_kun})` : ''} + ${yaksh}. Ishlagan kun — kamida 1 tashrif yoki sotuv bo'lgan kun` }
})
const doimiy = computed(() => ({ f: `${fmtSum(x.value.savdo.summa)} × ${foizS(x.value.doimiy.foiz)} = ${fmtSum(x.value.doimiy.summa)}`, s: 'Sof savdo (skidka va vozvrat ayirilgan)' }))
const planB = computed(() => {
  const s = x.value.savdo, b = x.value.plan_bonus
  if (!(s.plan > 0)) return { f: "Plan belgilanmagan → 0", s: 'Agent kartasida oylik plan kiritilmagan', kul: true }
  const pog = SA.value.plan_pogona || []
  const min = pog.length ? Math.min(...pog.map(p => Number(p.dan))) : null
  if (!(b.summa > 0)) return { f: `Plan ${foiz1(s.plan_foiz)} → 0`, s: `${fmtSum(s.summa)} / plan ${fmtSum(s.plan)}${min !== null ? ` · eng quyi pog'ona ${min}%` : ''}`, kul: true }
  return { f: `Plan ${foiz1(s.plan_foiz)} → ${foizS(b.foiz)} = ${fmtSum(b.summa)}`, s: `${fmtSum(s.summa)} × ${foizS(b.foiz)} · plan ${fmtSum(s.plan)}` }
})
const akb = computed(() => {
  const a = x.value.akb
  const tashrif = `Tashrif: ${a.tashrif_bajarilgan} / ${a.tashrif_reja} reja`
  if (a.sabab === 'marshrut_reja_yoq') return { f: `AKB ${a.soni} — marshrut rejasi yo'q → 0`, s: sababMatn(a.sabab), kul: true }
  if (a.sabab) return { f: `AKB ${a.soni} — tashrif ${foiz1(a.tashrif_foiz)} < ${a.shart_foiz}% → 0`, s: tashrif, kul: true }
  return { f: `AKB ${a.soni} × ${fmtSum(a.birlik)} (tashrif ${foiz1(a.tashrif_foiz)} ≥ ${a.shart_foiz}%) = ${fmtSum(a.summa)}`, s: `${tashrif} · AKB — oyda kamida 1 marta xarid qilgan do'konlar` }
})
const qarz = computed(() => {
  const q = x.value.qarz
  const m = qarzManba(q)
  if (q.sabab === 'qarz_malumoti_yoq') return { f: "Qarz ma'lumoti yo'q → 0", s: m, kul: true }
  if (q.sabab === 'limit_belgilanmagan') return { f: `Qarz ${fmtSum(q.qarz)} — limit belgilanmagan → 0`, s: 'Agent kartasida kredit limitini kiriting', kul: true }
  if (q.sabab) return { f: `Qarz ${fmtSum(q.qarz)} > limit ${fmtSum(q.limit)} → 0`, s: m, kul: true }
  return { f: `Qarz ${fmtSum(q.qarz)} ≤ limit ${fmtSum(q.limit)} → ${fmtSum(q.summa)}`, s: m }
})
const qarzOgoh = computed(() => !superMi.value && x.value.qarz?.manba === 'surat_oxirgi_emas')

/* ── Supervayzer formulalari ── */
const sotuvB = computed(() => {
  const s = x.value.savdo, b = x.value.sotuv_bonus
  const sub = `O'zi ${fmtSum(s.ozi)} + jamoa ${fmtSum(s.jamoa)} · plan ${s.plan > 0 ? fmtSum(s.plan) : '—'}`
  if (!(s.plan > 0)) return { f: 'Jamoa plani belgilanmagan → 0', s: sub, kul: true }
  if (!(b.summa > 0)) return { f: `Plan ${foiz1(s.plan_foiz)} → 0`, s: sub, kul: true }
  return { f: `${fmtSum(s.summa)} × ${foizS(b.foiz)} (plan ${foiz1(s.plan_foiz)}) = ${fmtSum(b.summa)}`, s: sub }
})
const yangiD = computed(() => { const y = x.value.yangi_dokon; return { f: `${y.soni} × ${fmtSum(y.birlik)} = ${fmtSum(y.summa)}`, s: "Shu oyda qo'shilgan va shu oyda xarid qilgan do'konlar (jamoa va o'zi)", kul: !(y.summa > 0) } })
const qarzS = computed(() => { const q = x.value.qarz; return { f: `${q.limitdan_oshmagan} / ${q.agentlar_soni} agent × ${fmtSum(q.birlik)} = ${fmtSum(q.summa)}`, s: 'Jamoadagi har bir limitdan oshmagan agent uchun', kul: !(q.summa > 0) } })

/* Jami — tarkibi (backend jami ko'rsatiladi) */
const tarkib = computed(() => {
  const v = x.value
  return superMi.value
    ? [['Fiksa', v.fiksa], ['Yangi do\'kon', v.yangi_dokon.summa], ['Sotuv bonusi', v.sotuv_bonus.summa], ['Qarz bonusi', v.qarz.summa], ['Qo\'shimcha', v.qoshimcha.summa]]
    : [['Xarajat', v.xarajat.summa], ['Doimiy', v.doimiy.summa], ['Plan bonusi', v.plan_bonus.summa], ['AKB', v.akb.summa], ['Qarz bonusi', v.qarz.summa], ['Qo\'shimcha', v.qoshimcha.summa]]
})

/* ── Qo'shimcha summa ── */
const summa = ref(null), izoh = ref(''), band = ref(false), formaXato = ref('')
function xato(e) { if (e?.message !== 'session_expired') xabarBer(e?.message || 'Xatolik', 'xato') }
async function qosh() {
  if (band.value) return
  formaXato.value = ''
  const s = Number(summa.value), iz = izoh.value.trim()
  if (!Number.isFinite(s) || s <= 0) { formaXato.value = "Summa 0 dan katta bo'lsin"; return }
  if (!iz) { formaXato.value = 'Izoh majburiy — nima uchun qo\'shilayotganini yozing'; return }
  if (iz.length > 500) { formaXato.value = 'Izoh 500 belgidan oshmasin'; return }
  band.value = true
  try {
    await oylikApi.qoshimchaQosh({ oy: props.oy, agent_id: x.value.agent_id, summa: s, izoh: iz })
    xabarBer(`${x.value.fullname}: ${fmtSum(s)} so'm qo'shildi`, 'ok')
    summa.value = null; izoh.value = ''
    emit('yangilandi')
  } catch (e) { xato(e) } finally { band.value = false }
}
async function ochir(q) {
  if (band.value) return
  const ok = await tasdiqla({ sarlavha: "Qo'shimcha summani o'chirish", tur: 'xavf', ha: "O'chirish",
    matn: `${fmtSum(q.summa)} so'm — «${q.izoh}». ${x.value.fullname} oyligidan ayiriladi.` })
  if (!ok) return
  band.value = true
  try {
    await oylikApi.qoshimchaOchir(q.id)
    xabarBer("Qo'shimcha summa o'chirildi", 'ok')
    emit('yangilandi')
  } catch (e) { xato(e) } finally { band.value = false }
}

const esc = (e) => { if (e.key === 'Escape') emit('yop') }
onMounted(() => window.addEventListener('keydown', esc))
onBeforeUnmount(() => window.removeEventListener('keydown', esc))
</script>

<template>
  <Teleport to="body">
    <div class="pl-ov" @click.self="emit('yop')">
      <div class="pl-m pl-m--keng ok">
        <div class="pl-m-hd">
          <div>
            <h3>{{ x.fullname }} <span v-if="!x.faol" class="pl-bg ok-nofaol">nofaol</span></h3>
            <p>{{ superMi ? 'Supervayzer' : 'Agent' }} · {{ oyNomi }}<template v-if="!superMi && x.super_agent_nomi"> · supervayzer: {{ x.super_agent_nomi }}</template>
              <template v-if="yopiq"> · oy yopilgan</template><template v-else-if="joriy"> · oy tugamagan, raqamlar o'zgarib turadi</template></p>
          </div>
          <button class="pl-m-x" @click="emit('yop')" aria-label="Yopish">×</button>
        </div>

        <div class="pl-m-bd">
          <!-- Savdo ma'lumoti -->
          <dl class="pl-kv ok-kv" v-if="!superMi">
            <dt>Sof savdo</dt><dd>{{ fmtSum(x.savdo.summa) }} so'm</dd>
            <dt>Plan</dt><dd>{{ x.savdo.plan > 0 ? fmtSum(x.savdo.plan) + " so'm · " + foiz1(x.savdo.plan_foiz) : 'belgilanmagan' }}</dd>
            <dt>Cheklar</dt><dd>{{ x.savdo.cheklar }}</dd>
            <dt>Sotilgan</dt><dd>{{ fmtMiqdor(x.savdo.kg) }} kg<template v-if="x.savdo.dona"> · {{ fmtMiqdor(x.savdo.dona) }} dona</template></dd>
          </dl>
          <dl class="pl-kv ok-kv" v-else>
            <dt>Oylik savdo</dt><dd>{{ fmtSum(x.savdo.summa) }} so'm</dd>
            <dt>O'zi + jamoa</dt><dd>{{ fmtSum(x.savdo.ozi) }} + {{ fmtSum(x.savdo.jamoa) }}</dd>
            <dt>Plan</dt><dd>{{ x.savdo.plan > 0 ? fmtSum(x.savdo.plan) + " so'm · " + foiz1(x.savdo.plan_foiz) : 'belgilanmagan' }}</dd>
            <dt>Jamoa</dt><dd>{{ x.jamoa.length }} agent</dd>
          </dl>

          <!-- Formulalar -->
          <div class="ok-f">
            <template v-if="!superMi">
              <div class="ok-q"><span>Xarajat</span><div>{{ xarajat.f }}<small>{{ xarajat.s }}</small></div><b>{{ fmtSum(x.xarajat.summa) }}</b></div>
              <div class="ok-q"><span>Doimiy</span><div>{{ doimiy.f }}<small>{{ doimiy.s }}</small></div><b>{{ fmtSum(x.doimiy.summa) }}</b></div>
              <div class="ok-q" :class="{ kul: planB.kul }"><span>Plan bonusi</span><div>{{ planB.f }}<small>{{ planB.s }}</small></div><b>{{ fmtSum(x.plan_bonus.summa) }}</b></div>
              <div class="ok-q" :class="{ kul: akb.kul }"><span>AKB</span><div>{{ akb.f }}<small>{{ akb.s }}</small></div><b>{{ fmtSum(x.akb.summa) }}</b></div>
              <div class="ok-q" :class="{ kul: qarz.kul }"><span>Qarz bonusi</span><div>{{ qarz.f }}<small>{{ qarz.s }}</small></div><b>{{ fmtSum(x.qarz.summa) }}</b></div>
            </template>
            <template v-else>
              <div class="ok-q"><span>Fiksa</span><div>Belgilangan oylik<small>Sozlamadagi fiksa summasi</small></div><b>{{ fmtSum(x.fiksa) }}</b></div>
              <div class="ok-q" :class="{ kul: yangiD.kul }"><span>Yangi do'kon</span><div>{{ yangiD.f }}<small>{{ yangiD.s }}</small></div><b>{{ fmtSum(x.yangi_dokon.summa) }}</b></div>
              <div class="ok-q" :class="{ kul: sotuvB.kul }"><span>Sotuv bonusi</span><div>{{ sotuvB.f }}<small>{{ sotuvB.s }}</small></div><b>{{ fmtSum(x.sotuv_bonus.summa) }}</b></div>
              <div class="ok-q" :class="{ kul: qarzS.kul }"><span>Qarz bonusi</span><div>{{ qarzS.f }}<small>{{ qarzS.s }}</small></div><b>{{ fmtSum(x.qarz.summa) }}</b></div>
            </template>
            <div class="ok-q" :class="{ kul: !(x.qoshimcha.summa > 0) }"><span>Qo'shimcha</span><div>{{ x.qoshimcha.royxat?.length ? x.qoshimcha.royxat.length + ' ta yozuv (pastda)' : "Yo'q" }}</div><b>{{ fmtSum(x.qoshimcha.summa) }}</b></div>
            <div class="ok-q ok-jami"><span>Jami</span><div>{{ tarkib.filter(t => Number(t[1])).map(t => t[0]).join(' + ') || '—' }}</div><b>{{ fmtSum(x.jami) }}</b></div>
          </div>

          <p v-if="qarzOgoh" class="ok-ogoh"><Ikon n="ogoh" :o="14"/> {{ qarzManba(x.qarz) }}. Oyning oxirgi kuni qarz surati yozilmagan — bonus shu sanadagi qarz bo'yicha.</p>

          <!-- Supervayzer: jamoa va qarz holati -->
          <div v-if="superMi" class="ok-blok">
            <div class="ok-h">Jamoa va qarz holati</div>
            <table v-if="x.qarz.agentlar?.length" class="pl-tbl ok-tbl">
              <thead><tr><th>Agent</th><th class="r">Oy oxiri qarzi</th><th class="r">Limit</th><th>Holat</th></tr></thead>
              <tbody>
                <tr v-for="a in x.qarz.agentlar" :key="a.agent_id">
                  <td>{{ a.fullname }}</td>
                  <td class="r m">{{ a.qarz === null ? '—' : fmtSum(a.qarz) }}</td>
                  <td class="r m">{{ a.limit > 0 ? fmtSum(a.limit) : 'belgilanmagan' }}</td>
                  <td><span class="pl-bg" :class="a.shart_bajarildi ? 'pl-bg--ok' : 'pl-bg--rad'">{{ a.shart_bajarildi ? 'Limitdan oshmagan' : sababMatn(a.sabab) }}</span></td>
                </tr>
              </tbody>
            </table>
            <p v-else class="pl-mut ok-kichik">Jamoaga agent biriktirilmagan. Agentlar bo'limida agent kartasida supervayzerini tanlang.</p>
          </div>

          <!-- Qo'shimcha summalar -->
          <div class="ok-blok">
            <div class="ok-h">Qo'shimcha summalar <small>masalan, boshqa hududga borgandagi yo'l xarajati</small></div>
            <div v-if="x.qoshimcha.royxat?.length" class="ok-qosh">
              <div v-for="q in x.qoshimcha.royxat" :key="q.id" class="ok-qosh-r">
                <div><b>{{ fmtSum(q.summa) }} so'm</b> — {{ q.izoh }}<small>{{ q.kiritgan_nomi || '—' }} · {{ vaqt(q.createdAt) }}</small></div>
                <button v-if="tahrir" class="pl-btn sm pl-btn--x" :disabled="band" @click="ochir(q)" title="O'chirish"><Ikon n="ochir" :o="14"/></button>
              </div>
            </div>
            <p v-else class="pl-mut ok-kichik">Bu oyda qo'shimcha summa yo'q.</p>

            <div v-if="tahrir" class="ok-forma">
              <label class="pl-f ok-summa"><span>Summa (so'm) <i>*</i></span><NumberInput v-model="summa" :bosh="null" placeholder="250 000" @keydown.enter="qosh"/></label>
              <label class="pl-f ok-izoh"><span>Izoh <i>*</i></span><input v-model="izoh" maxlength="500" placeholder="Nima uchun: Qashqadaryoga borgandagi gaz xarajati" @keydown.enter="qosh"/></label>
              <button class="pl-btn pl-btn--p" :disabled="band" @click="qosh">Qo'shish</button>
              <p v-if="formaXato" class="pl-err ok-xato">{{ formaXato }}</p>
            </div>
            <p v-else-if="yopiq && tasdiqlaydi" class="pl-mut ok-kichik">Oy yopilgan — qo'shimcha summa qo'shish yoki o'chirish uchun avval oyni oching.</p>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.ok { max-width:780px; }
.ok-nofaol { font-size:10.5px; padding:1px 7px; vertical-align:2px; margin-left:4px; }
.ok-kv { grid-template-columns:auto 1fr auto 1fr; }
.ok-f { display:flex; flex-direction:column; border:1.5px solid var(--line); border-radius:12px; overflow:hidden; }
.ok-q { display:grid; grid-template-columns:120px 1fr auto; gap:12px; align-items:baseline; padding:10px 14px; border-bottom:1px solid var(--line); font-size:13px; }
.ok-q:last-child { border-bottom:0; }
.ok-q > span { font-weight:700; color:var(--ink2); }
.ok-q > div { font-variant-numeric:tabular-nums; color:var(--ink); }
.ok-q small { display:block; font-size:11.5px; color:var(--mut); margin-top:2px; }
.ok-q > b { font-variant-numeric:tabular-nums; font-weight:800; white-space:nowrap; }
.ok-q.kul > div, .ok-q.kul > b, .ok-q.kul > span { color:var(--sub); }
.ok-jami { background:var(--acc-soft); }
.ok-jami > b { color:var(--acc-ink); font-size:15px; }
.ok-ogoh { margin:0; display:flex; gap:7px; align-items:flex-start; padding:9px 12px; border-radius:10px; background:rgba(245,158,11,.12); color:#b45309; font-size:12.5px; }
.ok-blok { display:flex; flex-direction:column; gap:8px; }
.ok-h { font-size:13.5px; font-weight:800; }
.ok-h small { font-weight:500; font-size:12px; color:var(--mut); margin-left:6px; }
.ok-tbl { border:1.5px solid var(--line); border-radius:12px; }
.ok-kichik { margin:0; font-size:12.5px; }
.ok-qosh { display:flex; flex-direction:column; gap:6px; }
.ok-qosh-r { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:8px 12px; border-radius:10px; background:var(--hov); font-size:13px; }
.ok-qosh-r small { display:block; font-size:11.5px; color:var(--mut); margin-top:2px; }
.ok-forma { display:grid; grid-template-columns:170px 1fr auto; gap:10px; align-items:end; padding-top:4px; }
.ok-forma :deep(input) { height:36px; padding:0 10px; border:1.5px solid var(--line); border-radius:9px; font-size:13px; background:var(--surface); color:var(--ink); outline:none; font-family:inherit; width:100%; box-sizing:border-box; }
.ok-forma :deep(input:focus) { border-color:var(--acc); }
.ok-xato { grid-column:1 / -1; }
@media (max-width:700px) {
  .ok-kv { grid-template-columns:auto 1fr; }
  .ok-q { grid-template-columns:1fr auto; } .ok-q > span { grid-column:1 / -1; }
  .ok-forma { grid-template-columns:1fr; }
}
</style>
