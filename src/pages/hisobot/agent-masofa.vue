<script setup lang="ts">
/* AGENTLAR YURGAN MASOFA — har agent har kuni necha km yurgani (agent ilovasi yuborgan GPS nuqtalaridan).
   Har kun alohida hisoblanadi: bir kunning yo'li keyingisiga qo'shilmaydi. Katak bosilsa — o'sha kungi yo'l xaritada,
   yo'lda borgan do'konlari (natija rangi bilan) va 1 soatdan uzun to'xtashlari bilan.
   ?agent=ID&kun=YYYY-MM-DD — sahifa ochilganda o'sha kunning xaritasi ochiladi (bildirishnomadan keladi).
   Manba va qoidalar — GET /tahlil/agent-masofa (beckend/src/utils/agentMasofa.utils.js). */
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute } from 'vue-router'
// @ts-ignore
import { tahlilApi, agentApi } from '@/api/api'
import { fonQatlam } from '@/utils/xarita'
import { xlsxYukla, ustunNomi, sanaRaqami, type Katak } from '@/utils/xlsx'

const pad = (n: number) => String(n).padStart(2, '0')
const kunK = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const bugun = new Date(), B = kunK(bugun)
const oyBoshi = (s = 0) => kunK(new Date(bugun.getFullYear(), bugun.getMonth() + s, 1))
const oldin = (n: number) => kunK(new Date(bugun.getFullYear(), bugun.getMonth(), bugun.getDate() - n))
const DAVRLAR = [
  { nom: '7 kun', dan: oldin(6), gacha: B }, { nom: 'Shu oy', dan: oyBoshi(), gacha: B },
  { nom: "O'tgan oy", dan: oyBoshi(-1), gacha: kunK(new Date(bugun.getFullYear(), bugun.getMonth(), 0)) }, { nom: 'Bugun', dan: B, gacha: B },
]
const MAKS_KUN = 92

const dan = ref(oldin(6)), gacha = ref(B)
const viloyat = ref<number | ''>(''), agent = ref<number | ''>(''), boshlar = ref(false)
const viloyatlar = ref<any[]>([]), agentRoyxat = ref<any[]>([])
const d = ref<any>(null), yuklanmoqda = ref(true), xato = ref('')
let navbat = 0

const fmtKm = (v: number) => new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(v || 0)
const vaqt = (s: string | null) => { if (!s) return '—'; const t = new Date(s); return `${pad(t.getHours())}:${pad(t.getMinutes())}` }
const kunlarOraliq = (a: string, b: string) => { const r: string[] = []; for (let t = Date.parse(a + 'T00:00:00Z'); t <= Date.parse(b + 'T00:00:00Z'); t += 864e5) r.push(new Date(t).toISOString().slice(0, 10)); return r }
const HAFTA = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh']
const kunNom = (k: string) => k.slice(8) + '.' + k.slice(5, 7)
const hafta = (k: string) => HAFTA[new Date(k + 'T00:00:00Z').getUTCDay()]
const sanaNom = (k: string) => k.split('-').reverse().join('.')

async function yukla() {
  if (!dan.value || !gacha.value || dan.value > gacha.value) { xato.value = "Boshlanish sanasi tugash sanasidan keyin bo'lmasin"; return }
  if (kunlarOraliq(dan.value, gacha.value).length > MAKS_KUN) { xato.value = `Davr ko'pi bilan ${MAKS_KUN} kun bo'lsin`; return }
  const n = ++navbat
  yuklanmoqda.value = true; xato.value = ''
  try {
    const j = await tahlilApi.agentMasofa({ dan: dan.value, gacha: gacha.value, ...(viloyat.value ? { territoriya_id: viloyat.value } : {}), ...(agent.value ? { agent_id: agent.value } : {}) })
    if (n === navbat) d.value = j
  } catch (e: any) { if (n === navbat && e?.message !== 'session_expired') xato.value = e?.message || "Yuklab bo'lmadi" }
  finally { if (n === navbat) yuklanmoqda.value = false }
}
const route = useRoute()
onMounted(async () => {
  // Bildirishnomadan: ?agent=..&kun=.. — o'sha kunni ko'rsatib, xaritani ochamiz
  const qa = Number(route.query.agent) || 0, qk = String(route.query.kun || '')
  if (qa && /^\d{4}-\d{2}-\d{2}$/.test(qk)) {
    dan.value = qk; gacha.value = qk; agent.value = qa
    await yukla()
    const r = d.value?.agentlar?.find((x: any) => x.id === qa)
    if (r) kunOch(r, qk, true)
  } else yukla()
  agentApi.spravochnik().then((s: any) => { agentRoyxat.value = (s?.agentlar || []).filter((a: any) => !a.diller); viloyatlar.value = s?.territoriyalar || [] }).catch(() => {})
})
function davr(x: typeof DAVRLAR[number]) { dan.value = x.dan; gacha.value = x.gacha; yukla() }

