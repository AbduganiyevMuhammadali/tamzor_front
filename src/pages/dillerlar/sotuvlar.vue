<script setup lang="ts">
/* DILLER SOTUVLARI (backend §28) — dillerlarning O'Z mijozlariga sotgan cheklari (GET /avtolavka/sotuvlar?tur=diller).
   Jurnal komponenti Agent sotuvlari bilan bitta; alohida fayl — sahifalar orasida o'tganda holat aralashmasin. */
import Sotuvlar from '../avtolavka/sotuvlar.vue'
</script>

<template>
  <Sotuvlar tur="diller"/>
</template>
