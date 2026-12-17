<script setup lang="ts">
/* DILLER QO'SHISH / TAHRIRLASH (backend §39) — POST /agents { diller: true }, PATCH /agents/:id.
   Agent formasidagi dillerga keraksiz maydonlar (plan, bonus, super agent, narx ruxsati) bu yerda yo'q.
   Tahrirda faqat shu formadagi maydonlar yuboriladi — qolgan qiymatlar o'zgarmaydi. Backend 400 xabari o'zicha chiqadi. */
import { reactive, ref, watch } from 'vue'
// @ts-ignore
import { agentApi } from '@/api/api'

const props = defineProps<{ ochiq: boolean; diller?: any | null; viloyatlar: any[] }>()
const emit = defineEmits<{ (e: 'yop'): void; (e: 'saqlandi', id: number): void }>()

const f = reactive({ fullname: '', telefon: '', territoriya_id: '' as number | '', login: '', parol: '', faol: true })
const xato = ref(''), band = ref(false), yuklanmoqda = ref(false), toliqEmas = ref(false)
let aslFaol = true

watch(() => props.ochiq, async (v) => {
  if (!v) return
  const d = props.diller
  xato.value = ''; toliqEmas.value = false; aslFaol = d ? d.faol !== false : true
  Object.assign(f, { fullname: d?.fullname || '', telefon: d?.telefon || '', territoriya_id: d?.territoriya_id ?? d?.territoriya?.id ?? '', login: d?.login || '', parol: '', faol: aslFaol })
  // Dillerlar ro'yxatida telefon va login yo'q — to'liq yozuv alohida olinadi, aks holda saqlashda ular bo'shab qolardi
  if (d?.id && (d.telefon === undefined || d.login === undefined)) {
    yuklanmoqda.value = true
    try { const r = await agentApi.getById(d.id); const a = r?.agent ?? r; if (props.diller?.id === d.id) { f.telefon = a?.telefon || ''; f.login = a?.login || ''; f.territoriya_id = a?.territoriya_id ?? f.territoriya_id } }
    catch (e: any) { xato.value = e?.message || "Diller ma'lumotini yuklab bo'lmadi"; toliqEmas.value = true }
    finally { yuklanmoqda.value = false }
  }
})

async function saqla() {
  if (band.value || yuklanmoqda.value || toliqEmas.value) return
  if (f.fullname.trim().length < 2) { xato.value = 'Ism majburiy'; return }
  if (!f.territoriya_id) { xato.value = 'Viloyatni tanlang'; return }
  if (f.parol && f.parol.length < 4) { xato.value = 'Parol kamida 4 belgi'; return }
  band.value = true; xato.value = ''
  const body: any = { fullname: f.fullname.trim(), telefon: f.telefon.trim() || null, territoriya_id: Number(f.territoriya_id), login: f.login.trim() || null, ...(f.parol ? { parol: f.parol } : {}) }
  try {
    let id = props.diller?.id
    if (id) { if (f.faol !== aslFaol) body.faol = f.faol; await agentApi.update(id, body) }
    // plan_summa backendda majburiy maydon — dillerda plan yo'q, shuning uchun 0
    else { const r = await agentApi.create({ ...body, faol: f.faol, diller: true, plan_summa: 0 }); id = r?.id }
    emit('saqlandi', id)
  } catch (e: any) { if (e?.message !== 'session_expired') xato.value = e?.message || "Saqlab bo'lmadi" }
  finally { band.value = false }
}
</script>

<template>
  <div v-if="ochiq" class="pl-ov" @mousedown.self="band || emit('yop')">
    <form class="pl-m" @submit.prevent="saqla">
      <div class="pl-m-hd"><div><h3>{{ diller?.id ? 'Dillerni tahrirlash' : 'Yangi diller' }}</h3><p>Hamkor sotuvchi: tovarni diller narxida oladi, o'z narxida sotadi</p></div><button type="button" class="pl-m-x" aria-label="Yopish" @click="emit('yop')">×</button></div>
      <div class="pl-m-bd">
        <label class="pl-f"><span>Ism *</span><input v-model="f.fullname" maxlength="100" placeholder="Familiya Ism" :disabled="band"/></label>
        <label class="pl-f"><span>Telefon</span><input v-model="f.telefon" maxlength="20" placeholder="+998 90 000 00 00" :disabled="band || yuklanmoqda"/></label>
        <label class="pl-f"><span>Viloyat *</span><Tanlov ikon="hudud" v-model="f.territoriya_id" :disabled="band"><option value="">Tanlang</option><option v-for="v in viloyatlar" :key="v.id" :value="v.id">{{ v.nomi }}</option></Tanlov></label>
        <label class="pl-f"><span>Login (ilovaga kirish uchun)</span><input v-model="f.login" maxlength="50" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Bo'sh bo'lsa — ilovaga kirmaydi" :disabled="band || yuklanmoqda"/></label>
        <label class="pl-f"><span>Parol</span><input v-model="f.parol" type="password" maxlength="100" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" :placeholder="diller?.id ? 'Bo\'sh qolsa — o\'zgarmaydi' : 'Kamida 4 belgi'" :disabled="band"/></label>
        <label class="df-faol"><input v-model="f.faol" type="checkbox" :disabled="band"/> Faol — ilovaga kira oladi</label>
        <p v-if="xato" class="pl-err">{{ xato }}</p>
      </div>
      <div class="pl-m-ft"><button type="button" class="pl-btn" :disabled="band" @click="emit('yop')">Bekor qilish</button><button type="submit" class="pl-btn pl-btn--p" :disabled="band || yuklanmoqda || toliqEmas">{{ band ? 'Saqlanmoqda…' : 'Saqlash' }}</button></div>
    </form>
  </div>
</template>

<style scoped>
.df-faol { display:inline-flex; align-items:center; gap:8px; font-size:13.5px; cursor:pointer; }
</style>