const kunlar = computed(() => (d.value ? kunlarOraliq(d.value.dan, d.value.gacha).filter(k => k <= B) : []))
const rows = computed<any[]>(() => (d.value?.agentlar || []).filter((a: any) => boshlar.value || Object.keys(a.kunlar).length))
const jami = computed(() => d.value?.jami || { km: 0, uzilish_km: 0, yurgan_kun: 0, ortacha_km: 0, yurgan_agent: 0, eng_kop: null })
const jamiKun = computed(() => new Map(kunlar.value.map(k => [k, rows.value.reduce((s, r) => s + (r.kunlar[k]?.km || 0), 0)])))
const qoida = computed(() => d.value?.qoida || { langar_m: 30, max_tezlik_kmh: 151, uzilish_daq: 15, begona_km: 150 })
const izoh = (h: any) => `${vaqt(h.boshlanish)}–${vaqt(h.tugash)} · ${h.nuqtalar} ta GPS nuqta${h.uzilish_km ? ` · shundan ${fmtKm(h.uzilish_km)} km ilova yopiq turgan paytda (to'g'ri chiziq bilan)` : ''}${h.begona ? ` · ${h.begona} ta nuqta boshqa telefondan — hisoblanmadi` : ''} · bosing — xaritada`

/* ── Bir kunlik yo'l: oyna + xarita ── */
const kun = ref<{ r: any; k: string; h: any; iz: any[]; dokonlar: any[]; toxtashlar: any[]; yuk: boolean; xato: string } | null>(null)
const mapEl = ref<HTMLElement | null>(null)
let xarita: any = null, kunNavbat = 0
async function kunOch(r: any, k: string, majburiy = false) {
  const h = r.kunlar[k] || (majburiy ? { km: 0, uzilish_km: 0, nuqtalar: 0, boshlanish: null, tugash: null } : null); if (!h) return
  const n = ++kunNavbat
  kun.value = { r, k, h, iz: [], dokonlar: [], toxtashlar: [], yuk: true, xato: '' }
  try {
    const j = await tahlilApi.agentMasofa({ dan: k, gacha: k, agent_id: r.id, iz: 1 })
    if (n !== kunNavbat || !kun.value) return
    kun.value.iz = j.iz || []
    kun.value.dokonlar = j.dokonlar || []
    kun.value.toxtashlar = j.toxtashlar || []
  } catch (e: any) { if (n === kunNavbat && kun.value) kun.value.xato = e?.message || "Yo'lni yuklab bo'lmadi" }
  finally { if (n === kunNavbat && kun.value) kun.value.yuk = false }
  if (n === kunNavbat && (kun.value?.iz.length || kun.value?.dokonlar.some((x: any) => x.lat))) { await nextTick(); chiz() }
}
function kunYop() { kunNavbat++; kun.value = null; if (xarita) { xarita.remove(); xarita = null } }
async function chiz() {
  const iz = kun.value?.iz || []
  const dokonlar = (kun.value?.dokonlar || []).filter((x: any) => x.lat != null && x.lng != null)
  const toxtashlar = kun.value?.toxtashlar || []
  if (!mapEl.value || (!iz.length && !dokonlar.length)) return
  const L = (await import('leaflet')).default
  // @ts-ignore
  await import('leaflet/dist/leaflet.css')
  if (xarita) { xarita.remove(); xarita = null }
  if (!mapEl.value) return
  xarita = L.map(mapEl.value, { layers: [fonQatlam(L)] })
  const chegara: [number, number][] = [...iz.map((p: any) => [p[0], p[1]] as [number, number]), ...dokonlar.map((x: any) => [x.lat, x.lng] as [number, number])]
  if (iz.length) yolQatlam(L, iz)
  // To'xtashlar — to'q sariq (bir joyda turgan) va kulrang (GPS kelmagan) halqa
  for (const t of toxtashlar) {
    const gps = t.tur === 'gps_yoq'
    L.circleMarker([t.lat, t.lng], { radius: 13, color: gps ? '#64748b' : '#ea580c', weight: 3, dashArray: gps ? '4 4' : undefined, fillColor: gps ? '#94a3b8' : '#fb923c', fillOpacity: .35 })
      .addTo(xarita).bindTooltip(toxtashMatn(t))
  }
  // Borgan do'konlari — natija rangida, tartib raqami bilan
  dokonlar.forEach((x: any) => {
    const i = kun.value!.dokonlar.indexOf(x) + 1
    const ikon = L.divIcon({ className: 'am-dk-w', html: `<span class="am-dk am-dk--${x.natija}">${i}</span>`, iconSize: [24, 24], iconAnchor: [12, 12] })
    L.marker([x.lat, x.lng], { icon: ikon, zIndexOffset: 500 }).addTo(xarita).bindTooltip(dokonMatn(x, i))
  })
  xarita.fitBounds(chegara, { padding: [24, 24], maxZoom: 16 })
}
function yolQatlam(L: any, iz: any[]) {
  const uzilish = qoida.value.uzilish_daq * 60000
  // Yo'l — uzluksiz bo'laklar; ilova yopiq turgan oraliq (uzilish) — punktir to'g'ri chiziq
  let bolak: [number, number][] = [[iz[0][0], iz[0][1]]]
  const yolChiz = (b: [number, number][]) => { if (b.length > 1) { L.polyline(b, { color: '#4c1d95', weight: 7, opacity: .8 }).addTo(xarita); L.polyline(b, { color: '#8b5cf6', weight: 4 }).addTo(xarita) } }
  for (let i = 1; i < iz.length; i++) {
    const a = iz[i - 1], b = iz[i]
    if (Date.parse(b[2]) - Date.parse(a[2]) > uzilish) {
      yolChiz(bolak); bolak = [[b[0], b[1]]]
      L.polyline([[a[0], a[1]], [b[0], b[1]]], { color: '#8b5cf6', weight: 3, dashArray: '6 8', opacity: .9 }).addTo(xarita)
    } else bolak.push([b[0], b[1]])
  }
  yolChiz(bolak)
  const oxir = iz[iz.length - 1]
  L.circleMarker([iz[0][0], iz[0][1]], { radius: 8, color: '#fff', weight: 3, fillColor: '#10b981', fillOpacity: 1 }).addTo(xarita).bindTooltip(`Boshlanish · ${vaqt(iz[0][2])}`)
  L.circleMarker([oxir[0], oxir[1]], { radius: 8, color: '#fff', weight: 3, fillColor: '#ef4444', fillOpacity: 1 }).addTo(xarita).bindTooltip(`Oxirgi nuqta · ${vaqt(oxir[2])}`)
}
const NATIJA: Record<string, string> = { savdo: 'Savdo bo\'ldi', sotmaslik: 'Sotilmadi', natijasiz: 'Natijasiz (savdo ham, sabab ham yo\'q)' }
const somFmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(v || 0))
const daqFmt = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} soat${m % 60 ? ` ${m % 60} daq` : ''}` : `${m} daq`)
const esc = (s: string) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))
function dokonMatn(x: any, i: number) {
  const dav = x.davomiylik_sek ? ` · ${daqFmt(Math.max(1, Math.round(x.davomiylik_sek / 60)))}` : ''
  const nat = x.natija === 'savdo' ? `Savdo: ${somFmt(x.summa)} so'm` : x.natija === 'sotmaslik' ? `Sotilmadi${x.sabab ? ': ' + esc(x.sabab) : ''}` : NATIJA.natijasiz
  return `<b>${i}. ${esc(x.mijoz_nomi)}</b><br>${vaqt(x.vaqt)}${dav}<br>${nat}`
}
function toxtashMatn(t: any) {
  const sar = t.tur === 'gps_yoq' ? 'GPS kelmagan' : 'Bir joyda turgan'
  const joy = t.yaqin_dokon ? `${esc(t.yaqin_dokon.nomi)} yonida (${t.yaqin_dokon.m} m)` : "do'kon yaqinida emas"
  return `<b>${sar}: ${daqFmt(t.daqiqa)}</b><br>${vaqt(t.boshlanish)}–${t.davom_etmoqda ? 'hozir' : vaqt(t.tugash)}<br>${joy}`
}
const kunSanoq = computed(() => {
  const r = { savdo: 0, sotmaslik: 0, natijasiz: 0, summa: 0 } as Record<string, number>
  for (const x of kun.value?.dokonlar || []) { r[x.natija]++; r.summa += x.summa || 0 }
  return r
})
onUnmounted(() => { if (xarita) { xarita.remove(); xarita = null } })

