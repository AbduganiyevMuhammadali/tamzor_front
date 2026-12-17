<script setup lang="ts">
/* AGENTLAR KUNLIK SOTUVI — qatorda agentlar, ustunda kunlar, har kunda hajm va summa; Excel (.xlsx) ga olinadi.
   Manba — sotuvlar jurnali (GET /avtolavka/sotuvlar, 100 tadan): raqamlar "Agent sotuvlari" sahifasi bilan bir xil,
   sana — sotuv kuni, bekor qilinganlar kirmaydi. Backendda kun × agent yig'masi yo'q, shuning uchun cheklar shu yerda jamlanadi. */
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
// @ts-ignore
import { avtolavkaApi, agentApi } from '@/api/api'
import { xlsxYukla, ustunNomi, sanaRaqami, type Katak } from '@/utils/xlsx'

const router = useRouter()
const pad = (n: number) => String(n).padStart(2, '0')
const kunK = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const bugun = new Date(), B = kunK(bugun)
const oyBoshi = (s = 0) => kunK(new Date(bugun.getFullYear(), bugun.getMonth() + s, 1))
const oldin = (n: number) => kunK(new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - n))
const DAVRLAR = [
  { nom: 'Shu oy', dan: oyBoshi(), gacha: B }, { nom: "O'tgan oy", dan: oyBoshi(-1), gacha: kunK(new Date(bugun.getFullYear(), bugun.getMonth(), 0)) },
  { nom: '7 kun', dan: oldin(6), gacha: B }, { nom: 'Bugun', dan: B, gacha: B },
]
const MAKS_KUN = 92

const dan = ref(oyBoshi()), gacha = ref(B)
const viloyat = ref<number | ''>(''), sklad = ref(false), boshlar = ref(false)
const korinish = ref<'ikkala' | 'hajm' | 'summa'>('ikkala')
const agentlar = ref<any[]>([]), viloyatlar = ref<any[]>([])
const yigma = ref<Map<string, { id: number | 'sklad'; nomi: string; kun: Map<string, { dona: number; summa: number }> }>>(new Map())
const yuklanmoqda = ref(false), foiz = ref(0), xato = ref('')
const olingan = ref({ dan: '', gacha: '' })
let navbat = 0

