import './assets/main.css'
import './assets/harakat.css'

import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { rejimStore } from './stores/rejim'
import { vMaydon } from './validation/useForma'
import Tanlov from './components/Tanlov.vue'
import Ikon from './components/Ikon.vue'
import Skelet from './components/Skelet.vue'

// Biznes rejimi (distributsiya | optom) menyu va yo'naltirishdan oldin aniq bo'lishi kerak
rejimStore.yukla().finally(() => {
  createApp(App).use(router).component('Tanlov', Tanlov).component('Ikon', Ikon).component('Skelet', Skelet).directive('maydon', vMaydon).mount('#app')
})
