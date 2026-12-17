<script setup lang="ts">
import { tasdiqla } from '@/composables/useTasdiq'
/* MIJOZ SKIDKALARI (backend §31) — mijoz kartasidagi "Skidkalar" tabi: tovar bo'yicha skidka (foiz yoki so'm,
   ixtiyoriy muddat). Bitta mijoz + tovar uchun bitta qoida.
     GET    /mijozlar/:id/skidkalar
     PUT    /mijozlar/:id/skidkalar            { qatorlar: [{ tovar_id, tur, qiymat, dan?, gacha?, izoh? }] } — qo'shish / yangilash
     DELETE /mijozlar/:id/skidkalar/:tovar_id
   Diller mijozida faqat ko'rish: diller narxni o'zi qo'yadi. Backend 400/403 xabari o'zgarishsiz ko'rsatiladi. */
import { ref, computed, watch } from 'vue'
// @ts-ignore
import { api, avtolavkaApi } from '@/api/api'

const props = defineProps<{ mijozId: number }>()

interface Qator { tovar_id: number | null; tovar_matn: string; tur: 'foiz' | 'summa'; qiymat: string; dan: string; gacha: string; izoh: string; qulf: boolean }

const rows = ref<any[]>([])
const diller = ref(false)
const yuklanmoqda = ref(false)
const xato = ref('')
const tovarlar = ref<any[]>([])

const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(Number(v) || 0))
const son = (v: unknown) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) || 0
const sanaQ = (s: string | null) => (s ? String(s).slice(0, 10).split('-').reverse().join('.') : '')
const skidkaMatn = (r: any) => (r.tur === 'foiz' ? `${String(r.qiymat).replace('.', ',')}%` : `−${fmt(r.qiymat)} so'm`)
const muddat = (r: any) => (!r.dan && !r.gacha ? 'Cheksiz' : `${r.dan ? sanaQ(r.dan) : '…'} – ${r.gacha ? sanaQ(r.gacha) : 'cheksiz'}`)
const HOLAT: Record<string, { nom: string; sinf: string }> = {
  amalda: { nom: 'Amalda', sinf: 'ok' }, kutilmoqda: { nom: 'Boshlanmagan', sinf: 'kut' }, tugagan: { nom: 'Tugagan', sinf: 'tug' },
}

async function yukla() {
  yuklanmoqda.value = true; xato.value = ''
  try {
    const d = await api.get(`/mijozlar/${props.mijozId}/skidkalar`)
    rows.value = d?.rows || []; diller.value = !!d?.mijoz?.diller
  } catch (e: any) { xato.value = e?.message || "Skidkalarni yuklab bo'lmadi" }
  finally { yuklanmoqda.value = false }
}
async function tovarlarniYukla() {
  if (tovarlar.value.length) return
  try {
    const d = await api.get('/tovar?limit=1000').catch(() => avtolavkaApi.tovarlar())
    const r: any[] = Array.isArray(d) ? d : d?.data || d?.rows || []
    tovarlar.value = r.filter(t => !t.turi || t.turi === 'tovar').map(t => ({ id: t.id ?? t.tovar_id, nomi: t.nomi ?? t.tovar_nomi }))
      .filter(t => t.id && t.nomi).sort((a, b) => String(a.nomi).localeCompare(String(b.nomi)))
  } catch { /* ro'yxat bo'sh qoladi — xabar formada */ }
}

/* ── Qo'shish / tahrirlash formasi (bir nechta tovar bir yo'la) ── */
const forma = ref<Qator[] | null>(null)
const tahrir = ref(false)
const fXato = ref('')
const saqlanmoqda = ref(false)
// forma e'lon qilingandan keyin: mijoz almashsa ochiq forma yopiladi va ro'yxat qayta yuklanadi
watch(() => props.mijozId, () => { forma.value = null; yukla() }, { immediate: true })
const bosh = (): Qator => ({ tovar_id: null, tovar_matn: '', tur: 'foiz', qiymat: '', dan: '', gacha: '', izoh: '', qulf: false })

