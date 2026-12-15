<script setup lang="ts">
/* DALOLATNOMA TOPSHIRUVCHISI (backend §38) — faqat Admin.
     GET   /sozlama/topshiruvchi → { nomi, imzo }   (imzo: '/uploads/…' | null)
     PATCH /sozlama/topshiruvchi — multipart: nomi, imzo (fayl — faqat yangi imzo tanlangan bo'lsa)
   Imzo chiziladi (oq fondagi canvas) yoki rasm sifatida yuklanadi. O'chirish yo'q: ism bo'shatilmaydi, imzo faqat almashtiriladi.
   Ism qoidasini (3–120 belgi) backend tekshiradi — 400 xabari o'zgarishsiz ko'rsatiladi. */
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
// @ts-ignore
import { api, faylDataUrl } from '@/api/api'

const asl = ref<{ nomi: string; imzo: string | null } | null>(null)
const nomi = ref('')
const hozirgi = ref('')          // hozirgi imzo rasmi (data URL)
const hozirgiXato = ref('')
const xato = ref('')
const xabar = ref('')
const band = ref(false)

const yangi = ref<Blob | null>(null)
const yangiUrl = ref('')
const usul = ref<'' | 'chizish' | 'yuklash'>('')

const ozgargan = computed(() => (asl.value ? [nomi.value.trim() !== asl.value.nomi ? 'nomi' : '', yangi.value ? 'imzo' : ''].filter(Boolean) : []))
defineExpose({ ozgargan })

async function qolla(d: any) {
  asl.value = { nomi: String(d?.nomi ?? ''), imzo: d?.imzo || null }
  nomi.value = asl.value.nomi
  hozirgi.value = ''; hozirgiXato.value = ''
  const yol = asl.value.imzo
  if (!yol) return
  try { const u = await faylDataUrl(yol); if (asl.value?.imzo === yol) hozirgi.value = u }
  catch (e: any) { if (asl.value?.imzo === yol && e?.message !== 'session_expired') hozirgiXato.value = e?.message || "Imzo rasmini ochib bo'lmadi" }
}
async function yukla() {
  xato.value = ''
  try { await qolla(await api.get('/sozlama/topshiruvchi')) }
  catch (e: any) { xato.value = e?.status === 404 ? "Bu bo'lim serverda hali yoqilmagan (backend yangilanishi kerak)" : e?.message || "Sozlamani yuklab bo'lmadi" }
}
onMounted(yukla)

function yangiQoy(b: Blob | null) {
  if (yangiUrl.value) URL.revokeObjectURL(yangiUrl.value)
  yangi.value = b; yangiUrl.value = b ? URL.createObjectURL(b) : ''
  xabar.value = ''
}
onBeforeUnmount(() => { if (yangiUrl.value) URL.revokeObjectURL(yangiUrl.value) })

/* ── Chizish ── ichki o'lcham qat'iy: oyna kengligi o'zgarsa ham chizilgan imzo yo'qolmaydi */
const EN = 1000, BOY = 340
const doska = ref<HTMLCanvasElement | null>(null)
let chizmoqda = false, navbat = 0
let oxirgi = { x: 0, y: 0 }
const ctx = () => doska.value!.getContext('2d', { willReadFrequently: true })!
function oqQil() { const c = ctx(); c.fillStyle = '#fff'; c.fillRect(0, 0, EN, BOY) }
const nuqta = (e: PointerEvent) => { const r = doska.value!.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width * EN, y: (e.clientY - r.top) / r.height * BOY } }
function boshla(e: PointerEvent) {
  if (band.value || (e.pointerType === 'mouse' && e.button !== 0)) return
  doska.value!.setPointerCapture(e.pointerId)
  chizmoqda = true; oxirgi = nuqta(e)
  const c = ctx(); c.fillStyle = '#111827'; c.beginPath(); c.arc(oxirgi.x, oxirgi.y, 2.5, 0, Math.PI * 2); c.fill()
}
function chiz(e: PointerEvent) {
  if (!chizmoqda) return
  const c = ctx(), p = nuqta(e)
  c.strokeStyle = '#111827'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round'
  c.beginPath(); c.moveTo(oxirgi.x, oxirgi.y); c.lineTo(p.x, p.y); c.stroke()
  oxirgi = p
}
function tugat() {
  if (!chizmoqda) return
  chizmoqda = false
  const n = ++navbat
  kesilgan()?.toBlob(b => { if (b && n === navbat) yangiQoy(b) }, 'image/png')
}
/* Chetdagi oq joy kesiladi — dalolatnomada imzo mayda bo'lib qolmaydi */
function kesilgan(): HTMLCanvasElement | null {
  const d = ctx().getImageData(0, 0, EN, BOY).data
  let x0 = EN, y0 = BOY, x1 = -1, y1 = -1
  for (let y = 0; y < BOY; y++) for (let x = 0; x < EN; x++) if (d[(y * EN + x) * 4]! < 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  if (x1 < 0) return null
  const ch = 16, k = document.createElement('canvas')
  k.width = x1 - x0 + 1 + ch * 2; k.height = y1 - y0 + 1 + ch * 2
  const c = k.getContext('2d')!
  c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height)
  c.drawImage(doska.value!, x0, y0, x1 - x0 + 1, y1 - y0 + 1, ch, ch, x1 - x0 + 1, y1 - y0 + 1)
  return k
}
function tozala() { navbat++; oqQil(); yangiQoy(null) }