function excel() {
  const n = kunlar.value.length, R0 = 4, R1 = R0 + rows.value.length - 1
  const vNom = viloyat.value ? viloyatlar.value.find(v => v.id === viloyat.value)?.nomi : ''
  const aNom = agent.value ? agentRoyxat.value.find(a => a.id === agent.value)?.fullname : ''
  const sar: Katak[] = [{ v: 'Agent', s: 'sarlavha' }, ...kunlar.value.map(k => ({ v: sanaRaqami(k), s: 'sana' as const })), { v: 'Jami, km', s: 'sarlavha' }, { v: "O'rtacha, km/kun", s: 'sarlavha' }, { v: 'Yurgan kun', s: 'sarlavha' }]
  const tana: Katak[][] = rows.value.map((r, i) => {
    const y = R0 + i, bosh = ustunNomi(1), oxir = ustunNomi(n)
    return [{ v: r.ism }, ...kunlar.value.map(k => ({ v: r.kunlar[k] ? r.kunlar[k].km : null, s: 'miqdor' as const })),
      { v: r.jami_km, s: 'jamiMiqdor' as const, f: `SUM(${bosh}${y}:${oxir}${y})` }, { v: r.ortacha_km, s: 'miqdor' as const }, { v: r.yurgan_kun, s: 'son' as const }]
  })
  const ost: Katak[] = [{ v: 'Jami', s: 'jamiMatn' }, ...[...kunlar.value, 'j'].map((k, i) => { const x = ustunNomi(1 + i); return { v: k === 'j' ? jami.value.km : jamiKun.value.get(k) || 0, s: 'jamiMiqdor' as const, f: `SUM(${x}${R0}:${x}${R1})` } }),
    { v: jami.value.ortacha_km, s: 'jamiMiqdor' }, { v: jami.value.yurgan_kun, s: 'jamiSon', f: `SUM(${ustunNomi(n + 3)}${R0}:${ustunNomi(n + 3)}${R1})` }]
  xlsxYukla(`Agentlar yurgan masofa ${sanaNom(d.value.dan)}-${sanaNom(d.value.gacha)}.xlsx`, {
    nom: 'Masofa', qotir: { ustun: 1, qator: 3 }, enlar: [24, ...kunlar.value.map(() => 9), 11, 14, 11],
    qatorlar: [[{ v: 'Agentlar yurgan masofa (km)', s: 'nom' }], [{ v: `${sanaNom(d.value.dan)} – ${sanaNom(d.value.gacha)}${vNom ? ' · ' + vNom : ''}${aNom ? ' · ' + aNom : ''} · GPS bo'yicha, har kun alohida`, s: 'izoh' }], sar, ...tana, ost],
  })
}
</script>

