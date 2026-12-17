<script setup lang="ts">
import AppToast from '@/components/AppToast.vue'
import TasdiqOynasi from '@/components/TasdiqOynasi.vue'
import TizimHolati from '@/components/TizimHolati.vue'
</script>

<template>
  <router-view />
  <TizimHolati />
  <TasdiqOynasi />
  <AppToast />
</template>
