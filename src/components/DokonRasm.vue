<script setup lang="ts">
/* DO'KON RASMI (backend §37) — mijoz.rasm: '/uploads/kassa/<nom>.jpg' | null. Rasmni agent ilovada oladi, web'da faqat ko'rish.
   /uploads token talab qiladi, shuning uchun rasm faylDataUrl bilan olinadi (imzo va cheklar kabi).
     tur="blok"  — mijoz kartasi: kichik rasm, bosilsa kattasi; rasm bo'lmasa "Rasm yo'q"
     tur="belgi" — kamera belgisi. Rasm faqat bosilganda yuklanadi
     tur="avatar" — harfli belgi katagini (position:relative) to'liq egallaydi: do'kon rasmi (harf — slot: rasm kelguncha yoki ochilmasa ko'rinadi).
       Faqat ekranga kelgan qator rasmi olinadi va kichraytirilgan nusxasi xotirada saqlanadi (backend kichik nusxa bermaydi) */
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
// @ts-ignore
import { faylDataUrl } from '@/api/api'

const props = withDefaults(defineProps<{ rasm?: string | null; nomi?: string; tur?: 'blok' | 'belgi' | 'avatar' }>(), { rasm: null, nomi: '', tur: 'blok' })

const url = ref('')
const xato = ref('')
const band = ref(false)
const katta = ref(false)
const alt = computed(() => (props.nomi ? `${props.nomi} — do'kon rasmi` : "Do'kon rasmi"))

async function yukla() {
  const yol = props.rasm
  if (!yol || url.value || band.value) return
  band.value = true; xato.value = ''
  try { const u = await faylDataUrl(yol); if (props.rasm === yol) url.value = u }
  catch (e: any) { if (props.rasm === yol && e?.message !== 'session_expired') xato.value = e?.message || "Rasmni ochib bo'lmadi" }
  finally {
    band.value = false
    // Yuklanayotganda boshqa mijozga o'tilgan bo'lsa — yangisini olamiz
    if (props.rasm !== yol && (props.tur === 'blok' || katta.value)) yukla()
  }
}
watch(() => props.rasm, () => { url.value = ''; xato.value = ''; katta.value = false; if (props.tur === 'blok') yukla() }, { immediate: true })

function och() { katta.value = true; yukla() }

/* ── Avatar ── */
const ildiz = ref<HTMLElement | null>(null)
const kichik = ref('')
let kuzat: IntersectionObserver | null = null
async function kichikYukla() {
  const yol = props.rasm
  if (!yol) return
  try { const u = await kichikRasm(yol); if (props.rasm === yol) kichik.value = u } catch { /* harf ko'rinib turadi */ }
}
function kuzatBoshla() {
  kuzat?.disconnect(); kuzat = null
  if (props.tur !== 'avatar' || !props.rasm || !ildiz.value) return
  kuzat = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { kuzat?.disconnect(); kichikYukla() } }, { rootMargin: '150px' })
  kuzat.observe(ildiz.value)
}
onMounted(kuzatBoshla)
watch(() => props.rasm, () => { kichik.value = ''; kuzatBoshla() }, { flush: 'post' })
onBeforeUnmount(() => kuzat?.disconnect())
/* Esc faqat rasmni yopadi, ostidagi panel ochiq qoladi */
function esc(e: KeyboardEvent) { if (e.key === 'Escape') { e.stopPropagation(); katta.value = false } }
watch(katta, (v) => { if (v) window.addEventListener('keydown', esc, true); else window.removeEventListener('keydown', esc, true) })
onBeforeUnmount(() => window.removeEventListener('keydown', esc, true))
</script>

<script lang="ts">
/* Kichik nusxalar: bitta rasm sahifa davomida bir marta yuklanadi (jadval, panel va xarita ro'yxati birga ishlatadi) */
const KICHIK = new Map<string, Promise<string>>()
function kichikRasm(yol: string): Promise<string> {
  let p = KICHIK.get(yol)
  if (!p) {
    p = faylDataUrl(yol).then((u: string) => new Promise<string>((ok, rad) => {
      const img = new Image()
      img.onload = () => {
        const t = Math.min(img.naturalWidth, img.naturalHeight), k = document.createElement('canvas')
        k.width = k.height = 112
        k.getContext('2d')!.drawImage(img, (img.naturalWidth - t) / 2, (img.naturalHeight - t) / 2, t, t, 0, 0, 112, 112)
        ok(k.toDataURL('image/jpeg', 0.82))
      }
      img.onerror = () => rad(new Error('rasm'))
      img.src = u
    }))
    p!.catch(() => KICHIK.delete(yol))
    KICHIK.set(yol, p!)
  }
  return p!
}
</script>

