<script setup lang="ts">
/* <select> ichidagi agentlar ro'yxati: dillerlar agentlar orasida emas, alohida "Dillerlar" guruhida.
   Ro'yxatda `diller` maydoni bo'lmasa (ba'zi API'lar bermaydi) — dillerlar id'lari `dillerIds` orqali beriladi. */
import { computed } from 'vue'
const props = defineProps<{ royxat: any[]; dillerIds?: Set<number> | null; faolsiz?: boolean }>()
const dillermi = (a: any) => (a.diller !== undefined ? !!a.diller : !!props.dillerIds?.has(Number(a.id)))
const agentlar = computed(() => props.royxat.filter(a => !dillermi(a)))
const dillerlar = computed(() => props.royxat.filter(dillermi))
const nom = (a: any) => (a.fullname ?? a.nomi) + (props.faolsiz && a.faol === false ? ' (faolsiz)' : '')
</script>

<template>
  <option v-for="a in agentlar" :key="a.id" :value="a.id">{{ nom(a) }}</option>
  <optgroup v-if="dillerlar.length" label="Dillerlar"><option v-for="a in dillerlar" :key="a.id" :value="a.id">{{ nom(a) }}</option></optgroup>
</template>
