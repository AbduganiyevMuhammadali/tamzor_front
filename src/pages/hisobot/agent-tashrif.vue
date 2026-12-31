<script setup lang="ts">
/* AGENT TASHRIFLARI — har agent har kuni nechta do'konga bordi va har birida savdo bo'ldimi.
   Do'kon bir kunda bitta sanaladi: check-in, sotuv yoki "sotilmadi" sababi — qaysi biri bo'lsa ham.
   Katak: borgan do'konlar / shundan savdo. Bosilsa — o'sha kungi do'konlar ro'yxati, "Xaritada" — yurgan yo'li bilan.
   "Oy" ko'rinishi — kunlar oy bo'yicha jamlanadi. Manba — GET /tahlil/agent-tashrif (beckend/src/utils/agentTashrif.utils.js). */
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
// @ts-ignore
import { tahlilApi, agentApi } from '@/api/api'
import { xlsxYukla, ustunNomi, type Katak } from '@/utils/xlsx'

const router = useRouter()
const pad = (n: number) => String(n).padStart(2, '0')
const kunK = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const bugun = new Date(), B = kunK(bugun)
const oyBoshi = (s = 0) => kunK(new Date(bugun.getFullYear(), bugun.getMonth() + s, 1))
const oldin = (n: number) => kunK(new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - n))
const DAVRLAR = [
  { nom: 'Bugun', dan: B, gacha: B }, { nom: '7 kun', dan: oldin(6), gacha: B }, { nom: 'Shu oy', dan: oyBoshi(), gacha: B },
  { nom: "O'tgan oy", dan: oyBoshi(-1), gacha: kunK(new Date(bugun.getFullYear(), bugun.getMonth(), 0)) },
  { nom: '3 oy', dan: oyBoshi(-2), gacha: B },
]
const MAKS_KUN = 92
const OYLAR = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr']
const HAFTA = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh']

const dan = ref(oyBoshi()), gacha = ref(B)
const viloyat = ref<number | ''>(''), agent = ref<number | ''>(''), korinish = ref<'kun' | 'oy'>('kun')
const viloyatlar = ref<any[]>([]), agentRoyxat = ref<any[]>([])
const d = ref<any>(null), yuklanmoqda = ref(true), xato = ref('')
let navbat = 0