function qoshishOch() { tahrir.value = false; fXato.value = ''; forma.value = [bosh()]; tovarlarniYukla() }
function tahrirOch(r: any) {
  tahrir.value = true; fXato.value = ''
  forma.value = [{ tovar_id: r.tovar_id, tovar_matn: r.tovar_nomi, tur: r.tur, qiymat: String(r.qiymat), dan: r.dan || '', gacha: r.gacha || '', izoh: r.izoh || '', qulf: true }]
}
/* Qidiruvli tanlov: yozilgan nom ro'yxatdagi tovarga aynan mos kelsa — o'sha tanlanadi */
function tovarTanla(q: Qator) {
  const m = q.tovar_matn.trim().toLowerCase()
  const t = tovarlar.value.find(x => String(x.nomi).toLowerCase() === m)
  q.tovar_id = t ? t.id : null
  if (t) q.tovar_matn = t.nomi
}
const borId = computed(() => new Set(rows.value.map(r => r.tovar_id)))

function tekshir(): string {
  const f = forma.value || []
  const kor = new Set<number>()
  for (const [i, q] of f.entries()) {
    const n = f.length > 1 ? `${i + 1}-qator: ` : ''
    if (!q.tovar_id) return `${n}Tovarni ro'yxatdan tanlang`
    if (kor.has(q.tovar_id)) return `${n}"${q.tovar_matn}" ikki marta kiritilgan`
    kor.add(q.tovar_id)
    const v = son(q.qiymat)
    if (!(v > 0)) return `${n}Skidka qiymatini kiriting`
    if (q.tur === 'foiz' && v >= 100) return `${n}Foiz 100 dan kichik bo'lsin`
    if (q.dan && q.gacha && q.dan > q.gacha) return `${n}Muddat boshi oxiridan keyin bo'lmaydi`
  }
  return ''
}
async function saqla() {
  if (!forma.value || saqlanmoqda.value) return
  fXato.value = tekshir()
  if (fXato.value) return
  saqlanmoqda.value = true
  try {
    const d = await api.put(`/mijozlar/${props.mijozId}/skidkalar`, {
      qatorlar: forma.value.map(q => ({
        tovar_id: q.tovar_id, tur: q.tur, qiymat: son(q.qiymat), dan: q.dan || null, gacha: q.gacha || null, izoh: q.izoh.trim() || null,
      })),
    })
    rows.value = d?.rows || rows.value; diller.value = !!d?.mijoz?.diller
    forma.value = null
  } catch (e: any) { fXato.value = e?.message || "Saqlab bo'lmadi" }
  finally { saqlanmoqda.value = false }
}
async function ochir(r: any) {
  if (!await tasdiqla(`"${r.tovar_nomi}" uchun skidka (${skidkaMatn(r)}) olib tashlansinmi?`)) return
  xato.value = ''
  try { await api.delete(`/mijozlar/${props.mijozId}/skidkalar/${r.tovar_id}`); rows.value = rows.value.filter(x => x.tovar_id !== r.tovar_id) }
  catch (e: any) { xato.value = e?.message || "O'chirib bo'lmadi" }
}
</script>