async function usulTanla(u: 'chizish' | 'yuklash') {
  navbat++; yangiQoy(null); xato.value = ''
  usul.value = u
  if (u === 'chizish') { await nextTick(); oqQil() }
}
function bekor() { navbat++; usul.value = ''; yangiQoy(null); xato.value = '' }

/* ── Rasm yuklash ── */
const TURLAR = ['image/png', 'image/jpeg', 'image/webp']
function faylTanla(e: Event) {
  const inp = e.target as HTMLInputElement, f = inp.files?.[0]
  inp.value = ''
  if (!f) return
  xato.value = ''
  if (!TURLAR.includes(f.type)) { xato.value = 'Faqat png, jpg yoki webp rasm yuklanadi'; return }
  if (f.size > 10 * 1024 * 1024) { xato.value = 'Rasm hajmi 10 MB dan oshmasin'; return }
  yangiQoy(f)
}

async function saqla() {
  if (band.value || !ozgargan.value.length) return
  band.value = true; xato.value = ''; xabar.value = ''
  try {
    const fd = new FormData()
    fd.append('nomi', nomi.value.trim())
    if (yangi.value) fd.append('imzo', yangi.value, yangi.value instanceof File ? yangi.value.name : 'imzo.png')
    await api.upload('/sozlama/topshiruvchi', fd, 'PATCH')
    usul.value = ''; yangiQoy(null)
    await qolla(await api.get('/sozlama/topshiruvchi'))
    xabar.value = 'Saqlandi'
  } catch (e: any) { if (e?.message !== 'session_expired') xato.value = e?.message || "Saqlab bo'lmadi" }
  finally { band.value = false }
}
</script>

<template>
  <section class="ts">
    <h3>Dalolatnoma topshiruvchisi</h3>
    <p class="ts-sub">Yuk dalolatnomasining "Topshirdi" qismida shu ism va imzo chiqadi. Agent imzolab bo'lgan eski dalolatnomalar o'zgarmaydi.</p>

    <div v-if="asl" class="ts-karta">
      <label class="ts-f">
        <span>Ism va familiya</span>
        <input v-model="nomi" maxlength="120" :disabled="band" placeholder="Boltayev Xurshidbek" @input="xabar = ''"/>
      </label>

      <div class="ts-f">
        <span>{{ yangi ? 'Yangi imzo (hali saqlanmagan)' : 'Hozirgi imzo' }}</span>
        <div class="ts-oyna" :class="{ yangi: !!yangi }">
          <img v-if="yangiUrl" :src="yangiUrl" alt="Yangi imzo"/>
          <img v-else-if="hozirgi" :src="hozirgi" alt="Hozirgi imzo"/>
          <em v-else-if="hozirgiXato" class="bad">{{ hozirgiXato }}</em>
          <em v-else>{{ asl.imzo ? 'Yuklanmoqda…' : "Imzo qo'shilmagan" }}</em>
        </div>
      </div>

      <div class="ts-usul">
        <button type="button" class="ts-btn" :class="{ on: usul === 'chizish' }" :disabled="band" @click="usulTanla('chizish')">Imzo chizish</button>
        <button type="button" class="ts-btn" :class="{ on: usul === 'yuklash' }" :disabled="band" @click="usulTanla('yuklash')">Rasm yuklash</button>
        <button v-if="usul" type="button" class="ts-btn ts-btn--x" :disabled="band" @click="bekor">Bekor qilish</button>
      </div>

      <div v-if="usul === 'chizish'" class="ts-chiz">
        <canvas ref="doska" :width="EN" :height="BOY" aria-label="Imzo chizish maydoni" @pointerdown="boshla" @pointermove="chiz" @pointerup="tugat" @pointercancel="tugat"/>
        <div><small>Sichqoncha yoki barmoq bilan imzo qo'ying</small><button type="button" class="ts-btn" :disabled="band" @click="tozala">Tozalash</button></div>
      </div>
      <label v-else-if="usul === 'yuklash'" class="ts-fayl">
        <input type="file" accept="image/png,image/jpeg,image/webp" :disabled="band" @change="faylTanla"/>
        <b>{{ yangi ? 'Boshqa rasm tanlash' : 'Rasm tanlash' }}</b>
        <small>png, jpg yoki webp, 10 MB gacha. Oq qog'ozdagi imzo rasmi yaxshi chiqadi</small>
      </label>

      <p v-if="xato" class="ts-xato">{{ xato }}</p>
      <div class="ts-ft">
        <span v-if="xabar" class="ts-ok">{{ xabar }}</span>
        <button type="button" class="ts-btn p" :disabled="band || !ozgargan.length" @click="saqla">{{ band ? 'Saqlanmoqda…' : 'Saqlash' }}</button>
      </div>
    </div>
    <p v-else-if="xato" class="ts-xato">{{ xato }}</p>
    <p v-else class="ts-sub">Yuklanmoqda…</p>
  </section>
