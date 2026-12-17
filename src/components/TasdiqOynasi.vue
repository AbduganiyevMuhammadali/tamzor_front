<script setup lang="ts">
/* Tasdiqlash / sabab so'rash oynasi. Chaqirish: composables/useTasdiq.ts (tasdiqla, sababSora). App.vue da bitta turadi. */
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { javob, oyna } from '@/composables/useTasdiq'

const quti = ref<HTMLElement | null>(null)
let oldin: HTMLElement | null = null

/* Tugmalar oyna ochiqligida shu yerda ushlanadi — Esc ostidagi modalni ham yopib yubormasin */
function tugma(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); javob(false); return }
  if (e.key !== 'Tab') return
  const hammasi = [...(quti.value?.querySelectorAll<HTMLElement>('button, textarea') || [])]
  const bir = hammasi[0], oxir = hammasi[hammasi.length - 1]
  if (!bir || !oxir) return
  const hozir = document.activeElement
  if (e.shiftKey ? hozir === bir : hozir === oxir || !quti.value?.contains(hozir)) { e.preventDefault(); (e.shiftKey ? oxir : bir).focus() }
}
watch(() => oyna.ochiq, async (v) => {
  if (v) {
    oldin = document.activeElement as HTMLElement
    addEventListener('keydown', tugma, true)
    await nextTick()
    // Xavfli amalda fokus "Bekor qilish"da — Enter bilan bexosdan o'chib ketmasin
    quti.value?.querySelector<HTMLElement>(oyna.kiritish ? 'textarea' : oyna.tur === 'xavf' ? '.ts-yoq' : '.ts-ha')?.focus()
  } else {
    removeEventListener('keydown', tugma, true)
    oldin?.focus?.()
  }
})
onBeforeUnmount(() => removeEventListener('keydown', tugma, true))
</script>

<template>
  <Teleport to="body">
    <Transition name="ts">
      <div v-if="oyna.ochiq" class="ts-ov" @mousedown.self="javob(false)" @click.stop>
        <div ref="quti" class="ts-q" :class="`ts-q--${oyna.tur}`" role="alertdialog" aria-modal="true" aria-labelledby="ts-sar" aria-describedby="ts-mat">
          <span class="ts-ik"><Ikon :n="oyna.ikon" :o="26"/></span>
          <h3 id="ts-sar">{{ oyna.sarlavha }}</h3>
          <p v-if="oyna.matn" id="ts-mat">{{ oyna.matn }}</p>
          <textarea v-if="oyna.kiritish" v-model="oyna.qiymat" rows="3" maxlength="300" :placeholder="oyna.joy" @keydown.enter.exact.prevent="javob(true)"/>
          <div class="ts-t">
            <button type="button" class="ts-yoq" @click="javob(false)">{{ oyna.yoq }}</button>
            <button type="button" class="ts-ha" @click="javob(true)">{{ oyna.ha }}</button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.ts-ov { position:fixed; inset:0; z-index:99990; display:grid; place-items:center; padding:16px; background:rgba(24,12,48,.5); backdrop-filter:blur(4px); }
.ts-q { --r:#7c3aed; width:100%; max-width:400px; max-height:90vh; overflow:auto; display:flex; flex-direction:column; align-items:center; padding:26px 24px 20px; border-radius:20px; text-align:center;
  background:#fff; color:#1e1b2e; box-shadow:0 32px 80px -16px rgba(30,8,72,.5), 0 4px 14px rgba(30,8,72,.12); }
.ts-q--xavf { --r:#dc2626; } .ts-q--ogoh { --r:#d97706; }
[data-theme="dark"] .ts-q { background:#1e1a2e; color:#ece9f6; box-shadow:0 32px 80px -12px #000, 0 0 0 1px #3a3352; }
.ts-ik { position:relative; display:grid; place-items:center; width:56px; height:56px; margin-bottom:14px; border-radius:50%; color:var(--r); background:color-mix(in srgb, var(--r) 12%, transparent); animation:ts-ik .5s .06s cubic-bezier(.34,1.5,.64,1) backwards; }
.ts-ik::after { content:''; position:absolute; inset:0; border-radius:50%; border:2px solid var(--r); opacity:0; animation:ts-halqa .9s .3s ease-out; }
.ts-q h3 { margin:0; font-size:16.5px; font-weight:700; line-height:1.4; overflow-wrap:anywhere; text-wrap:balance; }
.ts-q p { margin:8px 0 0; font-size:13.5px; line-height:1.55; opacity:.72; white-space:pre-line; overflow-wrap:anywhere; }
.ts-q textarea { width:100%; margin-top:14px; padding:10px 12px; border:1.5px solid #ddd6ec; border-radius:11px; background:transparent; color:inherit; font:inherit; font-size:13.5px; resize:vertical; outline:none; transition:border-color .15s, box-shadow .15s; }
[data-theme="dark"] .ts-q textarea { border-color:#3a3352; }
.ts-q textarea:focus { border-color:#8b5cf6; box-shadow:0 0 0 3px rgba(139,92,246,.16); }
.ts-t { display:flex; gap:10px; width:100%; margin-top:22px; }
.ts-t button { flex:1; min-height:42px; padding:8px 14px; border-radius:11px; font-size:13.5px; font-weight:600; transition:background .15s, filter .15s, box-shadow .15s; }
.ts-yoq { border:1.5px solid #e3deef; background:transparent; color:inherit; }
[data-theme="dark"] .ts-yoq { border-color:#3a3352; }
.ts-yoq:hover { background:color-mix(in srgb, currentColor 6%, transparent); }
.ts-ha { border:0; background:var(--r); color:#fff; box-shadow:0 8px 18px -8px var(--r); }
.ts-ha:hover { filter:brightness(.92); }
.ts-t button:focus-visible { outline:2px solid var(--r); outline-offset:2px; }

.ts-enter-active { transition:opacity .2s; } .ts-leave-active { transition:opacity .15s; }
.ts-enter-active .ts-q { transition:transform .34s cubic-bezier(.21,1.1,.36,1); } .ts-leave-active .ts-q { transition:transform .15s ease-in; }
.ts-enter-from, .ts-leave-to { opacity:0; }
.ts-enter-from .ts-q { transform:translateY(18px) scale(.93); } .ts-leave-to .ts-q { transform:scale(.97); }
@keyframes ts-ik { from { transform:scale(.4); opacity:0; } }
@keyframes ts-halqa { from { opacity:.55; transform:scale(1); } to { opacity:0; transform:scale(1.55); } }
@media (prefers-reduced-motion: reduce) { .ts-ik, .ts-ik::after { animation:none; } .ts-enter-active .ts-q, .ts-leave-active .ts-q { transition:none; } }
</style>
