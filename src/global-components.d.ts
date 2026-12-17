import type Tanlov from './components/Tanlov.vue'
import type Ikon from './components/Ikon.vue'
import type Skelet from './components/Skelet.vue'

// main.ts da global ro'yxatdan o'tgan komponentlar
declare module 'vue' {
  export interface GlobalComponents { Tanlov: typeof Tanlov; Ikon: typeof Ikon; Skelet: typeof Skelet }
}
export {}