</template>

<style scoped>
.ts { margin-top:30px; --l:var(--card-border, #e5e7eb); --m:var(--muted, #6b7280); --s:var(--card-bg, #fff); }
.ts h3 { margin:0 0 4px; font-size:16px; }
.ts-sub { margin:0 0 14px; color:var(--m); font-size:13px; }
.ts-karta { display:flex; flex-direction:column; gap:14px; padding:18px; border:1px solid var(--l); border-radius:14px; background:var(--s); }
.ts-f { display:flex; flex-direction:column; gap:6px; } .ts-f > span { font-size:12.5px; font-weight:600; color:var(--m); }
.ts-f > input { height:40px; padding:0 12px; border:1px solid var(--l); border-radius:9px; background:var(--s); color:inherit; font:inherit; font-size:14px; }
.ts-f > input:focus { outline:none; border-color:#8b5cf6; box-shadow:0 0 0 3px rgba(124,58,237,.12); }
.ts-oyna { height:110px; max-width:340px; padding:8px; display:flex; align-items:center; justify-content:center; border:1px dashed var(--l); border-radius:10px; background:#fff; }
.ts-oyna.yangi { border:1.5px solid #8b5cf6; }
.ts-oyna img { width:100%; height:100%; object-fit:contain; } .ts-oyna em { font-style:normal; color:#94a3b8; font-size:13px; } .ts-oyna em.bad { color:#b91c1c; }
.ts-usul { display:flex; flex-wrap:wrap; gap:8px; }
.ts-btn { height:34px; padding:0 14px; border:1px solid var(--l); border-radius:8px; background:var(--s); color:inherit; font:inherit; font-size:13px; font-weight:500; cursor:pointer; }
.ts-btn:hover:not(:disabled), .ts-btn.on { border-color:#a78bfa; color:#7c3aed; } .ts-btn:disabled { opacity:.5; cursor:default; }
.ts-btn.p { background:#7c3aed; border-color:#7c3aed; color:#fff; } .ts-btn.p:hover:not(:disabled) { background:#6d28d9; color:#fff; } .ts-btn--x { border-color:transparent; color:var(--m); }
.ts-chiz canvas { display:block; width:100%; aspect-ratio:1000 / 340; border:1px solid #c4b5fd; border-radius:10px; background:#fff; cursor:crosshair; touch-action:none; }
.ts-chiz > div { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:8px; } .ts-chiz small, .ts-fayl small { color:var(--m); font-size:12.5px; }
.ts-fayl { display:flex; flex-direction:column; align-items:center; gap:4px; padding:20px; border:1.5px dashed #c4b5fd; border-radius:11px; cursor:pointer; text-align:center; } .ts-fayl:hover { background:rgba(124,58,237,.05); }
.ts-fayl input { position:absolute; width:1px; height:1px; opacity:0; } .ts-fayl b { color:#7c3aed; font-size:13.5px; } .ts-fayl:focus-within { outline:2px solid #7c3aed; outline-offset:2px; }
.ts-xato { margin:0; padding:9px 12px; border-radius:9px; background:#fef2f2; color:#b91c1c; font-size:13px; }
.ts-ft { display:flex; align-items:center; justify-content:flex-end; gap:12px; } .ts-ok { color:#059669; font-size:13px; font-weight:600; }
</style>