<template>
  <div class="ms">
    <div class="ms-hd">
      <p>Shu mijozga ayrim tovarlar arzonroq sotiladi. Skidka web va agent ilovasidagi narxga avtomatik qo'llanadi.</p>
      <button v-if="!diller && !forma" type="button" class="ms-btn ms-btn--p" @click="qoshishOch">+ Skidka qo'shish</button>
    </div>
    <p v-if="diller" class="ms-eslatma">Bu diller mijozi — skidka berilmaydi. Diller narxni o'zi qo'yadi.</p>
    <p v-if="xato" class="ms-xato">{{ xato }}</p>

    <!-- Forma -->
    <div v-if="forma" class="ms-f">
      <b class="ms-f-t">{{ tahrir ? 'Skidkani tahrirlash' : "Skidka qo'shish" }}</b>
      <div v-for="(q, i) in forma" :key="i" class="ms-q">
        <label class="ms-in ms-in--tovar">
          <span>Tovar</span>
          <input v-model="q.tovar_matn" :list="`ms-tovarlar-${mijozId}`" :disabled="q.qulf" placeholder="Nomini yozib tanlang" autocomplete="off" @input="tovarTanla(q)" @change="tovarTanla(q)"/>
          <small v-if="!q.qulf && q.tovar_id && borId.has(q.tovar_id)" class="ms-ogoh">Bu tovarda skidka bor — yangisi bilan almashadi</small>
        </label>
        <label class="ms-in ms-in--tur">
          <span>Tur</span>
          <Tanlov ikon="narx" v-model="q.tur"><option value="foiz">Foiz (%)</option><option value="summa">So'm</option></Tanlov>
        </label>
        <label class="ms-in ms-in--q">
          <span>{{ q.tur === 'foiz' ? 'Foiz' : "So'm (donasidan)" }}</span>
          <input v-model="q.qiymat" inputmode="decimal" :placeholder="q.tur === 'foiz' ? '10' : '1500'"/>
        </label>
        <label class="ms-in ms-in--s"><span>Dan <i>(ixtiyoriy)</i></span><input v-model="q.dan" type="date" :max="q.gacha || undefined"/></label>
        <label class="ms-in ms-in--s"><span>Gacha <i>(ixtiyoriy)</i></span><input v-model="q.gacha" type="date" :min="q.dan || undefined"/></label>
        <label class="ms-in ms-in--izoh"><span>Izoh</span><input v-model="q.izoh" maxlength="255" placeholder="Ixtiyoriy"/></label>
        <button v-if="forma.length > 1" type="button" class="ms-x" title="Qatorni olib tashlash" @click="forma.splice(i, 1)">×</button>
      </div>
      <datalist :id="`ms-tovarlar-${mijozId}`"><option v-for="t in tovarlar" :key="t.id" :value="t.nomi"/></datalist>
      <p v-if="fXato" class="ms-xato">{{ fXato }}</p>
      <div class="ms-f-ft">
        <button v-if="!tahrir" type="button" class="ms-btn" @click="forma.push(bosh())">+ Yana tovar</button>
        <span class="ms-bosh-joy"/>
        <button type="button" class="ms-btn" :disabled="saqlanmoqda" @click="forma = null">Bekor qilish</button>
        <button type="button" class="ms-btn ms-btn--p" :disabled="saqlanmoqda" @click="saqla">{{ saqlanmoqda ? 'Saqlanmoqda…' : 'Skidkani saqlash' }}</button>
      </div>
    </div>

    <!-- Jadval -->
    <div class="ms-tw">
      <table v-if="rows.length" class="ms-t">
        <thead><tr><th>Tovar</th><th>Skidka</th><th class="r">Asl narx → skidkali</th><th>Muddat</th><th>Holat</th><th>Izoh</th><th>Kim o'zgartirgan</th><th/></tr></thead>
        <tbody>
          <tr v-for="r in rows" :key="r.tovar_id" :class="{ xira: r.holat === 'tugagan' }">
            <td><b>{{ r.tovar_nomi }}</b></td>
            <td class="ms-sk">{{ skidkaMatn(r) }}</td>
            <td class="r">
              <template v-if="r.asl_narx > 0"><s>{{ fmt(r.asl_narx) }}</s> → <b>{{ fmt(r.skidkali_narx) }}</b></template>
              <span v-else class="ms-mut" title="Bu mijoz uchun tovar narxi belgilanmagan">narx yo'q</span>
            </td>
            <td>{{ muddat(r) }}</td>
            <td><span class="ms-h" :class="HOLAT[r.holat]?.sinf">{{ HOLAT[r.holat]?.nom || r.holat }}</span></td>
            <td class="ms-iz">{{ r.izoh || '—' }}</td>
            <td class="ms-mut">{{ r.user_nomi || '—' }}<small v-if="r.updatedAt">{{ sanaQ(r.updatedAt) }}</small></td>
            <td class="ms-am">
              <template v-if="!diller">
                <button type="button" class="ms-lnk" @click="tahrirOch(r)">Tahrirlash</button>
                <button type="button" class="ms-lnk bad" @click="ochir(r)">O'chirish</button>
              </template>
            </td>
          </tr>
        </tbody>
      </table>
      <Skelet v-else-if="yuklanmoqda" :qator="4"/>
      <div v-else-if="!xato" class="ms-bosh"><b>Skidka yo'q</b>Bu mijoz hamma tovarni odatdagi narxda oladi.</div>
    </div>
  </div>
</template>

