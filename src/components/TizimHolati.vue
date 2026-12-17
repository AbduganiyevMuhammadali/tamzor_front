<script setup lang="ts">
/* Yuqoridagi yuklanish chizig'i (sahifa o'tishi va so'rovlar) va internet uzilganda ogohlantirish */
import { onBeforeUnmount, ref, watch } from 'vue'
import { tarmoq } from '@/utils/tarmoq'
import { useToast } from '@/composables/useToast'

const toast = useToast()
const korinadi = ref(false)
const foiz = ref(0)
let kechik: any, yur: any, yop: any

function boshla() {
  clearTimeout(yop)
  if (korinadi.value) return
  // 180 ms dan tez tugagan so'rovda chiziq umuman chiqmaydi — ekran lipillamasin
  kechik = setTimeout(() => {
    foiz.value = 0; korinadi.value = true
    requestAnimationFrame(() => { foiz.value = 28 })
    clearInterval(yur)
    yur = setInterval(() => { foiz.value += (92 - foiz.value) * 0.12 }, 260)
  }, 180)
}
function tugat() {
  clearTimeout(kechik); clearInterval(yur)
  if (!korinadi.value) return
  foiz.value = 100
  yop = setTimeout(() => { korinadi.value = false; if (tarmoq.soni > 0) boshla() }, 260)
}
watch(() => tarmoq.soni > 0, v => (v ? boshla() : tugat()), { immediate: true })
watch(() => tarmoq.onlayn, (v) => { if (v) toast.success('Internet tiklandi', "Endi ishlashda davom etishingiz mumkin") })
onBeforeUnmount(() => { clearTimeout(kechik); clearInterval(yur); clearTimeout(yop) })
</script>

<template>
  <Teleport to="body">
    <Transition name="th-ch"><div v-if="korinadi" class="th-ch" role="progressbar" aria-label="Yuklanmoqda"><i :style="{ transform: `scaleX(${foiz / 100})` }"/></div></Transition>
    <Transition name="th-of">
      <div v-if="!tarmoq.onlayn" class="th-of" role="alert">
        <Ikon n="aloqasiz" :o="18"/><span><b>Internet uzildi</b> — aloqa tiklanguncha o'zgarishlar saqlanmaydi</span>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.th-ch { position:fixed; top:0; left:0; right:0; height:3px; z-index:100010; pointer-events:none; }
.th-ch i { display:block; height:100%; transform-origin:left; background:linear-gradient(90deg, #7c3aed, #a78bfa 70%, #ddd6fe); box-shadow:0 0 10px rgba(139,92,246,.7); border-radius:0 3px 3px 0; transition:transform .28s ease-out; }
.th-ch-leave-active { transition:opacity .25s; } .th-ch-leave-to { opacity:0; }
.th-of { position:fixed; bottom:20px; left:50%; translate:-50% 0; z-index:99995; max-width:calc(100vw - 24px); display:flex; align-items:center; gap:10px; padding:11px 16px; border-radius:13px; background:#451a03; color:#fef3c7; font-size:13px; line-height:1.4; box-shadow:0 18px 40px -12px rgba(69,26,3,.6); }
.th-of b { font-weight:700; color:#fff; }
.th-of .ikon { color:#fbbf24; animation:th-puls 1.6s ease-in-out infinite; }
@keyframes th-puls { 50% { opacity:.35; } }
.th-of-enter-active, .th-of-leave-active { transition:opacity .25s, transform .32s cubic-bezier(.21,1.02,.36,1); }
.th-of-enter-from, .th-of-leave-to { opacity:0; transform:translateY(24px); }
@media (prefers-reduced-motion: reduce) { .th-of .ikon { animation:none; } .th-ch i { transition:none; } }
</style>
