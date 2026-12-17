import type Tanlov from './components/Tanlov.vue'

// main.ts da global ro'yxatdan o'tgan komponentlar
declare module 'vue' {
  export interface GlobalComponents { Tanlov: typeof Tanlov }
}
export {}
