<script setup lang="ts">
/* AGENTLAR HISOB-KITOBI — egasining "Do'kon qarzdorligi (filiallar va agentlar bo'yicha)" Excel jadvali dasturda:
   viloyat (filial) bo'yicha har agent — narxi, do'kon qarzi, astatka (agentdagi tovar × agent narxi),
   umumiy qarz va qo'lidagi naqd. Hozirgi holat, davr yo'q. Hisob qoidasi — backend utils/agentQarz.utils.js
   (GET /tahlil/agent-qarz); bu yerda faqat ko'rsatish va Excel (.xlsx). */
import { ref, computed, onMounted } from 'vue'
// @ts-ignore
import { tahlilApi, agentApi } from '@/api/api'
import { xlsxYukla, ustunNomi, type Katak } from '@/utils/xlsx'

const d = ref<any>(null), yuklanmoqda = ref(true), xato = ref(''), vaqt = ref<Date | null>(null)
const viloyat = ref<number | ''>(''), viloyatlar = ref<any[]>([]), boshYashir = ref(false)
let navbat = 0

async function yukla() {
  const n = ++navbat
  yuklanmoqda.value = true; xato.value = ''
  try {
    const r = await tahlilApi.agentQarz({ territoriya_id: viloyat.value })
    if (n !== navbat) return
    d.value = r; vaqt.value = new Date()
  } catch (e: any) { if (n === navbat && e?.message !== 'session_expired') xato.value = e?.message || "Yuklab bo'lmadi" }
  finally { if (n === navbat) yuklanmoqda.value = false }
}
onMounted(() => {
  yukla()
  agentApi.spravochnik().then((r: any) => { viloyatlar.value = r?.territoriyalar || [] }).catch(() => {})
})

