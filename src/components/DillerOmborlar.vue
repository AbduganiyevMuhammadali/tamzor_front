<script setup lang="ts">
/* DILLER OMBORLARI (backend §39.3) — har diller: ombori va brak ombori, jami dona va summa.
   GET /dillerlar/omborlar. Bu manzil hali yo'q bo'lsa (eski backend) — dillerlar ro'yxati va kartalaridan yig'iladi. */
import { ref, computed, onMounted } from 'vue'
// @ts-ignore
import { dillerApi } from '@/api/api'
import { miqdorMatn } from '@/utils/birlik'

const props = withDefaults(defineProps<{ ixcham?: boolean; qidiruv?: string }>(), { ixcham: false, qidiruv: '' })
const emit = defineEmits<{ (e: 'jami', v: { soni: number; dona: number; summa: number; brakDona: number }): void }>()

interface Tovar { id: number | string; nomi: string; dona: number; narx: number; summa: number }
interface Diller { id: number; nomi: string; ombor: Tovar[]; brak: Tovar[]; dona: number; summa: number; brakDona: number }
const rows = ref<Diller[]>([]), yuklanmoqda = ref(true), xato = ref('')

const n = (v: unknown) => Number(v) || 0
const fmt = (v: number) => new Intl.NumberFormat('ru-RU').format(Math.round(n(v)))
const fmtDona = (v: number) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 }).format(n(v))
const massiv = (x: any): any[] => (Array.isArray(x) ? x : Array.isArray(x?.qatorlar) ? x.qatorlar : Array.isArray(x?.tovarlar) ? x.tovarlar : [])
const tovar = (t: any): Tovar => { const dona = n(t.dona ?? t.qoldiq_dona ?? t.qoldiq), narx = n(t.narx); return { id: t.tovar_id ?? t.id, nomi: t.nomi ?? t.tovar_nomi ?? '—', dona, narx, summa: t.summa != null ? n(t.summa) : Math.round(dona * narx) } }
const yig = (a: Tovar[], k: 'dona' | 'summa') => a.reduce((s, t) => s + t[k], 0)
function shakl(d: any): Diller {
  const ombor = massiv(d.ombor ?? d.tovarlar).map(tovar).filter(t => t.dona), brak = massiv(d.brak_ombor ?? d.brak).map(tovar).filter(t => t.dona)
  return { id: n(d.diller?.id ?? d.diller_id ?? d.id), nomi: d.diller?.fullname ?? d.fullname ?? d.diller_nomi ?? d.nomi ?? '—', ombor, brak,
    dona: d.jami_dona != null ? n(d.jami_dona) : yig(ombor, 'dona'), summa: d.jami_summa != null ? n(d.jami_summa) : yig(ombor, 'summa'), brakDona: yig(brak, 'dona') }
}
async function yukla() {
  yuklanmoqda.value = true; xato.value = ''
  try {
    let d: any
    try { d = await dillerApi.omborlar() }
    catch (e: any) {
      if (e?.status !== 404 && !(e?.status === 400 && /id noto/i.test(e.message || ''))) throw e
      const r = await dillerApi.royxat({ limit: 200 })
      d = await Promise.all((r?.data || []).map(async (x: any) => ({ ...await dillerApi.karta(x.id), diller: x })))
    }
    rows.value = (Array.isArray(d) ? d : d?.dillerlar || d?.data || d?.rows || []).map(shakl).filter((x: Diller) => x.id)
    emit('jami', { soni: rows.value.length, dona: rows.value.reduce((s, x) => s + x.dona, 0), summa: rows.value.reduce((s, x) => s + x.summa, 0), brakDona: rows.value.reduce((s, x) => s + x.brakDona, 0) })
  } catch (e: any) { if (e?.message !== 'session_expired') xato.value = e?.message || "Diller omborlarini yuklab bo'lmadi" }
  finally { yuklanmoqda.value = false }
}
onMounted(yukla)
defineExpose({ yukla })