const som = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(v || 0))
const vaqt = (s: string | null) => { if (!s) return '—'; const t = new Date(s); return `${pad(t.getHours())}:${pad(t.getMinutes())}` }
const daqFmt = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} soat${m % 60 ? ` ${m % 60} daq` : ''}` : `${m} daq`)
const sanaNom = (k: string) => k.split('-').reverse().join('.')
const kunlarOraliq = (a: string, b: string) => { const r: string[] = []; for (let t = Date.parse(a + 'T00:00:00Z'); t <= Date.parse(b + 'T00:00:00Z'); t += 864e5) r.push(new Date(t).toISOString().slice(0, 10)); return r }
const hafta = (k: string) => HAFTA[new Date(k + 'T00:00:00Z').getUTCDay()]

async function yukla() {
  if (!dan.value || !gacha.value || dan.value > gacha.value) { xato.value = "Boshlanish sanasi tugash sanasidan keyin bo'lmasin"; return }
  if (kunlarOraliq(dan.value, gacha.value).length > MAKS_KUN) { xato.value = `Davr ko'pi bilan ${MAKS_KUN} kun bo'lsin`; return }
  const n = ++navbat
  yuklanmoqda.value = true; xato.value = ''
  try {
    const j = await tahlilApi.agentTashrif({ dan: dan.value, gacha: gacha.value, ...(viloyat.value ? { territoriya_id: viloyat.value } : {}), ...(agent.value ? { agent_id: agent.value } : {}) })
    if (n === navbat) d.value = j
  } catch (e: any) { if (n === navbat && e?.message !== 'session_expired') xato.value = e?.message || "Yuklab bo'lmadi" }
  finally { if (n === navbat) yuklanmoqda.value = false }
}
onMounted(() => {
  yukla()
  agentApi.spravochnik().then((s: any) => { agentRoyxat.value = (s?.agentlar || []).filter((a: any) => !a.diller); viloyatlar.value = s?.territoriyalar || [] }).catch(() => {})
})
function davr(x: typeof DAVRLAR[number]) { dan.value = x.dan; gacha.value = x.gacha; korinish.value = 'kun'; yukla() }

/* Ustunlar: kunlar yoki oylar. Oy ko'rinishida kun kataklari oy bo'yicha qo'shiladi */
const kunlar = computed(() => (d.value ? kunlarOraliq(d.value.dan, d.value.gacha).filter(k => k <= B) : []))
const ustunlar = computed(() => korinish.value === 'kun'
  ? kunlar.value.map(k => ({ k, nom: k.slice(8) + '.' + k.slice(5, 7), kichik: hafta(k), dam: hafta(k) === 'Ya', kunlar: [k] }))
  : [...new Set(kunlar.value.map(k => k.slice(0, 7)))].map(o => ({ k: o, nom: OYLAR[Number(o.slice(5)) - 1], kichik: o.slice(0, 4), dam: false, kunlar: kunlar.value.filter(k => k.startsWith(o)) })))
const bosh = () => ({ borgan: 0, savdo: 0, sotmaslik: 0, natijasiz: 0, summa: 0, kun: 0 })
function yigindi(manba: Record<string, any>, kunlar: string[]) {
  const r = bosh()
  for (const k of kunlar) { const x = manba[k]; if (!x) continue; r.borgan += x.borgan; r.savdo += x.savdo; r.sotmaslik += x.sotmaslik; r.natijasiz += x.natijasiz; r.summa += x.summa; r.kun++ }
  return r
}
const rows = computed<any[]>(() => (d.value?.agentlar || []).filter((a: any) => a.ish_kuni || agent.value))
const jami = computed(() => d.value?.jami || { borgan: 0, savdo: 0, sotmaslik: 0, natijasiz: 0, summa: 0, ish_kuni: 0, agent: 0, ortacha: 0, konversiya: 0 })
const foiz = (a: number, b: number) => (b ? Math.round(a / b * 100) : 0)
/* Katak rangi — savdo ulushi bo'yicha (ko'p savdo — yashilroq) */
const katakRang = (x: any) => {
  if (!x?.borgan) return ''
  const f = x.savdo / x.borgan
  return f >= 0.7 ? 'ya' : f >= 0.4 ? 'sa' : 'qi'
}

/* ── Bir kunlik do'konlar oynasi ── */
const oyna = ref<{ r: any; k: string; yuk: boolean; xato: string; dokonlar: any[] } | null>(null)
let oynaNavbat = 0
async function kunOch(r: any, ustun: any) {
  if (korinish.value === 'oy') { dan.value = ustun.kunlar[0]; gacha.value = ustun.kunlar[ustun.kunlar.length - 1]; korinish.value = 'kun'; agent.value = r.id; yukla(); return }
  const k = ustun.k
  if (!r.kunlar[k]) return
  const n = ++oynaNavbat
  oyna.value = { r, k, yuk: true, xato: '', dokonlar: [] }
  try {
    const j = await tahlilApi.agentTashrif({ dan: k, gacha: k, agent_id: r.id, tafsil: 1 })
    if (n === oynaNavbat && oyna.value) oyna.value.dokonlar = j.dokonlar || []
  } catch (e: any) { if (n === oynaNavbat && oyna.value) oyna.value.xato = e?.message || "Yuklab bo'lmadi" }
  finally { if (n === oynaNavbat && oyna.value) oyna.value.yuk = false }
}
const xaritada = () => { if (oyna.value) router.push({ path: '/agentlar/masofa', query: { agent: String(oyna.value.r.id), kun: oyna.value.k } }) }
const oynaSanoq = computed(() => {
  const r = { savdo: 0, sotmaslik: 0, natijasiz: 0, summa: 0 } as Record<string, number>
  for (const x of oyna.value?.dokonlar || []) { r[x.natija]++; r.summa += x.summa || 0 }
  return r
})

function excel() {
  const U = ustunlar.value, n = U.length, R0 = 4, R1 = R0 + rows.value.length - 1
  const sar: Katak[] = [{ v: 'Agent', s: 'sarlavha' }, ...U.map(u => ({ v: korinish.value === 'kun' ? sanaNom(u.k) : `${u.nom} ${u.kichik}`, s: 'sarlavha' as const })),
    { v: "Borgan do'kon", s: 'sarlavha' }, { v: 'Savdo bo\'ldi', s: 'sarlavha' }, { v: 'Sotilmadi', s: 'sarlavha' }, { v: 'Natijasiz', s: 'sarlavha' },
    { v: 'Savdo, %', s: 'sarlavha' }, { v: 'Kuniga o\'rtacha', s: 'sarlavha' }, { v: 'Ish kuni', s: 'sarlavha' }, { v: 'Savdo summasi', s: 'sarlavha' }]
  const tana: Katak[][] = rows.value.map((r, i) => {
    const y = R0 + i
    return [{ v: r.ism }, ...U.map(u => { const x = yigindi(r.kunlar, u.kunlar); return { v: x.borgan || null, s: 'son' as const } }),
      { v: r.jami.borgan, s: 'jamiSon' as const, f: `SUM(${ustunNomi(1)}${y}:${ustunNomi(n)}${y})` }, { v: r.jami.savdo, s: 'son' as const }, { v: r.jami.sotmaslik, s: 'son' as const },
      { v: r.jami.natijasiz, s: 'son' as const }, { v: r.konversiya, s: 'miqdor' as const }, { v: r.ortacha, s: 'miqdor' as const }, { v: r.ish_kuni, s: 'son' as const }, { v: r.jami.summa, s: 'son' as const }]
  })
  const yig = (c: number, v: number): Katak => { const x = ustunNomi(c); return { v, s: 'jamiSon', f: `SUM(${x}${R0}:${x}${R1})` } }
  const ost: Katak[] = [{ v: 'Jami', s: 'jamiMatn' }, ...U.map((u, i) => yig(1 + i, yigindi(d.value.kun_jami, u.kunlar).borgan)),
    yig(n + 1, jami.value.borgan), yig(n + 2, jami.value.savdo), yig(n + 3, jami.value.sotmaslik), yig(n + 4, jami.value.natijasiz),
    { v: jami.value.konversiya, s: 'jamiMiqdor' }, { v: jami.value.ortacha, s: 'jamiMiqdor' }, yig(n + 7, jami.value.ish_kuni), yig(n + 8, jami.value.summa)]
  xlsxYukla(`Agent tashriflari ${sanaNom(d.value.dan)}-${sanaNom(d.value.gacha)}.xlsx`, {
    nom: 'Tashriflar', qotir: { ustun: 1, qator: 3 }, enlar: [24, ...U.map(() => 9), 13, 12, 11, 11, 10, 13, 10, 15],
    qatorlar: [[{ v: "Agent tashriflari — borgan do'konlar soni", s: 'nom' }], [{ v: `${sanaNom(d.value.dan)} – ${sanaNom(d.value.gacha)} · do'kon bir kunda bitta sanaladi (check-in, sotuv yoki "sotilmadi")`, s: 'izoh' }], sar, ...tana, ost],
  })
}
</script>