<style scoped>
.ms { --l:var(--card-border, var(--line, #e5e7eb)); --i:var(--title, var(--ink, #111827)); --m:var(--muted, var(--mut, #6b7280)); --s:var(--card-bg, var(--surface, #fff)); --h:var(--mini-bg, var(--hov, #f5f3ff));
  display:flex; flex-direction:column; gap:12px; color:var(--i); font-size:13px; }
.ms-hd { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.ms-hd p { margin:0; color:var(--m); font-size:12.5px; }
.ms-btn { height:34px; padding:0 13px; border-radius:8px; border:1px solid var(--l); background:var(--s); color:var(--i); font:inherit; font-size:13px; font-weight:500; cursor:pointer; white-space:nowrap; }
.ms-btn:hover:not(:disabled) { border-color:#c4b5fd; color:#6d28d9; }
.ms-btn:disabled { opacity:.55; cursor:default; }
.ms-btn--p { background:#7c3aed; border-color:#7c3aed; color:#fff; }
.ms-btn--p:hover:not(:disabled) { background:#6d28d9; color:#fff; }
.ms-eslatma { margin:0; padding:9px 12px; border-radius:9px; background:#eff6ff; color:#1d4ed8; }
.ms-xato { margin:0; padding:9px 12px; border-radius:9px; background:#fef2f2; color:#b91c1c; }
.ms-f { display:flex; flex-direction:column; gap:10px; padding:14px; border:1px solid var(--l); border-radius:12px; background:var(--h); }
.ms-f-t { font-size:13.5px; }
.ms-q { display:grid; grid-template-columns:minmax(180px, 2fr) 110px 120px 140px 140px minmax(120px, 1.2fr) auto; gap:8px; align-items:start; }
.ms-in { display:flex; flex-direction:column; gap:4px; min-width:0; }
.ms-in span { font-size:11.5px; font-weight:600; color:var(--m); }
.ms-in span i { font-style:normal; font-weight:400; }
.ms-in input, .ms-in select { height:36px; padding:0 9px; border:1px solid var(--l); border-radius:8px; background:var(--s); color:var(--i); font:inherit; font-size:13px; min-width:0; width:100%; box-sizing:border-box; }
.ms-in input:disabled { opacity:.7; }
.ms-ogoh { color:#b45309; font-size:11.5px; }
.ms-x { align-self:end; width:32px; height:36px; border:none; background:none; color:var(--m); font-size:20px; cursor:pointer; }
.ms-x:hover { color:#dc2626; }
.ms-f-ft { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.ms-bosh-joy { flex:1; }
.ms-tw { overflow-x:auto; border:1px solid var(--l); border-radius:12px; }
.ms-t { width:100%; border-collapse:collapse; }
.ms-t th { text-align:left; padding:9px 12px; font-size:11px; font-weight:600; letter-spacing:.04em; text-transform:uppercase; color:var(--m); border-bottom:1px solid var(--l); white-space:nowrap; background:var(--h); }
.ms-t td { padding:10px 12px; border-bottom:1px solid var(--l); vertical-align:middle; white-space:nowrap; }
.ms-t tbody tr:last-child td { border-bottom:none; }
.ms-t .r { text-align:right; font-variant-numeric:tabular-nums; }
.ms-t tr.xira td { opacity:.6; }
.ms-t s { color:var(--m); }
.ms-sk { font-weight:700; color:#6d28d9; }
.ms-iz { white-space:normal !important; max-width:220px; color:var(--m); }
.ms-mut { color:var(--m); }
.ms-mut small { display:block; font-size:11px; }
.ms-h { display:inline-block; padding:2px 9px; border-radius:999px; font-size:11.5px; font-weight:600; }
.ms-h.ok { background:#dcfce7; color:#166534; }
.ms-h.kut { background:#fef3c7; color:#92400e; }
.ms-h.tug { background:#f1f5f9; color:#64748b; }
.ms-am { text-align:right; }
.ms-lnk { border:none; background:none; padding:2px 6px; font:inherit; font-size:12.5px; color:#6d28d9; cursor:pointer; }
.ms-lnk:hover { text-decoration:underline; }
.ms-lnk.bad { color:#dc2626; }
.ms-bosh { padding:28px 16px; text-align:center; color:var(--m); display:flex; flex-direction:column; gap:4px; }
.ms-bosh b { color:var(--i); }
@media (max-width:980px) { .ms-q { grid-template-columns:1fr 1fr; } .ms-in--tovar, .ms-in--izoh { grid-column:1 / -1; } }
</style>