<template>
  <div class="pl am">
    <div class="pl-hd">
      <div><h1>Agentlar yurgan masofa</h1><p>Har agent har kuni necha km yurgani — agent ilovasining GPS'idan. Har kun alohida hisoblanadi, bir kunning yo'li keyingi kunga qo'shilmaydi. Katakni bossangiz, o'sha kungi yo'l xaritada ochiladi</p></div>
      <div class="pl-hd-r"><button class="pl-btn pl-btn--p" :disabled="yuklanmoqda || !rows.length" @click="excel">Excel'ga olish</button></div>
    </div>

    <div class="pl-fil">
      <input v-model="dan" type="date" :max="gacha || B" aria-label="Boshlanish sanasi"/><span class="pl-mut">—</span><input v-model="gacha" type="date" :min="dan" :max="B" aria-label="Tugash sanasi"/>
      <button class="pl-btn pl-btn--p" :disabled="yuklanmoqda" @click="yukla">Ko'rsatish</button>
      <div class="pl-seg"><button v-for="x in DAVRLAR" :key="x.nom" :class="{ on: d && d.dan === x.dan && d.gacha === x.gacha }" @click="davr(x)">{{ x.nom }}</button></div>
      <Tanlov ikon="hudud" v-model="viloyat" aria-label="Viloyat" @change="yukla"><option value="">Barcha viloyatlar</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov>
      <Tanlov ikon="agent" v-model="agent" aria-label="Agent" @change="yukla"><option value="">Barcha agentlar</option><option v-for="a in agentRoyxat" :key="a.id" :value="a.id">{{ a.fullname }}</option></Tanlov>
      <label class="am-ch"><input v-model="boshlar" type="checkbox"/> GPS'i yo'q agentlar ham</label>
    </div>

    <p v-if="xato" class="pl-err">{{ xato }}</p>
    <p v-if="d?.kesildi" class="ogoh-tasma">Nuqtalar juda ko'p — natija to'liq emas. Davrni qisqartiring yoki bitta agentni tanlang.</p>

    <div v-if="d" class="pl-kpi">
      <div class="pl-k"><small>Jami yurilgan</small><b>{{ fmtKm(jami.km) }} km</b><em>{{ jami.yurgan_agent }} agent · {{ kunlar.length }} kun</em></div>
      <div class="pl-k"><small>Kuniga o'rtacha</small><b>{{ fmtKm(jami.ortacha_km) }} km</b><em>bir agent bir ish kunida · {{ jami.yurgan_kun }} ish kuni</em></div>
      <div class="pl-k"><small>Eng ko'p yurilgan kun</small><b>{{ jami.eng_kop ? fmtKm(jami.eng_kop.km) + ' km' : '—' }}</b><em>{{ jami.eng_kop ? `${jami.eng_kop.ism} · ${sanaNom(jami.eng_kop.kun)}` : 'bu davrda harakat yo\'q' }}</em></div>
      <div class="pl-k" :class="{ 'pl-k--warn': jami.uzilish_km > 0 }"><small>Ilova yopiq paytdagi</small><b>{{ fmtKm(jami.uzilish_km) }} km</b><em>to'g'ri chiziq bilan qo'shilgan — haqiqiy yo'l uzunroq</em></div>
    </div>

    <div class="pl-card am-w" :class="{ xira: yuklanmoqda && d }">
      <table v-if="rows.length" class="am-t">
        <thead>
          <tr>
            <th class="ag">Agent</th>
            <th v-for="k in kunlar" :key="k" class="kn" :class="{ dam: hafta(k) === 'Ya' }">{{ kunNom(k) }}<small>{{ hafta(k) }}</small></th>
            <th class="r jm">Jami</th><th class="r">O'rtacha</th><th class="r">Kun</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r.id" :class="{ nofaol: !r.faol }">
            <td class="ag">{{ r.ism }}<small v-if="!r.faol"> · faol emas</small></td>
            <td v-for="k in kunlar" :key="k" class="r" :class="{ bor: r.kunlar[k], uz: r.kunlar[k]?.uzilish_km > 0 }" :title="r.kunlar[k] ? izoh(r.kunlar[k]) : ''" @click="kunOch(r, k)">
              <template v-if="r.kunlar[k]">{{ fmtKm(r.kunlar[k].km) }}</template>
            </td>
            <td class="r jm">{{ fmtKm(r.jami_km) }}</td>
            <td class="r">{{ r.yurgan_kun ? fmtKm(r.ortacha_km) : '' }}</td>
            <td class="r">{{ r.yurgan_kun || '' }}</td>
          </tr>
        </tbody>
        <tfoot><tr>
          <td class="ag">Jami</td>
          <td v-for="k in kunlar" :key="k" class="r">{{ jamiKun.get(k) ? fmtKm(jamiKun.get(k)!) : '' }}</td>
          <td class="r jm">{{ fmtKm(jami.km) }}</td><td class="r">{{ jami.yurgan_kun ? fmtKm(jami.ortacha_km) : '' }}</td><td class="r">{{ jami.yurgan_kun || '' }}</td>
        </tr></tfoot>
      </table>
      <div v-else class="pl-bosh"><Skelet v-if="yuklanmoqda"/><template v-else><b>Bu davrda GPS ma'lumoti yo'q</b>Agent ilovani ochganda joylashuvga ruxsat bergan bo'lishi kerak. Boshqa davr yoki agentni tanlab ko'ring.</template></div>
    </div>

    <details class="am-qoida">
      <summary>Qanday hisoblanadi?</summary>
      <ul>
        <li>Masofa agent ilovasi yuborgan GPS nuqtalaridan olinadi. Ilova nuqtani faqat ochiq paytda yuboradi.</li>
        <li>Har kun alohida: 00:00 dan 23:59 gacha (Toshkent vaqti). Ertasi kuni hisob noldan boshlanadi.</li>
        <li>Bir joyda turganda GPS "titrashi" hisobga olinmaydi: masofa {{ qoida.langar_m }} m dan uzoqlashgandagina qo'shiladi. {{ qoida.max_tezlik_kmh }} km/soatdan tez "sakrash" GPS xatosi deb tashlanadi.</li>
        <li>Agent mijozlari joylashgan hudud markazidan {{ qoida.begona_km }} km dan uzoq nuqtalar hisoblanmaydi: odatda ular agent logini ochilgan boshqa telefondan (masalan, ofisdan) keladi.</li>
        <li>Ilova {{ qoida.uzilish_daq }} daqiqadan ko'p yopiq turgan bo'lsa, ikki nuqta orasi to'g'ri chiziq bilan qo'shiladi — haqiqiy yo'l bundan uzunroq bo'lishi mumkin. Bunday kunlar jadvalda burchakdagi sariq belgi bilan, xaritada punktir chiziq bilan ko'rsatiladi.</li>
      </ul>
    </details>

    <div v-if="kun" class="pl-ov" @mousedown.self="kunYop">
      <div class="pl-m pl-m--keng">
        <div class="pl-m-hd">
          <div><h3>{{ kun.r.ism }} · {{ sanaNom(kun.k) }}</h3><p>{{ fmtKm(kun.h.km) }} km · {{ vaqt(kun.h.boshlanish) }}–{{ vaqt(kun.h.tugash) }} · {{ kun.h.nuqtalar }} ta GPS nuqta<template v-if="kun.h.tashlandi"> · {{ kun.h.tashlandi }} ta xato nuqta tashlandi</template></p></div>
          <button class="pl-m-x" aria-label="Yopish" @click="kunYop">×</button>
        </div>
        <div class="pl-m-bd">
          <p v-if="kun.h.uzilish_km" class="ogoh-tasma">Ilova {{ kun.h.uzilish_soni }} marta {{ qoida.uzilish_daq }} daqiqadan ko'p yopiq turgan: shu oraliqlardagi {{ fmtKm(kun.h.uzilish_km) }} km to'g'ri chiziq bilan qo'shildi (xaritada punktir).</p>
          <p v-if="kun.h.begona" class="ogoh-tasma">{{ kun.h.begona }} ta nuqta agent ish hududidan {{ qoida.begona_km }} km dan uzoqda — uning logini boshqa telefonda ham ochilgan ko'rinadi. Ular km ga qo'shilmadi.</p>
          <p v-if="kun.xato" class="pl-err">{{ kun.xato }}</p>
          <Skelet v-if="kun.yuk" tur="karta" :qator="1"/>
          <p v-if="!kun.yuk && !kun.xato && !kun.iz.length && !kun.dokonlar.length" class="pl-mut">Bu kunda GPS yo'li ham, tashrif ham yo'q.</p>
          <div v-show="!kun.yuk && (kun.iz.length || kun.dokonlar.length)" ref="mapEl" class="am-map"/>
          <div v-if="kun.iz.length || kun.dokonlar.length" class="am-leg">
            <span v-if="kun.iz.length"><i class="yol"/>Yurgan yo'li</span><span v-if="kun.iz.length"><i class="pkt"/>Ilova yopiq bo'lgan oraliq</span>
            <span v-if="kun.iz.length"><i class="a"/>Boshlanish</span><span v-if="kun.iz.length"><i class="b"/>Oxirgi nuqta</span>
            <span><b class="am-dk am-dk--savdo">1</b>Savdo bo'ldi</span><span><b class="am-dk am-dk--sotmaslik">2</b>Sotilmadi</span><span><b class="am-dk am-dk--natijasiz">3</b>Natijasiz</span>
            <span><i class="tx"/>1 soatdan ko'p turgan</span><span><i class="tx gps"/>1 soatdan ko'p GPS yo'q</span>
          </div>

          <template v-if="!kun.yuk && kun.dokonlar.length">
            <div class="am-kn-sar">
              <b>{{ kun.dokonlar.length }} ta do'konga bordi</b>
              <span class="am-tg am-tg--savdo">savdo {{ kunSanoq.savdo }}</span>
              <span class="am-tg am-tg--sotmaslik">sotilmadi {{ kunSanoq.sotmaslik }}</span>
              <span class="am-tg am-tg--natijasiz">natijasiz {{ kunSanoq.natijasiz }}</span>
              <span class="pl-mut">· {{ somFmt(kunSanoq.summa) }} so'm</span>
            </div>
            <table class="am-kt">
              <thead><tr><th>#</th><th>Vaqt</th><th>Do'kon</th><th class="r">Turdi</th><th>Natija</th><th class="r">Summa</th></tr></thead>
              <tbody>
                <tr v-for="(x, i) in kun.dokonlar" :key="x.mijoz_id">
                  <td class="pl-mut">{{ i + 1 }}</td>
                  <td>{{ vaqt(x.vaqt) }}</td>
                  <td>{{ x.mijoz_nomi }}<small v-if="!x.tashrif" class="pl-mut" title="Check-in qilinmagan: faqat sotuv yoki sabab yozilgan"> · check-in yo'q</small><small v-if="x.lat == null" class="pl-mut"> · joyi noma'lum</small></td>
                  <td class="r">{{ x.davomiylik_sek ? daqFmt(Math.max(1, Math.round(x.davomiylik_sek / 60))) : '—' }}</td>
                  <td><span class="am-tg" :class="'am-tg--' + x.natija">{{ x.natija === 'savdo' ? 'Savdo' : x.natija === 'sotmaslik' ? 'Sotilmadi' : 'Natijasiz' }}</span><small v-if="x.sabab" class="pl-mut"> {{ x.sabab }}</small></td>
                  <td class="r">{{ x.summa ? somFmt(x.summa) : '' }}</td>
                </tr>
              </tbody>
            </table>
          </template>
          <template v-if="!kun.yuk && kun.toxtashlar.length">
            <div class="am-kn-sar"><b>1 soatdan ko'p to'xtashlar: {{ kun.toxtashlar.length }}</b></div>
            <ul class="am-tx-l">
              <li v-for="t in kun.toxtashlar" :key="t.kalit">
                <i class="tx" :class="{ gps: t.tur === 'gps_yoq' }"/>
                <b>{{ vaqt(t.boshlanish) }}–{{ t.davom_etmoqda ? 'hozir' : vaqt(t.tugash) }}</b> · {{ daqFmt(t.daqiqa) }} ·
                {{ t.tur === 'gps_yoq' ? 'GPS kelmagan' : 'bir joyda turgan' }} ·
                <span class="pl-mut">{{ t.yaqin_dokon ? `${t.yaqin_dokon.nomi} yonida (${t.yaqin_dokon.m} m)` : "do'kon yaqinida emas" }}</span>
              </li>
            </ul>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.am-ch { display:inline-flex; align-items:center; gap:6px; font-size:13px; cursor:pointer; white-space:nowrap; }