const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(v || 0))
const miq = (v: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(v || 0)
const toshkent = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' })
const kunlarOraliq = (a: string, b: string) => { const r: string[] = []; for (let t = Date.parse(a + 'T00:00:00Z'); t <= Date.parse(b + 'T00:00:00Z'); t += 864e5) r.push(new Date(t).toISOString().slice(0, 10)); return r }

async function yukla() {
  if (!dan.value || !gacha.value || dan.value > gacha.value) { xato.value = "Boshlanish sanasi tugash sanasidan keyin bo'lmasin"; return }
  if (kunlarOraliq(dan.value, gacha.value).length > MAKS_KUN) { xato.value = `Davr ko'pi bilan ${MAKS_KUN} kun bo'lsin`; return }
  const n = ++navbat, P = { dan: dan.value, gacha: gacha.value, ...(sklad.value ? {} : { tur: 'agent' }) }
  yuklanmoqda.value = true; xato.value = ''; foiz.value = 0
  try {
    const bir = await avtolavkaApi.sotuvlar({ ...P, page: 1 })
    const jami = Number(bir.jami?.soni) || 0, sahifalar = Math.ceil(jami / (bir.limit || 100))
    // Takror kelgan chek (yuklash paytida yangi sotuv qo'shilsa sahifalar siljiydi) bir marta hisoblanadi
    const cheklar = new Map<number, any>((bir.rows || []).map((r: any) => [r.id, r]))
    let keyingi = 2, tayyor = 1
    const ishchi = async () => { while (keyingi <= sahifalar && n === navbat) { const d = await avtolavkaApi.sotuvlar({ ...P, page: keyingi++ }); for (const r of d.rows || []) cheklar.set(r.id, r); foiz.value = Math.round(++tayyor / sahifalar * 100) } }
    await Promise.all(Array.from({ length: 4 }, ishchi))
    if (n !== navbat) return
    const m: typeof yigma.value = new Map()
    for (const r of cheklar.values()) {
      const id = r.agent_id || 'sklad', k = String(id), kun = toshkent.format(new Date(r.vaqt))
      if (!m.has(k)) m.set(k, { id, nomi: r.agent_id ? r.agent_nomi || '#' + r.agent_id : 'Sklad · xodimsiz', kun: new Map() })
      const x = m.get(k)!.kun, y = x.get(kun) || { dona: 0, summa: 0 }
      y.dona += Number(r.dona) || 0; y.summa += Number(r.summa) || 0; x.set(kun, y)
    }
    yigma.value = m; olingan.value = { dan: P.dan, gacha: P.gacha }
    if (cheklar.size < jami) xato.value = `Cheklarning bir qismi yuklanmadi (${cheklar.size} / ${jami}). "Ko'rsatish"ni qayta bosing — Excel'ga olishdan oldin.`
  } catch (e: any) { if (n === navbat && e?.message !== 'session_expired') xato.value = e?.message || "Yuklab bo'lmadi" }
  finally { if (n === navbat) yuklanmoqda.value = false }
}
onMounted(() => {
  yukla()
  agentApi.spravochnik().then((d: any) => { agentlar.value = (d?.agentlar || []).filter((a: any) => !a.diller); viloyatlar.value = d?.territoriyalar || [] }).catch(() => {})
})
function davr(d: typeof DAVRLAR[number]) { dan.value = d.dan; gacha.value = d.gacha; yukla() }

const kunlar = computed(() => (olingan.value.dan ? kunlarOraliq(olingan.value.dan, olingan.value.gacha).filter(k => k <= B) : []))
const rows = computed(() => {
  const vil = new Map(agentlar.value.map(a => [a.id, a.territoriya_id]))
  const r = [...yigma.value.values()].map(x => ({ id: x.id, nomi: x.nomi, kun: x.kun }))
  if (boshlar.value) for (const a of agentlar.value) if (a.faol !== false && !yigma.value.has(String(a.id))) r.push({ id: a.id, nomi: a.fullname, kun: new Map() })
  return r.filter(x => !viloyat.value || vil.get(x.id as number) === viloyat.value)
    .map(x => { let dona = 0, summa = 0; for (const y of x.kun.values()) { dona += y.dona; summa += y.summa } return { ...x, dona, summa } })
    .sort((a, b) => Number(a.id === 'sklad') - Number(b.id === 'sklad') || b.summa - a.summa || a.nomi.localeCompare(b.nomi))
})
const jamiKun = computed(() => new Map(kunlar.value.map(k => [k, rows.value.reduce((s, r) => { const x = r.kun.get(k); return x ? { dona: s.dona + x.dona, summa: s.summa + x.summa } : s }, { dona: 0, summa: 0 })])))
const jami = computed(() => rows.value.reduce((s, r) => ({ dona: s.dona + r.dona, summa: s.summa + r.summa }), { dona: 0, summa: 0 }))
const H = computed(() => korinish.value !== 'summa'), S = computed(() => korinish.value !== 'hajm')
const uz = computed(() => Number(H.value) + Number(S.value))
const HAFTA = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh']
const kunNom = (k: string) => k.slice(8) + '.' + k.slice(5, 7)
const hafta = (k: string) => HAFTA[new Date(k + 'T00:00:00Z').getUTCDay()]
const sanaNom = (k: string) => k.split('-').reverse().join('.')
const kunOch = (r: any, k: string) => { if (r.kun.get(k)) router.push({ path: '/avtolavka/sotuvlar', query: { dan: k, gacha: k, agent: String(r.id) } }) }

function excel() {
  const u = uz.value, n = kunlar.value.length, R0 = 5, R1 = R0 + rows.value.length - 1
  const vNom = viloyat.value ? viloyatlar.value.find(v => v.id === viloyat.value)?.nomi : ''
  const ust: { s: 'miqdor' | 'son'; k: 'dona' | 'summa'; nom: string }[] = [...(H.value ? [{ s: 'miqdor' as const, k: 'dona' as const, nom: 'Hajm, kg' }] : []), ...(S.value ? [{ s: 'son' as const, k: 'summa' as const, nom: "Summa, so'm" }] : [])]
  const b: string[] = ['A3:A4'], sar: Katak[] = [{ v: 'Agent', s: 'sarlavha' }], tag: Katak[] = [{ s: 'sarlavha' }]
  for (let i = 0; i <= n; i++) {
    const x = 1 + i * u
    if (u > 1) b.push(`${ustunNomi(x)}3:${ustunNomi(x + u - 1)}3`)
    ust.forEach((c, j) => { sar.push(j ? { s: 'sarlavha' } : i < n ? { v: sanaRaqami(kunlar.value[i]!), s: 'sana' } : { v: 'JAMI', s: 'sarlavha' }); tag.push({ v: c.nom, s: 'sarlavha' }) })
  }
  const yax = (v: number) => Math.round(v * 1000) / 1000
  // Jami ustun va qator — formula: Excel'da son o'zgartirilsa yig'indi o'zi yangilanadi
  const qatJami = (y: number, j: number) => kunlar.value.map((_, i) => `${ustunNomi(1 + i * u + j)}${y}`).join('+')
  const tana: Katak[][] = rows.value.map((r, i) => [{ v: r.nomi }, ...kunlar.value.flatMap(k => ust.map(c => ({ v: r.kun.get(k) ? yax(r.kun.get(k)![c.k]) : null, s: c.s }))), ...ust.map((c, j) => ({ v: yax(r[c.k]), s: c.s === 'son' ? 'jamiSon' as const : 'jamiMiqdor' as const, f: qatJami(R0 + i, j) }))])
  const ost: Katak[] = [{ v: 'Jami', s: 'jamiMatn' }, ...[...kunlar.value, ''].flatMap((k, i) => ust.map((c, j) => { const x = ustunNomi(1 + i * u + j); return { v: yax((k ? jamiKun.value.get(k)! : jami.value)[c.k]), s: c.s === 'son' ? 'jamiSon' as const : 'jamiMiqdor' as const, f: `SUM(${x}${R0}:${x}${R1})` } }))]
  xlsxYukla(`Agentlar kunlik sotuvi ${sanaNom(olingan.value.dan)}-${sanaNom(olingan.value.gacha)}.xlsx`, {
    nom: 'Kunlik sotuv', qotir: { ustun: 1, qator: 4 }, birlashtir: b, enlar: [24, ...Array.from({ length: n + 1 }, () => ust.map(c => (c.k === 'dona' ? 10 : 14))).flat()],
    qatorlar: [[{ v: 'Agentlar kunlik sotuvi', s: 'nom' }], [{ v: `${sanaNom(olingan.value.dan)} – ${sanaNom(olingan.value.gacha)}${vNom ? ' · ' + vNom : ''}${sklad.value ? ' · skladdan sotuv bilan' : ''}`, s: 'izoh' }], sar, tag, ...tana, ost],
  })
}
</script>

<template>
  <div class="pl ks">
    <div class="pl-hd">
      <div><h1>Agentlar kunlik sotuvi</h1><p>Har agent har kuni qancha sotgani: hajm va summa. Bekor qilingan cheklar kirmaydi. Katakni bossangiz, o'sha kungi cheklar ochiladi</p></div>
      <div class="pl-hd-r"><button class="pl-btn pl-btn--p" :disabled="yuklanmoqda || !rows.length" @click="excel">Excel'ga olish</button></div>
    </div>

    <div class="pl-fil">
      <input v-model="dan" type="date" :max="gacha || B" aria-label="Boshlanish sanasi"/><span class="pl-mut">—</span><input v-model="gacha" type="date" :min="dan" :max="B" aria-label="Tugash sanasi"/>
      <button class="pl-btn pl-btn--p" :disabled="yuklanmoqda" @click="yukla">Ko'rsatish</button>
      <div class="pl-seg"><button v-for="d in DAVRLAR" :key="d.nom" :class="{ on: olingan.dan === d.dan && olingan.gacha === d.gacha }" @click="davr(d)">{{ d.nom }}</button></div>
      <Tanlov ikon="hudud" v-model="viloyat" aria-label="Viloyat"><option value="">Barcha viloyatlar</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov>
      <div class="pl-seg"><button v-for="x in ([['ikkala', 'Hajm va summa'], ['hajm', 'Hajm'], ['summa', 'Summa']] as const)" :key="x[0]" :class="{ on: korinish === x[0] }" @click="korinish = x[0]">{{ x[1] }}</button></div>
      <label class="ks-ch"><input v-model="boshlar" type="checkbox"/> Sotuvi yo'q agentlar ham</label>
      <label class="ks-ch"><input v-model="sklad" type="checkbox" @change="yukla"/> Skladdan sotuvni qo'shish</label>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>
    <div v-if="yuklanmoqda" class="ks-yuk"><i :style="{ width: Math.max(foiz, 6) + '%' }"/></div>

    <div class="pl-card ks-w" :class="{ xira: yuklanmoqda }">
      <table v-if="rows.length" class="ks-t">
        <thead>
          <tr><th rowspan="2" class="ag">Agent</th><th v-for="k in kunlar" :key="k" :colspan="uz" class="kn" :class="{ dam: hafta(k) === 'Ya' }">{{ kunNom(k) }}<small>{{ hafta(k) }}</small></th><th :colspan="uz" class="kn jm">Jami</th></tr>
          <tr class="t2"><template v-for="k in [...kunlar, 'j']" :key="k"><th v-if="H" class="r" :class="{ jm: k === 'j', b: true }">Hajm</th><th v-if="S" class="r" :class="{ jm: k === 'j', b: !H }">Summa</th></template></tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id">
            <td class="ag">{{ r.nomi }}</td>
            <template v-for="k in kunlar" :key="k">
              <td v-if="H" class="r b" :class="{ bor: r.kun.has(k) }" @click="kunOch(r, k)">{{ r.kun.has(k) ? miq(r.kun.get(k)!.dona) : '' }}</td>
              <td v-if="S" class="r" :class="{ bor: r.kun.has(k), b: !H }" @click="kunOch(r, k)">{{ r.kun.has(k) ? fmt(r.kun.get(k)!.summa) : '' }}</td>
            </template>
            <td v-if="H" class="r jm b">{{ miq(r.dona) }}</td><td v-if="S" class="r jm" :class="{ b: !H }">{{ fmt(r.summa) }}</td>
          </tr>
        </tbody>
        <tfoot><tr>
          <td class="ag">Jami</td>
          <template v-for="k in kunlar" :key="k"><td v-if="H" class="r b">{{ jamiKun.get(k)!.dona ? miq(jamiKun.get(k)!.dona) : '' }}</td><td v-if="S" class="r" :class="{ b: !H }">{{ jamiKun.get(k)!.summa ? fmt(jamiKun.get(k)!.summa) : '' }}</td></template>
          <td v-if="H" class="r jm b">{{ miq(jami.dona) }}</td><td v-if="S" class="r jm" :class="{ b: !H }">{{ fmt(jami.summa) }}</td>
        </tr></tfoot>
      </table>
      <div v-else class="pl-bosh"><template v-if="yuklanmoqda">Yuklanmoqda…</template><template v-else><b>Bu davrda sotuv yo'q</b>Boshqa davr yoki viloyatni tanlab ko'ring.</template></div>
    </div>
  </div>
</template>

<style scoped>
.ks-ch { display:inline-flex; align-items:center; gap:6px; font-size:13px; cursor:pointer; white-space:nowrap; }
.ks-yuk { height:3px; border-radius:2px; background:var(--line); overflow:hidden; } .ks-yuk i { display:block; height:100%; background:var(--acc, #7c3aed); transition:width .2s; }
.xira { opacity:.55; }
.ks-w { overflow:auto; max-height:calc(100vh - 300px); min-height:160px; }
.ks-t { border-collapse:separate; border-spacing:0; font-size:13px; font-variant-numeric:tabular-nums; }
.ks-t th, .ks-t td { padding:8px 11px; border-bottom:1px solid var(--line); white-space:nowrap; background:var(--surface, #fff); }
.ks-t .b { border-left:1px solid var(--line); } .ks-t .r { text-align:right; }
.ks-t thead th { position:sticky; top:0; z-index:2; box-sizing:border-box; height:34px; padding-top:0; padding-bottom:0; font-size:12px; font-weight:700; color:var(--ink2); background:var(--hov, #f3f1f9); } .ks-t thead .t2 th { top:34px; height:28px; font-size:11px; font-weight:600; color:var(--mut); }
.ks-t .kn { text-align:center; border-left:1px solid var(--line); } .ks-t .kn small { margin-left:5px; font-weight:500; color:var(--mut); } .ks-t .dam { color:#dc2626; }
.ks-t .ag { position:sticky; left:0; z-index:1; min-width:150px; font-weight:600; text-align:left; border-right:2px solid var(--line); } .ks-t thead .ag { z-index:4; }
.ks-t .jm { font-weight:700; background:var(--acc-soft, #f5f3ff); } .ks-t tfoot td { position:sticky; bottom:0; z-index:1; font-weight:700; background:var(--hov, #f3f1f9); border-top:1.5px solid var(--line); } .ks-t tfoot .ag { z-index:3; }
.ks-t .bor { cursor:pointer; } .ks-t .bor:hover { background:var(--acc-soft, #f5f3ff); color:var(--acc-ink, #6d28d9); }
</style>