<template>
  <button v-if="tur === 'avatar'" ref="ildiz" type="button" class="dr-av" title="Do'kon rasmini ko'rish" :aria-label="alt" @click.stop="och">
    <img v-if="kichik" :src="kichik" :alt="alt"/><slot v-else/>
  </button>

  <button v-else-if="tur === 'belgi' && rasm" type="button" class="dr-belgi" title="Do'kon rasmini ko'rish" :aria-label="alt" @click.stop="och">
    <svg viewBox="0 0 24 24"><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.4"/></svg>
  </button>

  <template v-else-if="tur === 'blok'">
    <span v-if="!rasm" class="dr-yoq">Rasm yo'q</span>
    <button v-else-if="url" type="button" class="dr-kichik" title="Kattalashtirish" @click.stop="och"><img :src="url" :alt="alt"/></button>
    <span v-else-if="xato" class="dr-xato">{{ xato }} <button type="button" @click.stop="yukla">Qayta urinish</button></span>
    <span v-else class="dr-kutish">Yuklanmoqda…</span>
  </template>

  <Teleport to="body">
    <div v-if="katta" class="dr-ov" role="dialog" aria-modal="true" :aria-label="alt" @click.stop="katta = false">
      <figure @click.stop>
        <img v-if="url" :src="url" :alt="alt"/>
        <p v-else>{{ xato || 'Yuklanmoqda…' }}</p>
        <figcaption>{{ nomi || "Do'kon rasmi" }}</figcaption>
      </figure>
      <button type="button" class="dr-x" aria-label="Yopish" @click.stop="katta = false">×</button>
    </div>
  </Teleport>
</template>

<style scoped>
.dr-av { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; padding:0; border:none; border-radius:inherit; overflow:hidden; background:none; color:inherit; font:inherit; cursor:zoom-in; } .dr-av img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; } .dr-av:focus-visible { outline:2px solid #7c3aed; outline-offset:2px; }
.dr-belgi { display:inline-flex; align-items:center; justify-content:center; width:20px; height:20px; margin-left:5px; padding:0; border:none; border-radius:5px; background:none; color:#8b5cf6; cursor:pointer; vertical-align:middle; }
.dr-belgi:hover { background:#ede9fe; color:#6d28d9; }
.dr-belgi svg { width:14px; height:14px; fill:none; stroke:currentColor; stroke-width:1.75; stroke-linecap:round; stroke-linejoin:round; }
.dr-kichik { display:block; width:132px; height:96px; padding:0; border:1px solid #e2e0ec; border-radius:10px; overflow:hidden; background:#f5f3ff; cursor:zoom-in; }
.dr-kichik:hover { border-color:#a78bfa; }
.dr-kichik img { display:block; width:100%; height:100%; object-fit:cover; }
.dr-yoq, .dr-kutish { color:#94a3b8; font-size:13px; }
.dr-xato { color:#b91c1c; font-size:12.5px; }
.dr-xato button { margin-left:6px; padding:0; border:none; background:none; color:#7c3aed; font:inherit; text-decoration:underline; cursor:pointer; }
.dr-ov { position:fixed; inset:0; z-index:3000; display:flex; align-items:center; justify-content:center; padding:28px; background:rgba(15,10,30,.82); cursor:zoom-out; }
.dr-ov figure { margin:0; display:flex; flex-direction:column; align-items:center; gap:10px; cursor:default; }
.dr-ov img { max-width:calc(100vw - 56px); max-height:calc(100vh - 110px); border-radius:10px; box-shadow:0 20px 60px rgba(0,0,0,.5); }
.dr-ov p, .dr-ov figcaption { margin:0; color:#fff; font-size:14px; }
.dr-x { position:absolute; top:16px; right:18px; width:38px; height:38px; border:none; border-radius:50%; background:rgba(255,255,255,.14); color:#fff; font-size:24px; line-height:1; cursor:pointer; }
.dr-x:hover { background:rgba(255,255,255,.26); }
</style>
