<script setup lang="ts">
/* <Ikon n="ombor" :o="16"/> — nomlar utils/ikonlar.ts da. Rang matn rangidan olinadi (currentColor). */
import { IKONLAR } from '@/utils/ikonlar'
withDefaults(defineProps<{ n: string; o?: number }>(), { o: 15 })
</script>

<template>
  <svg class="ikon" :width="o" :height="o" viewBox="0 0 24 24" aria-hidden="true" v-html="IKONLAR[n] || ''"/>
</template>

<style>
.ikon { flex-shrink:0; vertical-align:-2px; fill:none; stroke:currentColor; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round; }
</style>
