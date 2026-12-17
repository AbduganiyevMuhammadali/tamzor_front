<script setup lang="ts">
/* Yuklanish skeleti — "Yuklanmoqda…" yozuvi o'rniga. Tez kelgan javobda ko'rinmaydi (120 ms kechikish).
     <Skelet v-if="yuklanmoqda && !rows.length"/>     jadval / ro'yxat qatorlari
     <Skelet tur="karta" :qator="4"/>                 kartalar to'ri */
withDefaults(defineProps<{ tur?: 'qator' | 'karta'; qator?: number }>(), { tur: 'qator', qator: 6 })
const EN = [62, 44, 71, 53, 66, 39, 58, 48]
</script>

<template>
  <div class="sk" :class="`sk--${tur}`" role="status" aria-label="Yuklanmoqda">
    <template v-if="tur === 'qator'">
      <div v-for="i in qator" :key="i" class="sk-q" :style="{ '--i': i }">
        <span class="sk-b sk-ik"/>
        <span class="sk-m"><span class="sk-b" :style="{ width: EN[i % 8] + '%' }"/><span class="sk-b sk-k" :style="{ width: EN[(i + 3) % 8]! * 0.55 + '%' }"/></span>
        <span class="sk-b sk-s"/><span class="sk-b sk-n"/>
      </div>
    </template>
    <template v-else>
      <div v-for="i in qator" :key="i" class="sk-kt" :style="{ '--i': i }"><span class="sk-b sk-ik"/><span class="sk-b" style="width:55%"/><span class="sk-b sk-k" style="width:80%"/></div>
    </template>
  </div>
</template>

<style scoped>
.sk { --s1:rgba(109,40,217,.07); --s2:rgba(109,40,217,.15); width:100%; animation:sk-kir .3s .12s backwards; }
[data-theme="dark"] .sk { --s1:rgba(196,181,253,.07); --s2:rgba(196,181,253,.16); }
.sk-b { display:block; height:11px; border-radius:6px; background:linear-gradient(100deg, var(--s1) 35%, var(--s2) 50%, var(--s1) 65%) 0 0 / 300% 100%; animation:sk-yur 1.5s calc(var(--i, 1) * 70ms) ease-in-out infinite; }
.sk-q { display:flex; align-items:center; gap:13px; padding:12px 16px; border-bottom:1px solid var(--s1); opacity:calc(1.1 - var(--i) * .1); }
.sk-q:last-child { border-bottom:0; }
.sk-ik { width:34px; height:34px; flex-shrink:0; border-radius:10px; }
.sk-m { flex:1; min-width:0; display:flex; flex-direction:column; gap:7px; }
.sk-k { height:8px; }
.sk-s { width:13%; max-width:110px; } .sk-n { width:9%; max-width:80px; }
.sk--karta { display:grid; grid-template-columns:repeat(auto-fill, minmax(210px, 1fr)); gap:12px; }
.sk-kt { display:flex; flex-direction:column; gap:10px; padding:16px; border:1px solid var(--s2); border-radius:14px; }
@keyframes sk-yur { from { background-position:100% 0; } to { background-position:0 0; } }
@keyframes sk-kir { from { opacity:0; } }
@media (prefers-reduced-motion: reduce) { .sk-b { animation:none; } }
</style>
