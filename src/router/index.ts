import { sorovBoshlandi } from '@/utils/tarmoq'
import { createRouter, createWebHistory } from 'vue-router'
import { authStore } from '@/stores/auth'
import { rejimStore, type Rejim } from '@/stores/rejim'
import { KOCHIRISH_KORISH, DILLER_KORISH } from '@/layouts/nav'

/* meta.faqat — sahifa faqat shu biznes rejimida ochiladi (stores/rejim.ts).
   D — distributsiyaga xos: agent, dostavchik, buyurtma zanjiri, Van Sell. */
const D = { faqat: 'distributsiya' as Rejim }

const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/login',
      name: 'Login',
      component: () => import('../pages/login/index.vue'),
      meta: { public: true },
    },
    {
      path: '/',
      component: () => import('../layouts/MainLayout.vue'),
      children: [
        { path: '', redirect: '/dashboard' },
        { path: 'dashboard',        name: 'Dashboard',        meta: { module: 'dashboard' },        component: () => import('../pages/dashboard/index.vue') },
        { path: 'supervayzer',      name: 'Supervayzer',      meta: { module: 'supervayzer', ...D },      component: () => import('../pages/supervayzer/index.vue') },

        /* ── Agentlar bo'limi ──────────────────────────────────────
           Agentga oid barcha sahifa shu bo'lim ostida. Eski yo'llar
           (hisobot/agent-*) pastda yangisiga redirect qilinadi. */
        { path: 'agentlar',           redirect: '/agentlar/royxat' },
        { path: 'agentlar/nazorat',   redirect: '/agentlar/royxat' },
        { path: 'agentlar/online',    name: 'AgentOnline',   meta: { module: 'supervayzer', ...D }, component: () => import('../pages/hisobot/agent-online.vue') },
        { path: 'agentlar/tashrif',   name: 'AgentTashrif',  meta: { module: 'supervayzer', ...D }, component: () => import('../pages/hisobot/agent-tashrif.vue') },
        { path: 'agentlar/masofa',    name: 'AgentMasofa',   meta: { module: 'supervayzer', ...D }, component: () => import('../pages/hisobot/agent-masofa.vue') },
        { path: 'agentlar/royxat',    name: 'AgentRoyxat',   meta: { module: 'supervayzer', ...D }, component: () => import('../pages/supervayzer/index.vue') },
        { path: 'agentlar/plan',      name: 'AgentPlan',     meta: { module: 'supervayzer', ...D }, component: () => import('../pages/hisobot/agentlar.vue') },
        { path: 'agentlar/marshrut',  redirect: '/agentlar/royxat' },
        { path: 'agentlar/mobil',     redirect: '/agentlar/royxat' },
        /* Distributsiya zanjiri (buyurtma, ariza, dostavchik, trip sheet, yig'ish) olib tashlangan — faqat Van Sell.
           Eski havolalar yangi joyiga yo'naltiriladi. */
        { path: 'sotuvlar',              redirect: '/avtolavka/sotuvlar' },
        { path: 'sotuvlar/hisobot',      redirect: '/hisobot/sotuv' },
        { path: 'sotuvlar/:eski(.*)',    redirect: '/avtolavka/sotuvlar' },
        // Avtolavka — butun jarayon bitta markazda (yuklash, savdo, qabul, kassa, solishtirma)
        { path: 'avtolavka',             name: 'Avtolavka',            meta: { module: 'avtolavka', ...D }, component: () => import('../pages/avtolavka/index.vue') },
        { path: 'avtolavka/sotuvlar',    name: 'AvtolavkaSotuvlar',    meta: { module: 'avtolavka', ...D }, component: () => import('../pages/avtolavka/agent-sotuvlar.vue') },
        { path: 'dillerlar/sotuvlar',    name: 'DillerSotuvlar',       meta: { module: 'avtolavka', ...D }, component: () => import('../pages/dillerlar/sotuvlar.vue') },
        { path: 'dillerlar',           name: 'Dillerlar',         meta: { ruxsat: DILLER_KORISH, ...D }, component: () => import('../pages/dillerlar/index.vue') },
        { path: 'dillerlar/:id(\\d+)',  name: 'DillerKarta',       meta: { ruxsat: DILLER_KORISH, ...D }, component: () => import('../pages/dillerlar/karta.vue') },
        { path: 'buyumlar',            name: 'Buyumlar',          meta: { ruxsat: KOCHIRISH_KORISH, tab: 'royxat', ...D },     component: () => import('../pages/buyumlar/index.vue') },
        { path: 'buyumlar/harakatlar', name: 'BuyumHarakatlar',   meta: { ruxsat: KOCHIRISH_KORISH, tab: 'harakatlar', ...D }, component: () => import('../pages/buyumlar/index.vue') },
        { path: 'buyumlar/hisobot',    name: 'BuyumHisobot',      meta: { ruxsat: KOCHIRISH_KORISH, tab: 'hisobot', ...D },    component: () => import('../pages/buyumlar/index.vue') },
        { path: 'avtolavka/almashtirishlar', name: 'AvtolavkaAlmashtirishlar', meta: { module: 'avtolavka', ...D }, component: () => import('../pages/avtolavka/almashtirishlar.vue') },
        { path: 'avtolavka/brak',         name: 'AvtolavkaBrak',         meta: { module: 'avtolavka', ...D }, component: () => import('../pages/avtolavka/brak.vue') },
        { path: 'avtolavka/kochirish',    name: 'AvtolavkaKochirish',    meta: { ruxsat: KOCHIRISH_KORISH, ...D }, component: () => import('../pages/avtolavka/kochirish.vue') },
        { path: 'avtolavka/qaytarishlar', name: 'AvtolavkaQaytarishlar', meta: { module: 'avtolavka', ...D }, component: () => import('../pages/avtolavka/qaytarishlar.vue') },
        { path: 'avtolavka/sotuv',       name: 'AvtolavkaSotuv',       meta: { module: 'avtolavka', ...D }, component: () => import('../pages/avtolavka/sotuv.vue') },
        { path: 'avtolavka/:eski(yuklash|qabul|solishtirma)', redirect: '/avtolavka' },
        // Optom — mijozga skladdan sotish va sotuvlar jurnali (agent / mashina yo'q)
        { path: 'sotuv',                 name: 'OptomSotuv',           meta: { module: 'sotuvlar', faqat: 'optom' }, component: () => import('../pages/avtolavka/sotuv.vue') },
        { path: 'sotuv/jurnal',          name: 'OptomSotuvlar',        meta: { module: 'sotuvlar', faqat: 'optom' }, component: () => import('../pages/avtolavka/sotuvlar.vue') },
        { path: 'mijozlar',         name: 'Mijozlar',         meta: { module: 'mijozlar' },         component: () => import('../pages/mijozlar/index.vue') },
        { path: 'mijozlar/xarita',  name: 'MijozlarXarita',   meta: { module: 'mijozlar', ...D },         component: () => import('../pages/mijozlar/xarita.vue') },
        { path: 'mijozlar/oldi-berdi', name: 'MijozlarOldiBerdi', meta: { module: 'mijozlar' },    component: () => import('../pages/mijozlar/oldi-berdi.vue') },
        { path: 'moliya',           name: 'Moliya',           meta: { module: 'moliya' },           component: () => import('../pages/moliyalar/index.vue') },
        { path: 'moliya/kassalar',     name: 'MoliyaKassalar',     meta: { module: 'moliya', tab: 'kassalar', ...D },     component: () => import('../pages/moliyalar/kassalar.vue') },
        { path: 'moliya/plastik',      name: 'MoliyaPlastik',      meta: { module: 'moliya', tab: 'plastik', ...D },      component: () => import('../pages/moliyalar/kassalar.vue') },
        { path: 'moliya/topshiruvlar', name: 'MoliyaTopshiruvlar', meta: { module: 'moliya', tab: 'topshiruvlar', ...D }, component: () => import('../pages/moliyalar/kassalar.vue') },
        { path: 'moliya/xarajatlar', name: 'MoliyaXarajatlar', meta: { module: 'moliya' },          component: () => import('../pages/moliyalar/xarajatlar.vue') },
        { path: 'moliya/qarzlar',   name: 'MoliyaQarzlar',    meta: { module: 'moliya' },           component: () => import('../pages/moliyalar/qarzlar.vue') },
        { path: 'moliya/oylik',     name: 'MoliyaOylik',      meta: { module: 'moliya' },           component: () => import('../pages/moliyalar/oylik.vue') },
        { path: 'ombor',              name: 'Ombor',            meta: { module: 'ombor' },            component: () => import('../pages/ombor/index.vue') },
        { path: 'ombor/prixod',     name: 'Prixod',           meta: { module: 'ombor' },            component: () => import('../pages/ombor/prixod/index.vue') },
        { path: 'ombor/prixod/:id', name: 'PrixodForm',       meta: { module: 'ombor' },            component: () => import('../pages/ombor/prixod/form.vue') },
        { path: 'ombor/qoldiqlar',  name: 'OmborQoldiqlar',   meta: { module: 'ombor' },            component: () => import('../pages/ombor/qoldiqlar.vue') },
        { path: 'ombor/partiya',    name: 'OmborPartiya',     meta: { module: 'ombor' },            component: () => import('../pages/ombor/partiya.vue') },
        { path: 'ombor/yigish',     redirect: '/ombor' },
        { path: 'ombor/qaytarish-qabul', redirect: '/ombor' },
        // 2026-12-15 ishlab chiqarish olib tashlandi (eski havolalar Bosh sahifaga):
        { path: 'ishlab/:eski(.*)?', redirect: '/dashboard' },
  // { path: 'ishlab',           name: 'Ishlab',           meta: { module: 'ishlab' },           component: () => import('../pages/ishlab/index.vue') },
  // { path: 'ishlab/:id',       name: 'IshlabForm',       meta: { module: 'ishlab' },           component: () => import('../pages/ishlab/form.vue') },
        { path: 'yetkazuvchilar',     name: 'Yetkazuvchilar',     meta: { module: 'ombor' },   component: () => import('../pages/yetkazuvchilar/index.vue') },
        { path: 'yetkazuvchilar/:id', name: 'YetkazuvchiDetail', meta: { module: 'ombor' },   component: () => import('../pages/yetkazuvchilar/detail.vue') },
        { path: 'hisobot',          name: 'Hisobot',          meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/index.vue') },
        { path: 'hisobot/biznes',   name: 'HisobotBiznes',   meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/biznes.vue') },
        { path: 'hisobot/sotuv',    name: 'HisobotSotuv',    meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/sotuv.vue') },
        { path: 'hisobot/qarzlar',  name: 'HisobotQarzlar',  meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/qarzlar.vue') },
        { path: 'hisobot/kirim',    name: 'HisobotKirim',    meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/kirim.vue') },
        { path: 'hisobot/tovarlar', name: 'HisobotTovarlar', meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/tovarlar.vue') },
        { path: 'hisobot/ombor',    name: 'HisobotOmbor',    meta: { module: 'hisobot' },          component: () => import('../pages/hisobot/ombor.vue') },
        { path: 'hisobot/register',       name: 'HisobotRegister',       meta: { module: 'hisobot' }, component: () => import('../pages/hisobot/register.vue') },
        { path: 'hisobot/yetkazuvchilar', name: 'HisobotYetkazuvchilar', meta: { module: 'hisobot' }, component: () => import('../pages/hisobot/yetkazuvchilar.vue') },
        { path: 'hisobot/agentlar',      redirect: '/agentlar/plan' },
        { path: 'hisobot/agent-nazorat', redirect: '/agentlar/nazorat' },
        { path: 'hisobot/mobil',         redirect: '/agentlar/mobil' },
        { path: 'hisobot/kunlik-sotuv',   name: 'HisobotKunlikSotuv',   meta: { module: 'hisobot', ...D }, component: () => import('../pages/hisobot/kunlik-sotuv.vue') },
        { path: 'hisobot/agent-qarz',     name: 'HisobotAgentQarz',     meta: { module: 'hisobot', ...D }, component: () => import('../pages/hisobot/agent-qarz.vue') },
        { path: 'hisobot/mijoz-faollik',  name: 'HisobotMijozFaollik',  meta: { module: 'hisobot' }, component: () => import('../pages/hisobot/mijoz-faollik.vue') },
        { path: 'hisobot/reyting',        name: 'HisobotReyting',        meta: { module: 'hisobot', ...D }, component: () => import('../pages/hisobot/reyting.vue') },
        { path: 'hisobot/xodim',          name: 'HisobotXodim',          meta: { module: 'hisobot', ...D }, component: () => import('../pages/hisobot/xodim.vue') },
        { path: 'hisobot/inkassatsiya',   name: 'HisobotInkassatsiya',   meta: { module: 'hisobot', ...D }, component: () => import('../pages/hisobot/inkassatsiya.vue') },
        { path: 'hisobot/reja',          redirect: '/agentlar/marshrut' },
        { path: 'sozlamalar',       name: 'Sozlamalar',       meta: { module: 'sozlamalar' },       component: () => import('../pages/sozlamalar/index.vue') },
        { path: 'foydalanuvchilar', name: 'Foydalanuvchilar', meta: { module: 'foydalanuvchilar' }, component: () => import('../pages/foydalanuvchilar/index.vue') },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
})

/* Sahifa bo'lagi yuklanayotganda yuqorida yuklanish chizig'i ko'rinadi */
let otishTugat: (() => void) | null = null
const otishYop = () => { otishTugat?.(); otishTugat = null }
router.beforeEach((to, from) => { otishYop(); if (to.path !== from.path) otishTugat = sorovBoshlandi(true) })
router.afterEach(otishYop)
router.onError(otishYop)

router.beforeEach((to) => {
  const loggedIn = authStore.isLoggedIn.value

  // Login sahifasi
  if (to.meta.public) {
    if (loggedIn) return { path: '/dashboard' }
    return
  }

  // Login qilinmagan
  if (!loggedIn) return { name: 'Login' }

  // Bu biznes rejimida yo'q sahifa (masalan, optomda agent yoki Van Sell sahifasi)
  if (!rejimStore.mos(to.meta.faqat as Rejim | undefined)) return { path: '/dashboard' }

  // Bir nechta ruxsatdan biri yetarli bo'lgan sahifa (meta.ruxsat) — modul tekshiruvi o'rniga
  const juftlar = to.meta.ruxsat as [string, string][] | undefined
  if (juftlar) return juftlar.some(([mod, amal]) => authStore.hasPerm(mod, amal)) ? undefined : { path: '/dashboard' }

  // Modulga ruxsat tekshiruvi
  const module = to.meta.module as string | undefined
  if (module && !authStore.canView(module)) {
    // Ruxsati bor birinchi modulni topib u yerga yo'naltiramiz
    const user = authStore.state.user
    if (user?.role === 'Admin' || user?.role === 'Programmer') return

    const perms = user?.perms
    if (!perms) return { path: '/login' }

    const modules = rejimStore.isOptom.value
      ? ['dashboard','sotuvlar','mijozlar','moliya','ombor','hisobot','foydalanuvchilar','sozlamalar']
      : ['dashboard','avtolavka','supervayzer','mijozlar','moliya','ombor','hisobot','foydalanuvchilar','sozlamalar']
    // Optomda "sotuvlar" ruxsati skladdan sotish sahifasini ochadi (buyurtma zanjiri yo'q)
    const yol = (m: string) => (m === 'sotuvlar' && rejimStore.isOptom.value ? '/sotuv' : `/${m}`)
    for (const m of modules) {
      if (Array.isArray(perms[m]) && perms[m].includes('view')) {
        return { path: yol(m) }
      }
    }
    // Hech qanday ruxsat yo'q — logout
    authStore.logout()
    return { name: 'Login' }
  }
})

/* Server yangilangach ochiq turgan eski sahifa: eski fayl nomlari serverda yo'q, sahifa bo'lagi yuklanmaydi va
   o'tish jim to'xtab qoladi (masalan, "Kirish" bosilganda hech narsa bo'lmaydi). Bunday xatoda sahifani
   o'sha manzilga to'liq qayta yuklaymiz — yangi versiya olinadi. Cheksiz aylanmasligi uchun 10 soniyada bir marta. */
const BOLAK_XATO = /dynamically imported module|Importing a module script failed|error loading dynamically imported|Unable to preload CSS|Loading chunk|Loading CSS chunk|Couldn't resolve component/i
function yangiVersiyagaOt(manzil: string) {
  const K = 'sellz_qayta_yuklash'
  try {
    if (Date.now() - Number(sessionStorage.getItem(K) || 0) < 10000) return
    sessionStorage.setItem(K, String(Date.now()))
  } catch { /* storage yo'q — baribir bir marta urinamiz */ }
  window.location.assign(manzil)
}
router.onError((xato, to) => {
  if (BOLAK_XATO.test(String(xato?.message || xato))) yangiVersiyagaOt(to?.fullPath || window.location.pathname)
})
// Vite: oldindan yuklanadigan bo'lak topilmasa (router'dan tashqaridagi dinamik importlar ham)
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  yangiVersiyagaOt(router.currentRoute.value.fullPath)
})

export default router
