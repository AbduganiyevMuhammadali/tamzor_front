<script setup lang="ts">
/* Tizimdagi YAGONA tanlov (select) komponenti — sahifalarda to'g'ridan-to'g'ri <select> yozilmaydi.

     <Tanlov v-model="agent" ikon="agent" @change="filtr">
       <option value="">Barcha agentlar</option>
       <AgentOptlar :royxat="agentlar"/>
     </Tanlov>

   Ichida oddiy <option>/<optgroup> yoziladi, v-model / @change / :disabled / class — oddiy select'dagidek ishlaydi:
   ildizda native <select> turadi (qiymat, validatsiya, label, aria), ro'yxat esa o'zimizning oynada ochiladi.
   Variant matni "Nom · qo'shimcha" yoki "Nom — qo'shimcha" bo'lsa, qo'shimcha qismi o'ngda kulrang chiqadi.
   `ikon` — utils/ikonlar.ts kalitlaridan biri; ro'yxat 8 tadan oshsa qidiruv o'zi paydo bo'ladi.
   Telefonda (sensorli ekran) qurilmaning o'z tanlovi ochiladi. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { IKONLAR } from '@/utils/ikonlar'

type Variant = { i: number; nom: string; izoh: string; guruh: string; ochiq: boolean; bosh: boolean; kalit: string }

const props = withDefaults(defineProps<{ modelValue?: any; ikon?: string }>(), { modelValue: undefined, ikon: 'royxat' })
const emit = defineEmits<{ 'update:modelValue': [any] }>()
const model = computed({ get: () => props.modelValue, set: (v) => emit('update:modelValue', v) })

const AVATARLI =new Set(['agent', 'dostavchi'])
const ikonaHtml = (k: string) => IKONLAR[k] || IKONLAR.royxat || ''

const el = ref<HTMLSelectElement | null>(null)
const oyna = ref<HTMLElement | null>(null)
const qidirEl = ref<HTMLInputElement | null>(null)
const ochiq = ref(false)
const tungi = ref(false)
const tor = ref(false)          // tor maydonda chap ikonka chizilmaydi — matnga joy qolsin
const qator = ref<Variant[]>([])
const matn = ref('')
const faol = ref(-1)            // klaviatura turgan qator (korinadi ichidagi indeks)
const joriy = ref(-1)           // tanlangan option indeksi
const joy = ref<Record<string, string>>({})
const tepaga = ref(false)
const oynaId = 'tnl-' + useId()
const CHEGARA = 300             // bir yo'la chiziladigan variantlar

/* ── Yopiq holat ko'rinishi ── */
const uri = (ichi: string, rang: string, q = 2) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='${rang}' stroke-width='${q}' stroke-linecap='round' stroke-linejoin='round'>${ichi.replace(/"/g, "'")}</svg>`)}")`
const qiymatli = computed(() => props.modelValue !== '' && props.modelValue !== null && props.modelValue !== undefined && props.modelValue !== 'all' && props.modelValue !== 'bari')
const korinish = computed(() => {
  const strelka = uri(ochiq.value ? '<path d="m6 15 6-6 6 6"/>' : '<path d="m6 9 6 6 6-6"/>', ochiq.value ? '#7c3aed' : '#94a3b8', 2.4)
  const ikona = uri(ikonaHtml(props.ikon), qiymatli.value || ochiq.value ? '#8b5cf6' : '#94a3b8')
  return tor.value
    ? { backgroundImage: strelka, backgroundRepeat: 'no-repeat', backgroundSize: '13px', backgroundPosition: 'right 8px center', paddingRight: '24px' }
    : {
        backgroundImage: `${ikona}, ${strelka}`, backgroundRepeat: 'no-repeat', backgroundSize: '16px, 14px',
        backgroundPosition: 'left 10px center, right 10px center', paddingLeft: '33px', paddingRight: '29px',
      }
})

/* ── Variantlar (native option'lardan o'qiladi) ── */
// Vue :value ni _value da saqlaydi (null va obyektlar ham shu yerda)
const qiymat = (o: HTMLOptionElement) => ('_value' in o ? (o as any)._value : o.value)
const toza = (s: string) => s.replace(/\s+/g, ' ').trim()
const kalitla = (s: string) => s.toLowerCase().replace(/['’‘ʻʼ`´]/g, '')
function oqi() {
  const s = el.value
  if (!s) return
  joriy.value = s.selectedIndex
  qator.value = [...s.options].filter(o => !o.hidden).map((o) => {
    const t = toza(o.label || o.text)
    const nuqta = t.indexOf(' · ')
    const chiziq = t.indexOf(' — ')
    const b = nuqta > 0 ? nuqta : chiziq > 0 ? chiziq : -1
    const v = qiymat(o)
    const g = o.parentElement instanceof HTMLOptGroupElement ? o.parentElement : null
    return {
      i: o.index, nom: b > 0 ? t.slice(0, b) : t, izoh: b > 0 ? t.slice(b + 3) : '', guruh: g?.label || '',
      ochiq: !o.disabled && !g?.disabled, bosh: v === '' || v === null || v === 'all' || v === 'bari', kalit: kalitla(t),
    }
  })
}
const qidiruvli = computed(() => qator.value.length > 8)
const topilgan = computed(() => {
  const soz = kalitla(matn.value).split(/\s+/).filter(Boolean)
  if (!soz.length) return qator.value
  // Avval nomi shu harfdan boshlanganlar; optgroup'dagilar o'z guruhida qoladi
  const daraja = (q: Variant) => (q.guruh ? 2 : 0) + (q.kalit.startsWith(soz[0] || '') ? 0 : 1)
  return qator.value.filter(q => soz.every(z => q.kalit.includes(z))).sort((x, y) => daraja(x) - daraja(y))
})
const korinadi = computed(() => topilgan.value.slice(0, CHEGARA))

function harflar(nom: string) {
  const s = nom.replace(/\(.*?\)/g, '').split(/\s+/).filter(Boolean)
  return ((s[0]?.[0] || '') + (s[1]?.[0] || '')).toUpperCase() || '?'
}
/* Pul joyi: kassa/usul nomidan naqd, karta yoki bank ekanini ko'rsatamiz */
function qatorIkona(q: Variant) {
  if (q.bosh || (props.ikon !== 'kassa' && props.ikon !== 'usul')) return props.ikon
  const t = q.kalit
  if (/plastik|karta|humo|uzcard|click|payme/.test(t)) return 'karta'
  if (/bank|naqtsiz|pulsiz|otkazma/.test(t)) return 'bank'
  if (/naqd|naqt/.test(t)) return 'naqd'
  return 'kassa'
}
function holatRangi(q: Variant) {
  const t = q.kalit
  if (/nofaol|faol emas/.test(t)) return '#94a3b8'
  if (/bekor|rad|blok|brak|sotmas/.test(t)) return '#ef4444'
  if (/ulanmagan|qamralmagan|qoralama|kut|ochiq|jarayon/.test(t)) return '#f59e0b'
  if (/faol|ulangan|tasdiq|savdo|qamralgan|yaroqli|yetkaz/.test(t)) return '#10b981'
  return '#8b5cf6'
}

/* ── Ochish / yopish ── */
function joylash() {
  const s = el.value
  if (!s) return
  const r = s.getBoundingClientRect()
  if (!r.width || r.bottom < 0 || r.top > innerHeight) { yop(false); return }
  const en = Math.min(Math.max(r.width, qidiruvli.value ? 260 : 200), innerWidth - 16)
  const past = innerHeight - r.bottom - 14
  const yuqori = r.top - 14
  const kerak = Math.min(qator.value.length * 40 + (qidiruvli.value ? 56 : 12), 380)
  tepaga.value = past < kerak && yuqori > past
  joy.value = {
    left: Math.max(8, Math.min(r.left, innerWidth - 8 - en)) + 'px',
    minWidth: en + 'px',
    maxWidth: Math.min(Math.max(en, 440), innerWidth - 16) + 'px',
    maxHeight: Math.max(160, Math.min(380, tepaga.value ? yuqori : past)) + 'px',
    ...(tepaga.value ? { bottom: innerHeight - r.top + 6 + 'px' } : { top: r.bottom + 6 + 'px' }),
  }
}
/* Kontentga qarab kengaygan oyna o'ng chetdan chiqib ketmasin */
function chetgaTegmasin() {
  const o = oyna.value
  if (!o) return
  const ortiqcha = o.offsetLeft + o.offsetWidth + 8 - innerWidth
  if (ortiqcha > 0) joy.value = { ...joy.value, left: Math.max(8, o.offsetLeft - ortiqcha) + 'px' }
}
const sensorli = () => matchMedia('(pointer: coarse)').matches
let kuzat: MutationObserver | null = null
async function och(boshHarf = '') {
  const s = el.value
  if (!s || s.disabled || ochiq.value) return
  tungi.value = !!s.closest('.shell.dark') || !!document.querySelector('.shell.dark')
  matn.value = boshHarf
  oqi()
  ochiq.value = true
  joylash()
  faol.value = boshHarf ? birinchiOchiq() : korinadi.value.findIndex(q => q.i === joriy.value)
  if (faol.value < 0) faol.value = birinchiOchiq()
  await nextTick()
  chetgaTegmasin()
  ;(qidirEl.value || oyna.value)?.focus({ preventScroll: true })
  korsat('center')
  kuzat = new MutationObserver(oqi)
  kuzat.observe(s, { childList: true, subtree: true, characterData: true })
  addEventListener('scroll', aylandi, true)
  addEventListener('resize', joylash)
}
function yop(fokus = true) {
  if (!ochiq.value) return
  ochiq.value = false
  kuzat?.disconnect(); kuzat = null
  removeEventListener('scroll', aylandi, true)
  removeEventListener('resize', joylash)
  if (fokus) el.value?.focus({ preventScroll: true })
}
function aylandi(e: Event) { if (!oyna.value?.contains(e.target as Node)) joylash() }

async function tanla(q?: Variant) {
  const s = el.value
  if (!q || !q.ochiq || !s) return
  const ozgardi = s.selectedIndex !== q.i
  if (ozgardi) s.selectedIndex = q.i
  yop()
  if (!ozgardi) return
  s.dispatchEvent(new Event('input', { bubbles: true }))
  s.dispatchEvent(new Event('change', { bubbles: true }))
}
/* Sahifa tanlovni darrov qaytarib qo'ysa ("+ Tovar qo'shish…" kabi) maydon ham shu qiymatga qaytadi */
async function moslash() {
  await nextTick(); await nextTick()
  const s = el.value
  if (!s || props.modelValue === undefined) return
  const bir = (o: HTMLOptionElement | undefined) => {
    const v = o && qiymat(o)
    return !!o && (v === props.modelValue || String(v ?? '') === String(props.modelValue ?? ''))
  }
  if (bir(s.options[s.selectedIndex])) return
  const i = [...s.options].findIndex(bir)
  if (i >= 0) s.selectedIndex = i
}

/* ── Klaviatura ── */
const birinchiOchiq = () => korinadi.value.findIndex(q => q.ochiq)
function yur(qadam: number) {
  const n = korinadi.value.length
  if (!n) return
  let i = faol.value
  for (let k = 0; k < n; k++) {
    i = (i + qadam + n) % n
    if (korinadi.value[i]?.ochiq) { faol.value = i; break }
  }
  korsat()
}
function korsat(block: ScrollLogicalPosition = 'nearest') {
  nextTick(() => oyna.value?.querySelector('.tnl-q--faol')?.scrollIntoView({ block }))
}
watch(matn, () => { if (ochiq.value) { faol.value = birinchiOchiq(); korsat() } })

function bosildi(e: MouseEvent) {
  if (e.button !== 0 || sensorli()) return
  e.preventDefault()
  if (ochiq.value) { yop(); return }
  el.value?.focus({ preventScroll: true })
  och()
}
function yopiqTugma(e: KeyboardEvent) {
  if (ochiq.value || e.ctrlKey || e.metaKey) return
  const harf = e.key.length === 1 && e.key !== ' ' && !e.altKey
  if (!harf && !['ArrowDown', 'ArrowUp', 'Enter', ' ', 'F4'].includes(e.key)) return
  e.preventDefault()
  och(harf && (el.value?.options.length || 0) > 8 ? e.key : '')
}
function ochiqTugma(e: KeyboardEvent) {
  e.stopPropagation()             // Esc ostidagi modalni yopib yubormasin
  const b: Record<string, () => void> = {
    ArrowDown: () => yur(1), ArrowUp: () => yur(-1), Escape: () => yop(), Tab: () => yop(),
    Enter: () => tanla(korinadi.value[faol.value]),
  }
  if (!qidiruvli.value) {
    b[' '] = () => tanla(korinadi.value[faol.value])
    b.Home = () => { faol.value = -1; yur(1) }
    b.End = () => { faol.value = 0; yur(-1) }
    if (!b[e.key] && e.key.length === 1) {
      const k = kalitla(e.key)
      const n = korinadi.value.length
      for (let d = 1; d <= n; d++) {
        const i = (faol.value + d + n) % n
        const q = korinadi.value[i]
        if (q?.ochiq && q.kalit.startsWith(k)) { faol.value = i; korsat(); break }
      }
    }
  }
  const amal = b[e.key]
  if (amal) { e.preventDefault(); amal() }
}

let olcha: ResizeObserver | null = null
onMounted(() => {
  olcha = new ResizeObserver(() => { const w = el.value?.offsetWidth; if (w) tor.value = w < 96 })
  if (el.value) olcha.observe(el.value)
})
onBeforeUnmount(() => { yop(false); olcha?.disconnect() })
defineExpose({ focus: () => el.value?.focus(), och, el })
</script>

<template>
  <select
    ref="el" v-model="model" class="tanlov" :class="{ 'tanlov--ochiq': ochiq }" :style="korinish"
    aria-haspopup="listbox" :aria-expanded="ochiq" :aria-controls="ochiq ? oynaId : undefined"
    @mousedown="bosildi" @keydown="yopiqTugma" @change="moslash"
  >
    <slot/>
    <Teleport v-if="ochiq" to="body">
      <div class="tnl" :class="{ 'tnl--tun': tungi }" @mousedown.stop @click.stop @pointerdown.stop @change.stop @input.stop>
        <div class="tnl-orqa" @mousedown.prevent="yop()" @contextmenu.prevent="yop()"/>
        <div
          :id="oynaId" ref="oyna" class="tnl-oyna" :class="{ 'tnl-oyna--tepa': tepaga }" :style="joy"
          role="listbox" tabindex="-1" :aria-activedescendant="faol >= 0 ? `${oynaId}-${faol}` : undefined" @keydown="ochiqTugma"
        >
          <div v-if="qidiruvli" class="tnl-qidir">
            <svg viewBox="0 0 24 24" v-html="IKONLAR.qidir"/>
            <input ref="qidirEl" v-model="matn" type="text" placeholder="Qidirish…" autocomplete="off" spellcheck="false" aria-label="Ro'yxatdan qidirish"/>
            <i>{{ topilgan.length }}</i>
          </div>
          <div class="tnl-royxat">
            <template v-for="(q, n) in korinadi" :key="q.i">
              <div v-if="q.guruh && q.guruh !== korinadi[n - 1]?.guruh" class="tnl-guruh">{{ q.guruh }}</div>
              <div
                :id="`${oynaId}-${n}`" class="tnl-q" role="option" :aria-selected="q.i === joriy" :aria-disabled="!q.ochiq"
                :class="{ 'tnl-q--faol': n === faol, 'tnl-q--on': q.i === joriy, 'tnl-q--bosh': q.bosh, 'tnl-q--yopiq': !q.ochiq }"
                @mousemove="q.ochiq && (faol = n)" @mousedown.prevent @click="tanla(q)"
              >
                <span v-if="ikon === 'holat' && !q.bosh" class="tnl-ik tnl-ik--nuqta"><i :style="{ background: holatRangi(q) }"/></span>
                <span v-else-if="AVATARLI.has(ikon) && !q.bosh" class="tnl-ik tnl-ik--av">{{ harflar(q.nom) }}</span>
                <span v-else class="tnl-ik"><svg viewBox="0 0 24 24" v-html="ikonaHtml(qatorIkona(q))"/></span>
                <span class="tnl-nom">{{ q.nom }}</span>
                <span v-if="q.izoh" class="tnl-izoh">{{ q.izoh }}</span>
                <svg v-if="q.i === joriy" class="tnl-belgi" viewBox="0 0 24 24" v-html="IKONLAR.belgi"/>
              </div>
            </template>
            <div v-if="!korinadi.length" class="tnl-yoq">{{ matn ? `"${matn}" topilmadi` : 'Ro\'yxat bo\'sh' }}</div>
            <div v-else-if="topilgan.length > CHEGARA" class="tnl-yoq">Yana {{ topilgan.length - CHEGARA }} ta — qidiruvdan toping</div>
          </div>
        </div>
      </div>
    </Teleport>
  </select>
</template>

<style>
/* Oyna <body> ga chiqadi — .shell tokenlari u yerda yo'q, shuning uchun ranglar shu yerda */
.tanlov { font-family:inherit; -webkit-appearance:none; appearance:none; cursor:pointer; text-overflow:ellipsis; white-space:nowrap; overflow:hidden; }
.tanlov:disabled { cursor:not-allowed; }
.tanlov--ochiq { border-color:#8b5cf6 !important; box-shadow:0 0 0 3px rgba(139,92,246,.14) !important; }
.tanlov:focus-visible { border-color:#8b5cf6; box-shadow:0 0 0 3px rgba(139,92,246,.14); outline:none; }

.tnl { --t-bg:#fff; --t-brd:#e5e1f0; --t-ink:#1e1b2e; --t-mut:#7c768f; --t-hov:#f5f3ff; --t-ik:#f3f0fb; --t-ikc:#7c3aed; --t-on:#6d28d9; position:fixed; inset:0; z-index:100000; font-family:inherit; }
.tnl--tun { --t-bg:#1e1a2e; --t-brd:#3a3352; --t-ink:#ece9f6; --t-mut:#9c95b3; --t-hov:#2c2544; --t-ik:#2c2544; --t-ikc:#c4b5fd; --t-on:#c4b5fd; }
.tnl-orqa { position:absolute; inset:0; }
.tnl-oyna { position:absolute; display:flex; flex-direction:column; width:max-content; box-sizing:border-box; background:var(--t-bg); color:var(--t-ink); border:1px solid var(--t-brd); border-radius:14px; box-shadow:0 18px 48px -12px rgba(46,16,101,.28), 0 4px 12px rgba(46,16,101,.08); overflow:hidden; outline:none; transform-origin:top; animation:tnl-och .14s ease-out; }
.tnl-oyna--tepa { transform-origin:bottom; }
@keyframes tnl-och { from { opacity:0; transform:scale(.98) translateY(-4px); } }
@media (prefers-reduced-motion: reduce) { .tnl-oyna { animation:none; } }
.tnl-qidir { display:flex; align-items:center; gap:8px; padding:0 13px; height:44px; flex-shrink:0; border-bottom:1px solid var(--t-brd); }
.tnl-qidir svg { width:16px; height:16px; flex-shrink:0; fill:none; stroke:var(--t-mut); stroke-width:2; stroke-linecap:round; }
.tnl-qidir input { flex:1; min-width:0; width:100%; height:100%; padding:0; border:0; outline:0; background:none; color:inherit; font:inherit; font-size:13.5px; }
.tnl-qidir input::placeholder { color:var(--t-mut); }
.tnl-qidir i { font-style:normal; font-size:11.5px; color:var(--t-mut); font-variant-numeric:tabular-nums; }
.tnl-royxat { flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:6px; scrollbar-width:thin; }
.tnl-guruh { padding:9px 10px 5px; font-size:11.5px; font-weight:700; color:var(--t-mut); }
.tnl-q { display:flex; align-items:center; gap:10px; min-height:38px; padding:4px 10px 4px 6px; box-sizing:border-box; border-radius:9px; font-size:13.5px; line-height:1.3; cursor:pointer; user-select:none; }
.tnl-q--faol { background:var(--t-hov); }
.tnl-q--on .tnl-nom { font-weight:700; color:var(--t-on); }
.tnl-q--bosh:not(.tnl-q--on) .tnl-nom { color:var(--t-mut); }
.tnl-q--yopiq { opacity:.45; cursor:not-allowed; }
.tnl-ik { display:grid; place-items:center; width:28px; height:28px; flex-shrink:0; border-radius:8px; background:var(--t-ik); color:var(--t-ikc); }
.tnl-q--bosh .tnl-ik { color:var(--t-mut); }
.tnl-ik svg { width:16px; height:16px; fill:none; stroke:currentColor; stroke-width:1.75; stroke-linecap:round; stroke-linejoin:round; }
.tnl-ik--av { border-radius:50%; font-size:10.5px; font-weight:700; }
.tnl-ik--nuqta { background:none; }
.tnl-ik--nuqta i { width:9px; height:9px; border-radius:50%; }
.tnl-nom { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.tnl-izoh { flex-shrink:0; max-width:55%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12px; color:var(--t-mut); font-variant-numeric:tabular-nums; }
.tnl-belgi { width:16px; height:16px; flex-shrink:0; fill:none; stroke:var(--t-on); stroke-width:2.4; stroke-linecap:round; stroke-linejoin:round; }
.tnl-yoq { padding:14px 10px; text-align:center; font-size:12.5px; color:var(--t-mut); }
</style>
