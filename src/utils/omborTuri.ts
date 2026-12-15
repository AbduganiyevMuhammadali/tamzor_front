/* OMBOR TURI VA BRAK (backend §39.3): qoldiq qatorida `ombor_turi` ('kompaniya' | 'agent' | 'diller') va `brak` (bool) keladi.
   Bu maydonlar kelmasa (backend hali yangilanmagan) — vaqtincha ombor nomidan aniqlanadi: aks holda brak sotiladigan
   qoldiqqa qo'shilib ketardi. Backend yangilangach zaxira yo'l o'zi ishlatilmay qoladi. */
export type OmborTuri = 'kompaniya' | 'agent' | 'diller'
interface Qator { ombor?: string | null; nomi?: string | null; ombor_turi?: string | null; brak?: boolean | number | null; agent_nomi?: string | null }

const nom = (r: Qator) => String(r.ombor ?? r.nomi ?? '').trim()

export function omborTuri(r: Qator): OmborTuri {
  if (r.ombor_turi === 'kompaniya' || r.ombor_turi === 'agent' || r.ombor_turi === 'diller') return r.ombor_turi
  return /^agent:/i.test(nom(r)) ? 'agent' : /^diller:/i.test(nom(r)) ? 'diller' : 'kompaniya'
}
export function brakmi(r: Qator): boolean {
  if (r.brak !== undefined && r.brak !== null) return !!r.brak
  return /\(brak\)\s*$/i.test(nom(r)) || /^brak ombori$/i.test(nom(r))
}
/** "Agent: Abbos (brak)" → "Abbos": agentning asosiy va brak ombori bitta guruhda turishi uchun */
export const omborEgasi = (r: Qator): string => r.agent_nomi || nom(r).replace(/^(agent|diller):\s*/i, '').replace(/\s*\(brak\)\s*$/i, '')

export const OMBOR_TABLAR: { k: OmborTuri; nom: string }[] = [
  { k: 'kompaniya', nom: 'Kompaniya omborlari' }, { k: 'agent', nom: 'Agent omborlari' }, { k: 'diller', nom: 'Diller omborlari' },
]