<template>
  <div class="pl at">
    <div class="pl-hd">
      <div><h1>Agent tashriflari</h1><p>Har agent har kuni nechta do'konga bordi va har birida savdo bo'ldimi. Katakda: borgan do'konlar / shundan savdo bo'lgani. Katakni bossangiz — o'sha kungi do'konlar ro'yxati va xaritasi</p></div>
      <div class="pl-hd-r"><button class="pl-btn pl-btn--p" :disabled="yuklanmoqda || !rows.length" @click="excel">Excel'ga olish</button></div>
    </div>

    <div class="pl-fil">
      <input v-model="dan" type="date" :max="gacha || B" aria-label="Boshlanish sanasi"/><span class="pl-mut">—</span><input v-model="gacha" type="date" :min="dan" :max="B" aria-label="Tugash sanasi"/>
      <button class="pl-btn pl-btn--p" :disabled="yuklanmoqda" @click="yukla">Ko'rsatish</button>
      <div class="pl-seg"><button v-for="x in DAVRLAR" :key="x.nom" :class="{ on: d && d.dan === x.dan && d.gacha === x.gacha }" @click="davr(x)">{{ x.nom }}</button></div>
      <div class="pl-seg"><button :class="{ on: korinish === 'kun' }" @click="korinish = 'kun'">Kunlik</button><button :class="{ on: korinish === 'oy' }" @click="korinish = 'oy'">Oylik</button></div>
      <Tanlov ikon="hudud" v-model="viloyat" aria-label="Viloyat" @change="yukla"><option value="">Barcha viloyatlar</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov>
      <Tanlov ikon="agent" v-model="agent" aria-label="Agent" @change="yukla"><option value="">Barcha agentlar</option><option v-for="a in agentRoyxat" :key="a.id" :value="a.id">{{ a.fullname }}</option></Tanlov>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>

    <div v-if="d" class="pl-kpi">
      <div class="pl-k"><small>Borgan do'konlar</small><b>{{ som(jami.borgan) }}</b><em>{{ jami.agent }} agent · {{ jami.ish_kuni }} ish kuni</em></div>
      <div class="pl-k"><small>Kuniga o'rtacha</small><b>{{ jami.ortacha }}</b><em>bir agent bir ish kunida</em></div>
      <div class="pl-k"><small>Savdo bo'ldi</small><b>{{ som(jami.savdo) }} · {{ jami.konversiya }}%</b><em>{{ som(jami.summa) }} so'm</em></div>
      <div class="pl-k" :class="{ 'pl-k--warn': jami.natijasiz > 0 }"><small>Savdosiz</small><b>{{ som(jami.sotmaslik + jami.natijasiz) }}</b><em>sotilmadi {{ jami.sotmaslik }} · natijasiz {{ jami.natijasiz }}</em></div>
    </div>

    <div class="pl-card at-w" :class="{ xira: yuklanmoqda && d }">
      <table v-if="rows.length" class="at-t">
        <thead>
          <tr>
            <th class="ag">Agent</th>
            <th v-for="u in ustunlar" :key="u.k" class="kn" :class="{ dam: u.dam }">{{ u.nom }}<small>{{ u.kichik }}</small></th>
            <th class="r jm">Borgan</th><th class="r">Savdo</th><th class="r">Sotilmadi</th><th class="r">Natijasiz</th><th class="r">Savdo %</th><th class="r">O'rtacha</th><th class="r">Kun</th><th class="r">Summa</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" :class="{ nofaol: !r.faol }">
            <td class="ag">{{ r.ism }}<small v-if="!r.faol"> · faol emas</small></td>
            <td v-for="u in ustunlar" :key="u.k" class="c" :class="[katakRang(yigindi(r.kunlar, u.kunlar)), { bor: yigindi(r.kunlar, u.kunlar).borgan }]"
              :title="yigindi(r.kunlar, u.kunlar).borgan ? `${yigindi(r.kunlar, u.kunlar).borgan} do'kon: savdo ${yigindi(r.kunlar, u.kunlar).savdo}, sotilmadi ${yigindi(r.kunlar, u.kunlar).sotmaslik}, natijasiz ${yigindi(r.kunlar, u.kunlar).natijasiz} · ${som(yigindi(r.kunlar, u.kunlar).summa)} so'm` : ''"
              @click="yigindi(r.kunlar, u.kunlar).borgan && kunOch(r, u)">
              <template v-if="yigindi(r.kunlar, u.kunlar).borgan"><b>{{ yigindi(r.kunlar, u.kunlar).borgan }}</b><span>/{{ yigindi(r.kunlar, u.kunlar).savdo }}</span></template>
            </td>
            <td class="r jm">{{ r.jami.borgan }}</td>
            <td class="r ok">{{ r.jami.savdo }}</td>
            <td class="r">{{ r.jami.sotmaslik || '' }}</td>
            <td class="r">{{ r.jami.natijasiz || '' }}</td>
            <td class="r">{{ r.jami.borgan ? r.konversiya + '%' : '' }}</td>
            <td class="r">{{ r.ish_kuni ? r.ortacha : '' }}</td>
            <td class="r">{{ r.ish_kuni || '' }}</td>
            <td class="r">{{ r.jami.summa ? som(r.jami.summa) : '' }}</td>
          </tr>
        </tbody>
        <tfoot><tr>
          <td class="ag">Jami</td>
          <td v-for="u in ustunlar" :key="u.k" class="c"><template v-if="yigindi(d.kun_jami, u.kunlar).borgan"><b>{{ yigindi(d.kun_jami, u.kunlar).borgan }}</b><span>/{{ yigindi(d.kun_jami, u.kunlar).savdo }}</span></template></td>
          <td class="r jm">{{ jami.borgan }}</td><td class="r ok">{{ jami.savdo }}</td><td class="r">{{ jami.sotmaslik }}</td><td class="r">{{ jami.natijasiz }}</td>
          <td class="r">{{ jami.konversiya }}%</td><td class="r">{{ jami.ortacha }}</td><td class="r">{{ jami.ish_kuni }}</td><td class="r">{{ som(jami.summa) }}</td>
        </tr></tfoot>
      </table>
      <div v-else class="pl-bosh"><Skelet v-if="yuklanmoqda"/><template v-else><b>Bu davrda tashrif yo'q</b>Boshqa davr yoki agentni tanlab ko'ring.</template></div>
    </div>

    <details class="at-qoida">
      <summary>Qanday hisoblanadi?</summary>
      <ul>
        <li>Agent shu kuni do'konda check-in qilgan, sotgan yoki "sotilmadi" sababini yozgan bo'lsa — u do'konga borgan hisoblanadi. Bir do'kon bir kunda bitta sanaladi.</li>
        <li><b>Savdo</b> — shu kuni shu do'konga sotuv bor (bekor qilinganlar hisobga olinmaydi). <b>Sotilmadi</b> — sotuv yo'q, sabab yozilgan. <b>Natijasiz</b> — check-in bor, lekin sotuv ham, sabab ham yo'q.</li>
        <li>Katak rangi: yashil — do'konlarning 70%+ ida savdo, sariq — 40–70%, qizg'ish — 40% dan kam.</li>
        <li>"Oylik" ko'rinishida kunlar oy bo'yicha qo'shiladi; oy katagini bossangiz — o'sha oyning kunlari shu agent bo'yicha ochiladi.</li>
      </ul>
    </details>

    <div v-if="oyna" class="pl-ov" @mousedown.self="oyna = null">
      <div class="pl-m pl-m--keng">
        <div class="pl-m-hd">
          <div><h3>{{ oyna.r.ism }} · {{ sanaNom(oyna.k) }}</h3><p>{{ oyna.dokonlar.length }} ta do'kon · savdo {{ oynaSanoq.savdo }} · sotilmadi {{ oynaSanoq.sotmaslik }} · natijasiz {{ oynaSanoq.natijasiz }} · {{ som(oynaSanoq.summa) }} so'm</p></div>
          <div class="at-m-r"><button class="pl-btn" @click="xaritada">Xaritada ko'rish</button><button class="pl-m-x" aria-label="Yopish" @click="oyna = null">×</button></div>
        </div>
        <div class="pl-m-bd">
          <p v-if="oyna.xato" class="pl-err">{{ oyna.xato }}</p>
          <Skelet v-if="oyna.yuk" tur="karta" :qator="1"/>
          <table v-else class="at-kt">
            <thead><tr><th>#</th><th>Vaqt</th><th>Do'kon</th><th class="r">Turdi</th><th>Natija</th><th class="r">Summa</th></tr></thead>
            <tbody>
              <tr v-for="(x, i) in oyna.dokonlar" :key="x.mijoz_id">
                <td class="pl-mut">{{ i + 1 }}</td>
                <td>{{ vaqt(x.vaqt) }}<small v-if="x.checkout" class="pl-mut"> → {{ vaqt(x.checkout) }}</small></td>
                <td>{{ x.mijoz_nomi }}<small v-if="x.manzil" class="pl-mut"> · {{ x.manzil }}</small><small v-if="!x.tashrif" class="pl-mut" title="Check-in qilinmagan: faqat sotuv yoki sabab yozilgan"> · check-in yo'q</small></td>
                <td class="r">{{ x.davomiylik_sek ? daqFmt(Math.max(1, Math.round(x.davomiylik_sek / 60))) : '—' }}</td>
                <td><span class="at-tg" :class="'at-tg--' + x.natija">{{ x.natija === 'savdo' ? 'Savdo' : x.natija === 'sotmaslik' ? 'Sotilmadi' : 'Natijasiz' }}</span><small v-if="x.sabab" class="pl-mut"> {{ x.sabab }}</small></td>
                <td class="r">{{ x.summa ? som(x.summa) : '' }}<small v-if="x.cheklar?.length" class="pl-mut"> · {{ x.cheklar.join(', ') }}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.xira { opacity:.55; }