.xira { opacity:.55; }
.am-w { overflow:auto; max-height:calc(100vh - 360px); min-height:160px; }
.am-t { border-collapse:separate; border-spacing:0; font-size:13px; font-variant-numeric:tabular-nums; }
.am-t th, .am-t td { padding:8px 11px; border-bottom:1px solid var(--line); border-left:1px solid var(--line); white-space:nowrap; background:var(--surface, #fff); }
.am-t .r { text-align:right; }
.am-t thead th { position:sticky; top:0; z-index:2; height:36px; padding-top:0; padding-bottom:0; font-size:12px; font-weight:700; color:var(--ink2); background:var(--hov, #f3f1f9); }
.am-t .kn { text-align:center; min-width:58px; } .am-t .kn small { margin-left:5px; font-weight:500; color:var(--mut); } .am-t .dam { color:#dc2626; }
.am-t .ag { position:sticky; left:0; z-index:1; min-width:160px; font-weight:600; text-align:left; border-left:0; border-right:2px solid var(--line); } .am-t thead .ag { z-index:4; }
.am-t .ag small { font-weight:500; color:var(--mut); }
.am-t .jm { font-weight:700; background:var(--acc-soft, #f5f3ff); }
.am-t tfoot td { position:sticky; bottom:0; z-index:1; font-weight:700; background:var(--hov, #f3f1f9); border-top:1.5px solid var(--line); } .am-t tfoot .ag { z-index:3; }
.am-t .bor { cursor:pointer; position:relative; } .am-t .bor:hover { background:var(--acc-soft, #f5f3ff); color:var(--acc-ink, #6d28d9); }
.am-t .uz::after { content:''; position:absolute; top:4px; right:4px; width:6px; height:6px; border-radius:50%; background:#d97706; }
.am-t .nofaol td { color:var(--mut); }
.am-qoida { font-size:12.5px; color:var(--mut); } .am-qoida summary { cursor:pointer; font-weight:600; color:var(--ink2); }
.am-qoida ul { margin:8px 0 0; padding-left:18px; display:flex; flex-direction:column; gap:4px; }
.am-map { height:460px; border-radius:12px; overflow:hidden; border:1px solid var(--line); }
.am-leg { display:flex; flex-wrap:wrap; gap:14px; font-size:12px; color:var(--mut); }
.am-leg span { display:inline-flex; align-items:center; gap:6px; }
.am-leg i { display:inline-block; width:18px; height:4px; border-radius:2px; background:#8b5cf6; }
.am-leg i.pkt { background:repeating-linear-gradient(90deg, #8b5cf6 0 5px, transparent 5px 9px); }
.am-leg i.tx, .am-tx-l i.tx { width:12px; height:12px; border-radius:50%; background:rgba(251,146,60,.4); border:2.5px solid #ea580c; }
.am-leg i.tx.gps, .am-tx-l i.tx.gps { background:rgba(148,163,184,.4); border:2.5px dashed #64748b; }
.am-leg b.am-dk { width:18px; height:18px; font-size:10px; border-width:1.5px; }
:deep(.am-dk-w) { background:none; border:0; }
.am-dk, :deep(.am-dk) { display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; border-radius:50%; border:2px solid #fff; box-shadow:0 1px 4px rgba(0,0,0,.35); color:#fff; font:700 11px/1 system-ui, sans-serif; }
.am-dk--savdo, :deep(.am-dk--savdo) { background:#16a34a; }
.am-dk--sotmaslik, :deep(.am-dk--sotmaslik) { background:#d97706; }
.am-dk--natijasiz, :deep(.am-dk--natijasiz) { background:#64748b; }
.am-kn-sar { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-top:14px; font-size:13.5px; }
.am-tg { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11.5px; font-weight:600; }
.am-tg--savdo { background:#dcfce7; color:#15803d; } .am-tg--sotmaslik { background:#fef3c7; color:#b45309; } .am-tg--natijasiz { background:#f1f5f9; color:#475569; }
.am-kt { width:100%; border-collapse:collapse; font-size:13px; margin-top:8px; font-variant-numeric:tabular-nums; }
.am-kt th, .am-kt td { padding:6px 8px; border-bottom:1px solid var(--line); text-align:left; } .am-kt .r { text-align:right; }
.am-kt th { font-size:12px; color:var(--mut); font-weight:600; }
.am-tx-l { list-style:none; margin:8px 0 0; padding:0; display:flex; flex-direction:column; gap:6px; font-size:13px; }
.am-tx-l li { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.am-leg i.a, .am-leg i.b { width:10px; height:10px; border-radius:50%; background:#10b981; } .am-leg i.b { background:#ef4444; }
</style>