const korinadi = computed(() => {
  const q = props.qidiruv.trim().toLowerCase()
  return !q ? rows.value : rows.value.filter(d => d.nomi.toLowerCase().includes(q) || [...d.ombor, ...d.brak].some(t => t.nomi.toLowerCase().includes(q)))
})
const jami = computed(() => ({ dona: korinadi.value.reduce((s, d) => s + d.dona, 0), summa: korinadi.value.reduce((s, d) => s + d.summa, 0) }))
</script>

<template>
  <div class="dom">
    <p v-if="xato" class="dom-xato">{{ xato }}</p>
    <div v-else-if="yuklanmoqda && !rows.length" class="dom-bosh">Yuklanmoqda…</div>
    <div v-else-if="!korinadi.length" class="dom-bosh">{{ qidiruv ? 'Qidiruv bo\'yicha topilmadi' : "Diller omborlari yo'q" }}</div>
    <template v-else>
      <p class="dom-jami">{{ korinadi.length }} ta diller · <b>{{ fmtDona(jami.dona) }}</b> dona · <b>{{ fmt(jami.summa) }}</b> so'm <span>(diller olgan narxida, kompaniya omboriga kirmaydi)</span></p>
      <div class="dom-grid" :class="{ ixcham }">
        <section v-for="d in korinadi" :key="d.id" class="dom-k">
          <header><RouterLink :to="`/dillerlar/${d.id}`" title="Diller kartasini ochish">{{ d.nomi }}</RouterLink><span><b>{{ fmt(d.summa) }}</b> so'm<small>{{ fmtDona(d.dona) }} dona</small></span></header>
          <table>
            <tbody>
              <tr v-for="t in d.ombor" :key="t.id"><td>{{ t.nomi }}</td><td class="r">{{ miqdorMatn(t.dona, t.id) }}</td><td class="r">{{ fmt(t.summa) }}</td></tr>
              <tr v-if="!d.ombor.length"><td colspan="3" class="dom-yoq">Omborida tovar yo'q</td></tr>
              <template v-if="d.brak.length">
                <tr class="dom-bh"><td colspan="3">Brak ombori — sotilmaydi</td></tr>
                <tr v-for="t in d.brak" :key="'b' + t.id" class="dom-br"><td>{{ t.nomi }}</td><td class="r">{{ miqdorMatn(t.dona, t.id) }}</td><td class="r">{{ t.summa ? fmt(t.summa) : '—' }}</td></tr>
              </template>
            </tbody>
          </table>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.dom { --l:var(--line, #e6e3ef); --i:var(--ink, #0f172a); --m:var(--mut, #64748b); --s:var(--surface, #fff); color:var(--i); font-size:13px; }
.dom-jami { margin:0 0 12px; color:var(--m); } .dom-jami b { color:var(--i); } .dom-jami span { font-size:12px; }
.dom-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:14px; align-items:start; } .dom-grid.ixcham { grid-template-columns:1fr; }
.dom-k { border:1px solid var(--l); border-radius:13px; background:var(--s); overflow:hidden; }
.dom-k header { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:13px 15px; border-bottom:1px solid var(--l); }
.dom-k header a { color:#7c3aed; font-weight:700; font-size:14.5px; text-decoration:none; } .dom-k header a:hover { text-decoration:underline; }
.dom-k header span { text-align:right; white-space:nowrap; } .dom-k header small { display:block; color:var(--m); font-size:12px; }
.dom-k table { width:100%; border-collapse:collapse; } .dom-k td { padding:8px 15px; border-bottom:1px solid var(--l); } .dom-k tr:last-child td { border-bottom:none; }
.dom-k .r { text-align:right; white-space:nowrap; font-variant-numeric:tabular-nums; }
.dom-bh td { background:rgba(220,38,38,.06); color:#b91c1c; font-size:12px; font-weight:600; padding:6px 15px; } .dom-br td { color:#b91c1c; }
.dom-yoq, .dom-bosh { color:var(--m); } .dom-bosh { padding:26px; text-align:center; }
.dom-xato { margin:0; padding:10px 13px; border-radius:9px; background:#fef2f2; color:#b91c1c; }
</style>