.at-w { overflow:auto; max-height:calc(100vh - 360px); min-height:160px; }
.at-t { border-collapse:separate; border-spacing:0; font-size:13px; font-variant-numeric:tabular-nums; }
.at-t th, .at-t td { padding:8px 10px; border-bottom:1px solid var(--line); border-left:1px solid var(--line); white-space:nowrap; background:var(--surface, #fff); }
.at-t .r { text-align:right; }
.at-t thead th { position:sticky; top:0; z-index:2; height:36px; padding-top:0; padding-bottom:0; font-size:12px; font-weight:700; color:var(--ink2); background:var(--hov, #f3f1f9); }
.at-t .kn { text-align:center; min-width:58px; } .at-t .kn small { margin-left:5px; font-weight:500; color:var(--mut); } .at-t .dam { color:#dc2626; }
.at-t .ag { position:sticky; left:0; z-index:1; min-width:160px; font-weight:600; text-align:left; border-left:0; border-right:2px solid var(--line); } .at-t thead .ag { z-index:4; }
.at-t .ag small { font-weight:500; color:var(--mut); }
.at-t .jm { font-weight:700; background:var(--acc-soft, #f5f3ff); }
.at-t .ok { color:#15803d; font-weight:600; }
.at-t .c { text-align:center; } .at-t .c span { color:var(--mut); font-size:11.5px; }
.at-t td.ya { background:#ecfdf5; } .at-t td.sa { background:#fffbeb; } .at-t td.qi { background:#fef2f2; }
.at-t .bor { cursor:pointer; } .at-t .bor:hover { outline:2px solid var(--acc, #8b5cf6); outline-offset:-2px; }
.at-t tfoot td { position:sticky; bottom:0; z-index:1; font-weight:700; background:var(--hov, #f3f1f9); border-top:1.5px solid var(--line); } .at-t tfoot .ag { z-index:3; }
.at-t .nofaol td { color:var(--mut); }
.at-qoida { font-size:12.5px; color:var(--mut); } .at-qoida summary { cursor:pointer; font-weight:600; color:var(--ink2); }
.at-qoida ul { margin:8px 0 0; padding-left:18px; display:flex; flex-direction:column; gap:4px; }
.at-m-r { display:flex; align-items:center; gap:8px; }
.at-kt { width:100%; border-collapse:collapse; font-size:13px; font-variant-numeric:tabular-nums; }
.at-kt th, .at-kt td { padding:7px 8px; border-bottom:1px solid var(--line); text-align:left; } .at-kt .r { text-align:right; }
.at-kt th { font-size:12px; color:var(--mut); font-weight:600; }
.at-tg { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11.5px; font-weight:600; }
.at-tg--savdo { background:#dcfce7; color:#15803d; } .at-tg--sotmaslik { background:#fef3c7; color:#b45309; } .at-tg--natijasiz { background:#f1f5f9; color:#475569; }
</style>
