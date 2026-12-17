<script setup lang="ts">
import { tasdiqla } from '@/composables/useTasdiq'
/* YUK DALOLATNOMASI IMZOSI (backend §32) — GET/PATCH /sozlama/yuk-imzo { yuk_imzo_majburiy }.
   Yoqilsa: omborchi yuk bergach agent ilovada dalolatnomani imzolamaguncha sota olmaydi. O'zgartirish — faqat Admin. */
import { ref, computed, onMounted } from 'vue'
// @ts-ignore
import { api } from '@/api/api'
import { authStore } from '@/stores/auth'
import Topshiruvchi from './Topshiruvchi.vue'

const admin = authStore.state.user?.role === 'Admin'
const yoqilgan = ref(false)
/* Saqlanmagan topshiruvchi ismi/imzosi bo'lsa, boshqa bo'limga o'tishdan oldin so'raladi */
const tsRef = ref<any>(null)
defineExpose({ ozgargan: computed(() => tsRef.value?.ozgargan || []) })
const yuklandi = ref(false)
const band = ref(false)
const xato = ref('')
const xabar = ref('')

onMounted(async () => {
  try { const d = await api.get('/sozlama/yuk-imzo'); yoqilgan.value = !!d?.yuk_imzo_majburiy; yuklandi.value = true }
  catch (e: any) { xato.value = e?.message || "Sozlamani yuklab bo'lmadi" }
})
async function almashtir() {
  if (band.value || !admin) return
  const yangi = !yoqilgan.value
  if (yangi && !await tasdiqla({ sarlavha: 'Imzo majburiy qilinsinmi?', matn: "Yoqishdan oldin agentlarda yangi ilova o'rnatilganiga ishonch hosil qiling — imzolamagan agent sota olmaydi.", ha: 'Yoqish', tur: 'ogoh' })) return
  band.value = true; xato.value = ''; xabar.value = ''
  try {
    const d = await api.patch('/sozlama/yuk-imzo', { yuk_imzo_majburiy: yangi })
    yoqilgan.value = !!d?.yuk_imzo_majburiy
    xabar.value = yoqilgan.value ? 'Yoqildi — yangi yuklar agent imzosini kutadi' : "O'chirildi — yangi yuklar imzo talab qilmaydi"
  } catch (e: any) { xato.value = e?.message || "Saqlab bo'lmadi" }   // backend 403/400 xabari o'zgarishsiz
  finally { band.value = false }
}
</script>

<template>
  <div class="yi">
    <h2>Yuk dalolatnomasi</h2>
    <p class="yi-sub">Agentga yuk berilganda dalolatnoma tuziladi. Agent uni ilovada barmoq bilan imzolaydi yoki miqdor mos kelmasa sabab bilan rad etadi.</p>

    <label class="yi-karta" :class="{ on: yoqilgan, yopiq: !admin || !yuklandi }">
      <input type="checkbox" :checked="yoqilgan" :disabled="!admin || !yuklandi || band" @click.prevent="almashtir"/>
      <span class="yi-kalit"><i/></span>
      <span class="yi-t">
        <b>Yuk dalolatnomasi imzosi majburiy</b>
        <small>Yoqilsa, agent yuk dalolatnomasini imzolamaguncha sota olmaydi (ilovada ham, uning nomidan webda ham). O'chiq bo'lsa — yuk imzosiz qabul qilinadi.</small>
      </span>
      <em>{{ !yuklandi ? '…' : yoqilgan ? 'Yoqilgan' : "O'chiq" }}</em>
    </label>

    <p class="yi-ogoh">Yoqishdan oldin agentlarda yangi ilova o'rnatilganiga ishonch hosil qiling — imzolamagan agent sota olmaydi.</p>
    <p v-if="!admin" class="yi-izoh">Bu sozlamani faqat Admin o'zgartira oladi.</p>
    <p v-if="xabar" class="yi-ok">{{ xabar }}</p>
    <p v-if="xato" class="yi-xato">{{ xato }}</p>

    <Topshiruvchi v-if="admin" ref="tsRef"/>
  </div>
</template>

<style scoped>
.yi { max-width:720px; color:var(--title, var(--ink, #111827)); }
.yi h2 { margin:0 0 4px; font-size:19px; }
.yi-sub { margin:0 0 18px; color:var(--muted, #6b7280); font-size:13.5px; }
.yi-karta { display:flex; align-items:center; gap:14px; padding:16px 18px; border:1px solid var(--card-border, #e5e7eb); border-radius:14px; background:var(--card-bg, #fff); cursor:pointer; box-shadow:var(--soya-1); }
.yi-karta.on { border-color:#c4b5fd; box-shadow:0 0 0 3px rgba(124,58,237,.08); }
.yi-karta.yopiq { cursor:default; opacity:.8; }
.yi-karta input { position:absolute; opacity:0; pointer-events:none; }
.yi-kalit { width:44px; height:24px; border-radius:12px; background:#d1d5db; position:relative; flex-shrink:0; transition:background .15s; }
.yi-kalit i { position:absolute; top:3px; left:3px; width:18px; height:18px; border-radius:50%; background:#fff; transition:transform .15s; box-shadow:0 1px 3px rgba(0,0,0,.25); }
.yi-karta.on .yi-kalit { background:#7c3aed; } .yi-karta.on .yi-kalit i { transform:translateX(20px); }
.yi-karta input:focus-visible + .yi-kalit { outline:2px solid #7c3aed; outline-offset:2px; }
.yi-t { flex:1; display:flex; flex-direction:column; gap:3px; } .yi-t b { font-size:14.5px; } .yi-t small { color:var(--muted, #6b7280); font-size:12.5px; line-height:1.45; }
.yi-karta em { font-style:normal; font-size:12.5px; font-weight:600; color:var(--muted, #6b7280); white-space:nowrap; } .yi-karta.on em { color:#6d28d9; }
.yi-ogoh { margin:14px 0 0; padding:10px 13px; border-radius:10px; background:#fffbeb; color:#92400e; font-size:13px; border:1px solid #fde68a; }
.yi-izoh { margin:10px 0 0; color:var(--muted, #6b7280); font-size:12.5px; }
.yi-ok { margin:10px 0 0; padding:9px 12px; border-radius:9px; background:#dcfce7; color:#166534; font-size:13px; }
.yi-xato { margin:10px 0 0; padding:9px 12px; border-radius:9px; background:#fef2f2; color:#b91c1c; font-size:13px; }
</style>