const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(v || 0))
const miq = (v: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(v || 0)
const pad = (x: number) => String(x).padStart(2, '0')
const vaqtMatn = computed(() => { const t = vaqt.value; return t ? `${pad(t.getDate())}.${pad(t.getMonth() + 1)}.${t.getFullYear()} ${pad(t.getHours())}:${pad(t.getMinutes())}` : '' })

const tovarlar = computed<any[]>(() => d.value?.tovarlar || [])
const bosh = (a: any) => !a.dokon_qarz && !a.astatka && !a.qolda && !a.narxsiz.length && !a.brak.length && !a.kutilmoqda.topshiruv && !a.kutilmoqda.plastik && !a.kutilmoqda.xarajat
const guruhlar = computed<{ id: number | null; nomi: string; agentlar: any[] }[]>(() => (d.value?.viloyatlar || [])
  .map((g: any) => ({ ...g, agentlar: boshYashir.value ? g.agentlar.filter((a: any) => !bosh(a)) : g.agentlar }))
  .filter((g: any) => g.agentlar.length))
const jami = computed(() => guruhlar.value.reduce((s, g) => {
  for (const a of g.agentlar) { s.dokon_qarz += a.dokon_qarz; s.astatka += a.astatka; s.umumiy += a.umumiy; s.qolda += a.qolda; s.soni++ }
  return s
}, { dokon_qarz: 0, astatka: 0, umumiy: 0, qolda: 0, soni: 0 }))
const kutilmoqdaJami = computed(() => guruhlar.value.reduce((s, g) => s + g.agentlar.reduce((t: number, a: any) => t + a.kutilmoqda.topshiruv, 0), 0))
const narxsizlar = computed(() => guruhlar.value.flatMap(g => g.agentlar.filter((a: any) => a.narxsiz.length)))

const qoldiqMatn = (q: any[]) => q.map(x => `${miq(x.qoldiq)} ${x.birlik || ''}`.trim() + (q.length > 1 ? ` ${x.nomi}` : '')).join(' · ')
const astatkaIzoh = (a: any) => a.astatka_qatorlar.map((x: any) => `${x.nomi}: ${miq(x.qoldiq)} ${x.birlik} × ${x.narx ? fmt(x.narx) : 'narx yo\'q'} = ${fmt(x.summa)}`).join('\n')
function izohlar(a: any): string[] {
  const r: string[] = []
  if (a.kutilmoqda.topshiruv) r.push(`Topshiruv tasdiq kutmoqda: ${fmt(a.kutilmoqda.topshiruv)}`)
  if (a.kutilmoqda.plastik) r.push(`Plastik tasdiq kutmoqda: ${fmt(a.kutilmoqda.plastik)}`)
  if (a.kutilmoqda.xarajat) r.push(`Xarajat tasdiq kutmoqda: ${fmt(a.kutilmoqda.xarajat)}`)
  if (a.narxsiz.length) r.push(`Narxi yo'q, astatkaga kirmadi: ${qoldiqMatn(a.narxsiz)}`)
  if (a.brak.length) r.push(`Brak: ${qoldiqMatn(a.brak)}`)
  if (!a.faol) r.push('Faol emas')
  return r
}

function excel() {
  const T = tovarlar.value.length, D = 3 + T, A = D + 1, U = D + 2, Q = D + 3, I = D + 4
  const c = (i: number, r: number) => `${ustunNomi(i)}${r}`
  const sar: Katak[] = [{ v: '№', s: 'sarlavha' }, { v: 'Agent', s: 'sarlavha' }, { v: 'Telefon', s: 'sarlavha' },
    ...tovarlar.value.map(t => ({ v: `Narx: ${t.nomi}`, s: 'sarlavha' as const })),
    { v: "Do'kon qarzdorligi", s: 'sarlavha' }, { v: 'Astatka', s: 'sarlavha' }, { v: 'Umumiy qarz', s: 'sarlavha' }, { v: "Qo'lidagi summa", s: 'sarlavha' }, { v: 'Izoh', s: 'sarlavha' }]
  const tana: Katak[][] = []
  const R0 = 4
  for (const g of guruhlar.value) {
    tana.push(Array.from({ length: I + 1 }, (_, i) => ({ v: i === 0 ? '№' : i === 1 ? g.nomi : null, s: 'sarlavha' as const })))
    g.agentlar.forEach((a: any, i: number) => {
      const r = R0 + tana.length
      tana.push([{ v: i + 1, s: 'son' }, { v: a.ism }, { v: a.telefon || null },
        ...tovarlar.value.map(t => ({ v: a.narxlar[t.id] || null, s: 'son' as const })),
        { v: a.dokon_qarz, s: 'son' }, { v: a.astatka, s: 'son' },
        { v: a.umumiy, s: 'jamiSon', f: `${c(D, r)}+${c(A, r)}+${c(Q, r)}` }, { v: a.qolda, s: 'son' }, { v: izohlar(a).join('; ') || null }])
    })
  }
  const R1 = R0 + tana.length - 1
  const ost: Katak[] = [{ v: 'Jami:', s: 'jamiMatn' }, { v: "Barcha filiallar bo'yicha", s: 'jamiMatn' }, { s: 'jamiMatn' }, ...tovarlar.value.map(() => ({ s: 'jamiMatn' as const })),
    ...[[D, 'dokon_qarz'], [A, 'astatka'], [U, 'umumiy'], [Q, 'qolda']].map(([i, k]) => ({ v: (jami.value as any)[k as string], s: 'jamiSon' as const, f: `SUM(${c(i as number, R0 + 1)}:${c(i as number, R1)})` })),
    { s: 'jamiMatn' }]
  const vNom = viloyat.value ? viloyatlar.value.find(v => v.id === viloyat.value)?.nomi : ''
  xlsxYukla(`Do'kon qarzdorligi ${vaqtMatn.value.slice(0, 10)}.xlsx`, {
    nom: "Do'kon qarzdorligi", qotir: { ustun: 2, qator: 3 },
    enlar: [5, 22, 16, ...tovarlar.value.map(() => 13), 17, 16, 16, 16, 46],
    qatorlar: [[{ v: "Do'kon qarzdorligi (filiallar va agentlar bo'yicha)", s: 'nom' }],
      [{ v: `Holat: ${vaqtMatn.value}${vNom ? ' · ' + vNom : ''} · Umumiy qarz = do'kon qarzdorligi + astatka + qo'lidagi summa`, s: 'izoh' }], sar, ...tana, ost],
  })
}
</script>

<template>
  <div class="pl aq">
    <div class="pl-hd">
      <div>
        <h1>Agentlar hisob-kitobi</h1>
        <p>Do'kon qarzdorligi filiallar va agentlar bo'yicha · hozirgi holat{{ vaqtMatn ? ', ' + vaqtMatn : '' }}. Umumiy qarz = do'kon qarzi + astatka (agentdagi tovar × agent narxi) + qo'lidagi naqd</p>
      </div>
      <div class="pl-hd-r">
        <button class="pl-btn" :disabled="yuklanmoqda" @click="yukla">Yangilash</button>
        <button class="pl-btn pl-btn--p" :disabled="yuklanmoqda || !guruhlar.length" @click="excel">Excel'ga olish</button>
      </div>
    </div>

    <div class="pl-fil">
      <Tanlov ikon="hudud" v-model="viloyat" aria-label="Viloyat" @change="yukla"><option value="">Barcha filiallar</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov>
      <label class="aq-ch"><input v-model="boshYashir" type="checkbox"/> Hisobi bo'sh agentlarni yashirish</label>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>

    <div v-if="d" class="pl-kpi">
      <div class="pl-k"><small>Do'kon qarzdorligi</small><b>{{ fmt(jami.dokon_qarz) }}</b><em>so'm · agentlar mijozlarining qarzi</em></div>
      <div class="pl-k"><small>Astatka</small><b>{{ fmt(jami.astatka) }}</b><em>so'm · agentlardagi tovar</em></div>
      <div class="pl-k"><small>Agentlar qo'lida</small><b :class="{ 'pl-neg': jami.qolda < 0 }">{{ fmt(jami.qolda) }}</b><em>so'm{{ kutilmoqdaJami ? ` · ${fmt(kutilmoqdaJami)} topshiruv tasdiq kutmoqda` : ' · topshirilmagan naqd' }}</em></div>
      <div class="pl-k"><small>Umumiy qarz</small><b>{{ fmt(jami.umumiy) }}</b><em>so'm · {{ jami.soni }} agent</em></div>
    </div>

    <p v-if="narxsizlar.length" class="ogoh-tasma">
      {{ narxsizlar.map((a: any) => a.ism).join(', ') }}: omborda narxi kiritilmagan tovar bor — u astatkaga 0 bilan kirdi. Narxni Tovarlar → viloyat / agent narxlarida kiriting.
    </p>

    <div class="pl-card aq-w" :class="{ xira: yuklanmoqda && d }">
      <table v-if="guruhlar.length" class="aq-t">
        <thead>
          <tr>
            <th rowspan="2" class="n">№</th><th rowspan="2" class="ag">Agent</th><th rowspan="2">Telefon</th>
            <th v-if="tovarlar.length" :colspan="tovarlar.length" class="c b">Narx</th>
            <th rowspan="2" class="r b">Do'kon qarzdorligi</th><th rowspan="2" class="r">Astatka</th><th rowspan="2" class="r jm">Umumiy qarz</th><th rowspan="2" class="r">Qo'lidagi summa</th><th rowspan="2" class="b">Izoh</th>
          </tr>
          <tr class="t2"><th v-for="(t, i) in tovarlar" :key="t.id" class="r" :class="{ b: i === 0 }">{{ t.nomi }}<small>so'm/{{ t.birlik || 'birlik' }}</small></th></tr>
        </thead>
        <tbody v-for="g in guruhlar" :key="g.id || 0">
          <tr class="aq-g">
            <td class="n">№</td>
            <td class="ag" :colspan="2 + tovarlar.length">{{ g.nomi }} <small>{{ g.agentlar.length }} agent</small></td>
            <td class="r b">{{ fmt(g.agentlar.reduce((s: number, a: any) => s + a.dokon_qarz, 0)) }}</td>
            <td class="r">{{ fmt(g.agentlar.reduce((s: number, a: any) => s + a.astatka, 0)) }}</td>
            <td class="r jm">{{ fmt(g.agentlar.reduce((s: number, a: any) => s + a.umumiy, 0)) }}</td>
            <td class="r">{{ fmt(g.agentlar.reduce((s: number, a: any) => s + a.qolda, 0)) }}</td>
            <td class="b"></td>
          </tr>
          <tr v-for="(a, i) in g.agentlar" :key="a.id" :class="{ nofaol: !a.faol }">
            <td class="n">{{ i + 1 }}</td>
            <td class="ag">{{ a.ism }}<span v-if="a.super_agent" class="aq-sup">super agent</span></td>
            <td class="tel">{{ a.telefon || '—' }}</td>
            <td v-for="(t, j) in tovarlar" :key="t.id" class="r" :class="{ b: j === 0, 'pl-mut': !a.narxlar[t.id] }" :title="a.narxlar[t.id] ? '' : 'Agent va viloyat narxi kiritilmagan'">{{ a.narxlar[t.id] ? fmt(a.narxlar[t.id]) : '—' }}</td>
            <td class="r b">{{ fmt(a.dokon_qarz) }}<small v-if="a.qarzdor_soni">{{ a.qarzdor_soni }} qarzdor</small></td>
            <td class="r" :title="astatkaIzoh(a)">{{ fmt(a.astatka) }}<small v-if="a.astatka_qatorlar.length">{{ qoldiqMatn(a.astatka_qatorlar) }}</small></td>
            <td class="r jm">{{ fmt(a.umumiy) }}</td>
            <td class="r" :class="{ 'pl-neg': a.qolda < 0 }">{{ fmt(a.qolda) }}</td>
            <td class="b iz" :class="{ ogoh: a.narxsiz.length }">{{ izohlar(a).join(' · ') }}</td>
          </tr>
        </tbody>
        <tfoot><tr>
          <td class="n">Jami:</td><td class="ag" :colspan="2 + tovarlar.length">Barcha filiallar bo'yicha</td>
          <td class="r b">{{ fmt(jami.dokon_qarz) }}</td><td class="r">{{ fmt(jami.astatka) }}</td><td class="r jm">{{ fmt(jami.umumiy) }}</td>
          <td class="r" :class="{ 'pl-neg': jami.qolda < 0 }">{{ fmt(jami.qolda) }}</td><td class="b"></td>
        </tr></tfoot>
      </table>
      <div v-else class="pl-bosh"><Skelet v-if="yuklanmoqda" tur="qator" :qator="6"/><template v-else><b>Agent topilmadi</b>Boshqa filialni tanlab ko'ring yoki bo'sh agentlarni ko'rsating.</template></div>
    </div>
  </div>
</template>

<style scoped>
.aq-ch { display:inline-flex; align-items:center; gap:6px; font-size:13px; cursor:pointer; white-space:nowrap; }
.xira { opacity:.55; }
.aq-w { max-height:calc(100vh - 330px); min-height:160px; }
.aq-t { width:100%; border-collapse:separate; border-spacing:0; font-size:13px; font-variant-numeric:tabular-nums; }
.aq-t th, .aq-t td { padding:8px 11px; border-bottom:1px solid var(--line); white-space:nowrap; background:var(--surface, #fff); }
.aq-t .b { border-left:1px solid var(--line); } .aq-t .r { text-align:right; } .aq-t .c { text-align:center; }
.aq-t thead th { position:sticky; top:0; z-index:2; box-sizing:border-box; height:34px; padding-top:0; padding-bottom:0; font-size:12px; font-weight:700; color:var(--ink2); text-align:left; background:var(--hov, #f3f1f9); }
.aq-t thead th.r { text-align:right; } .aq-t thead th.c { text-align:center; }
.aq-t thead .t2 th { top:34px; height:36px; font-size:11.5px; font-weight:600; color:var(--ink2); }
.aq-t thead .t2 small { display:block; font-size:10.5px; font-weight:500; color:var(--mut); }
.aq-t .n { width:36px; text-align:center; color:var(--mut); }
.aq-t .ag { font-weight:600; min-width:140px; }
.aq-t .tel { color:var(--ink2); }
.aq-t td small { display:block; font-size:11px; font-weight:500; color:var(--mut); }
.aq-t .jm { font-weight:700; background:var(--acc-soft, #f5f3ff); }
.aq-t .iz { white-space:normal; min-width:220px; max-width:360px; font-size:12px; color:var(--ink2); }
.aq-t .iz.ogoh { color:#b45309; }
.aq-sup { margin-left:7px; padding:1px 7px; border-radius:999px; font-size:10.5px; font-weight:700; background:var(--acc-soft); color:var(--acc-ink); vertical-align:1px; }
.aq-t .aq-g td { font-weight:700; background:var(--hov, #f3f1f9); color:var(--ink); border-top:1.5px solid var(--line); }
.aq-t .aq-g td small { display:inline; margin-left:6px; font-weight:500; }
.aq-t .aq-g .jm { background:var(--acc-soft, #f5f3ff); }
.aq-t tr.nofaol td { color:var(--mut); }
.aq-t tfoot td { position:sticky; bottom:0; z-index:1; font-weight:800; background:var(--hov, #f3f1f9); border-top:1.5px solid var(--line); }
.aq-t tfoot .jm { background:var(--acc-soft, #f5f3ff); }
</style>
