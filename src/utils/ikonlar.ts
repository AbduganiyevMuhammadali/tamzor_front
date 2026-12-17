/* Yagona ikonkalar to'plami — 24×24, chiziqli, 1.75 qalinlik. Sahifada emoji yoki alohida svg o'rniga:
     <Ikon n="ombor"/>            — komponent (components/Ikon.vue, global)
     ikonSvg('hudud', 14)         — HTML matn ichida (xarita popup'lari)
     <Tanlov ikon="agent">        — tanlov maydonlari */
export const IKONLAR: Record<string, string> = {
  royxat: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  agent: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  dostavchi: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
  transport: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7.5" cy="17.5" r="2"/><circle cx="17.5" cy="17.5" r="2"/>',
  odamlar: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
  mijoz: '<path d="M4 10v9.5h16V10M3 10l1.6-5.5h14.8L21 10a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 19.5V15h4v4.5"/>',
  hudud: '<path d="M12 21.5s7-6.2 7-11.5a7 7 0 1 0-14 0c0 5.3 7 11.5 7 11.5z"/><circle cx="12" cy="10" r="2.5"/>',
  kassa: '<path d="M4 7.5V18a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5.5A1.5 1.5 0 0 1 4 6.5 1.5 1.5 0 0 1 5.5 5H17"/><path d="M16 14h.01"/>',
  naqd: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 12h.01M17.5 12h.01"/>',
  usul: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 12h.01M17.5 12h.01"/>',
  karta: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 14.5h3.5"/>',
  bank: '<path d="M3.5 9.5 12 4l8.5 5.5zM5.5 9.5V17M10 9.5V17M14 9.5V17M18.5 9.5V17M3.5 20h17"/>',
  ombor: '<path d="M3.5 20.5V9L12 4l8.5 5v11.5M7.5 20.5v-8h9v8M7.5 16.5h9"/>',
  tovar: '<path d="M12 3 4 7.3v9.4L12 21l8-4.3V7.3zM4 7.3l8 4.4 8-4.4M12 11.7V21"/>',
  turkum: '<path d="M12.6 3.5H4.5a1 1 0 0 0-1 1v8.1l8.2 8.2a1.5 1.5 0 0 0 2.1 0l7-7a1.5 1.5 0 0 0 0-2.1z"/><path d="M8 8h.01"/>',
  holat: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
  sinf: '<path d="m12 3.5-9 4.7 9 4.7 9-4.7zM3 12.5l9 4.7 9-4.7M3 16.5l9 4.7 9-4.7"/>',
  telegram: '<path d="M21 4 3 11l6.5 2.5L12 20l3-4 4 3z"/><path d="M9.5 13.5 21 4"/>',
  kun: '<rect x="4" y="5.5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
  rol: '<path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.7 7 9 4.1-1.3 7-4.7 7-9V6z"/><path d="m9.2 12 2 2 3.6-4"/>',
  narx: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2zM9 8.5h6M9 12.5h6"/>',
  olchov: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-2.5 6a2.7 2.7 0 0 0 5 0zM19 7l-2.5 6a2.7 2.7 0 0 0 5 0z"/>',
  hujjat: '<path d="M6.5 3.5h7l4.500 4.500v12.500H6.500zM13.500 3.500V8H18M9.500 12.500h5M9.500 16h5"/>',
  qidir: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  belgi: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  yop: '<path d="M18 6 6 18M6 6l12 12"/>',
  ogoh: '<path d="M10.4 4.6 2.9 17.500a1.850 1.850 0 0 0 1.600 2.800h15a1.850 1.850 0 0 0 1.600-2.800L13.600 4.600a1.850 1.850 0 0 0-3.200 0z"/><path d="M12 9.500v4M12 17h.01"/>',
  xato: '<circle cx="12" cy="12" r="8.5"/><path d="m9 9 6 6M15 9l-6 6"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11.500V16M12 8h.01"/>',
  savol: '<circle cx="12" cy="12" r="8.5"/><path d="M9.600 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1.100.800-1.100 1.500v.200M12 16.500h.01"/>',
  taqiq: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  ochir: '<path d="M4 7h16M9.500 7V4.500h5V7M6.500 7l.800 12a1.500 1.500 0 0 0 1.500 1.500h6.400a1.500 1.500 0 0 0 1.500-1.500l.800-12M10 11v5.500M14 11v5.500"/>',
  telefon: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>',
  kompyuter: '<rect x="3" y="4.500" width="18" height="12" rx="2"/><path d="M9 20.500h6M12 16.500v4"/>',
  qongiroq: '<path d="M5 4.500h3.500l1.800 4.300-2.200 1.600a12 12 0 0 0 5.500 5.500l1.600-2.200 4.300 1.800V19a2 2 0 0 1-2.200 2A16.500 16.500 0 0 1 3 6.700 2 2 0 0 1 5 4.500z"/>',
  soat: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5.200l3.300 2"/>',
  batareya: '<rect x="3" y="7.500" width="15.500" height="9" rx="2"/><path d="M21 11v2M6.500 10.500v3M9.500 10.500v3"/>',
  qayta: '<path d="M20 11.500a8 8 0 0 0-14.500-4L3.500 9.500M3.500 4.500v5h5M4 12.500a8 8 0 0 0 14.500 4l2-2M20.500 19.500v-5h-5"/>',
  savat: '<path d="M3 4.500h2.500l2.300 10.500h10l2.200-7.500H6.300"/><circle cx="9.500" cy="19" r="1.500"/><circle cx="16.500" cy="19" r="1.500"/>',
  yulduz: '<path d="m12 3.500 2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900-4.300-4.100 5.900-.800z"/>',
  bayroq: '<path d="M5.500 21V4M5.500 4.500h12l-2.500 4 2.500 4h-12"/>',
  aloqasiz: '<path d="M3 3l18 18M8.500 15.500a5 5 0 0 1 5.500-1M5 12a10 10 0 0 1 4-2.400M2 8.500a15 15 0 0 1 4.500-2.800M19 12a10 10 0 0 0-5.200-2.800M22 8.500A15 15 0 0 0 11 4.600M12 19.500h.01"/>',
  bosh: '<path d="M3.500 13.500 6 5.500h12l2.500 8v5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1zM3.500 13.500H8.500a3.500 3.500 0 0 0 7 0h5"/>',
}

/** Tayyor <svg> matni — v-html yoki xarita popup'i uchun */
export function ikonSvg(n: string, olcham = 14) {
  return `<svg width="${olcham}" height="${olcham}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;vertical-align:-2px">${IKONLAR[n] || ''}</svg>`
}
