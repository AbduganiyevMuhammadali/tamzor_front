/* Kichik .xlsx yozuvchi — paketsiz. Excel fayli = siqilmagan ZIP ichidagi bir nechta XML.
   Bitta varaq: kataklar (son, matn, sana, formula), birlashtirilgan sarlavhalar, qotirilgan ustun/qatorlar, ustun eni. */
export type Uslub = 'matn' | 'sarlavha' | 'sana' | 'son' | 'miqdor' | 'jamiMatn' | 'jamiSon' | 'jamiMiqdor' | 'nom' | 'izoh'
export interface Katak { v?: string | number | null; s?: Uslub; /** "=" belgisisiz formula; v — hisoblangan qiymati */ f?: string }
export interface Varaq { nom: string; qatorlar: (Katak | null)[][]; birlashtir?: string[]; qotir?: { ustun: number; qator: number }; enlar?: number[] }

const esc = (s: unknown) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** 0 → A, 26 → AA */
export const ustunNomi = (i: number): string => (i >= 26 ? ustunNomi(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
/** 'YYYY-MM-DD' → Excel sana raqami */
export const sanaRaqami = (k: string) => Math.round((Date.parse(k + 'T00:00:00Z') - Date.UTC(1899, 11, 30)) / 864e5)

const TARTIB: Uslub[] = ['matn', 'sarlavha', 'sana', 'son', 'miqdor', 'jamiMatn', 'jamiSon', 'jamiMiqdor', 'nom', 'izoh']
const xf = (fmt: number, font: number, fill: number, border: number, al = '') => `<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${al ? ` applyAlignment="1"><alignment ${al}/></xf>` : '/>'}`
const USLUBLAR = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd\\.mm\\.yyyy"/><numFmt numFmtId="165" formatCode="#,##0.0##"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><sz val="10"/><color rgb="FF64748B"/><name val="Calibri"/></font></fonts>
<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEDE9FE"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(t => `<${t} style="thin"><color rgb="FFD1D5DB"/></${t}>`).join('')}<diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${TARTIB.length}">${[xf(0, 0, 0, 1), xf(0, 1, 2, 1, 'horizontal="center" vertical="center" wrapText="1"'), xf(164, 1, 2, 1, 'horizontal="center" vertical="center"'), xf(3, 0, 0, 1), xf(165, 0, 0, 1), xf(0, 1, 3, 1), xf(3, 1, 3, 1), xf(165, 1, 3, 1), xf(0, 2, 0, 0), xf(0, 3, 0, 0)].join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

// Butun miqdor kasrsiz formatda: "#,##0.###" Excel'da 105 ni "105," qilib ko'rsatadi
const uslub = (k: Katak): Uslub => { const s = k.s || 'matn'; return typeof k.v === 'number' && Number.isInteger(k.v) ? (s === 'miqdor' ? 'son' : s === 'jamiMiqdor' ? 'jamiSon' : s) : s }
function varaqXml(v: Varaq) {
  const q = v.qotir
  const ko = q ? `<sheetViews><sheetView workbookViewId="0"><pane xSplit="${q.ustun}" ySplit="${q.qator}" topLeftCell="${ustunNomi(q.ustun)}${q.qator + 1}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` : ''
  const en = v.enlar?.length ? `<cols>${v.enlar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''
  const qat = v.qatorlar.map((r, y) => `<row r="${y + 1}">${r.map((k, x) => {
    if (!k) return ''
    const a = `r="${ustunNomi(x)}${y + 1}" s="${TARTIB.indexOf(uslub(k))}"`, f = k.f ? `<f>${esc(k.f)}</f>` : ''
    if (k.v === null || k.v === undefined || k.v === '') return `<c ${a}>${f}</c>`
    return typeof k.v === 'number' ? `<c ${a}>${f}<v>${k.v}</v></c>` : `<c ${a} t="inlineStr"><is><t xml:space="preserve">${esc(k.v)}</t></is></c>`
  }).join('')}</row>`).join('')
  const b = v.birlashtir?.length ? `<mergeCells count="${v.birlashtir.length}">${v.birlashtir.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${ko}${en}<sheetData>${qat}</sheetData>${b}<pageSetup orientation="landscape" fitToHeight="0"/></worksheet>`
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]!) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
function zip(fayllar: [string, string][]): Blob {
  const kod = new TextEncoder(), qism: Uint8Array[] = [], markaz: Uint8Array[] = []
  let joy = 0
  const bosh = (o: number, sig: number, uz: number, yoz: (d: DataView) => void) => { const b = new Uint8Array(uz), d = new DataView(b.buffer); d.setUint32(o, sig, true); yoz(d); return b }
  for (const [nom, matn] of fayllar) {
    const n = kod.encode(nom), m = kod.encode(matn), crc = crc32(m)
    const umumiy = (d: DataView, o: number) => { d.setUint16(o, 20, true); d.setUint16(o + 2, 0x0800, true); d.setUint16(o + 8, 0x21, true); d.setUint32(o + 10, crc, true); d.setUint32(o + 14, m.length, true); d.setUint32(o + 18, m.length, true); d.setUint16(o + 22, n.length, true) }
    const l = bosh(0, 0x04034b50, 30, d => umumiy(d, 4))
    const c = bosh(0, 0x02014b50, 46, d => { d.setUint16(4, 20, true); umumiy(d, 6); d.setUint32(42, joy, true) })
    qism.push(l, n, m); markaz.push(c, n); joy += l.length + n.length + m.length
  }
  const uz = markaz.reduce((s, x) => s + x.length, 0)
  const oxir = bosh(0, 0x06054b50, 22, d => { d.setUint16(8, fayllar.length, true); d.setUint16(10, fayllar.length, true); d.setUint32(12, uz, true); d.setUint32(16, joy, true) })
  return new Blob([...qism, ...markaz, oxir] as BlobPart[], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export function xlsxBlob(v: Varaq): Blob {
  const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006'
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', T = 'application/vnd.openxmlformats-officedocument.spreadsheetml'
  return zip([
    ['[Content_Types].xml', `${X}<Types xmlns="${P}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${T}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${T}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${T}.styles+xml"/></Types>`],
    ['_rels/.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${X}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="${esc(v.nom.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/worksheets/sheet1.xml', varaqXml(v)],
    ['xl/styles.xml', USLUBLAR],
  ])
}
export function xlsxYukla(faylNomi: string, v: Varaq) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(xlsxBlob(v)); a.download = faylNomi.endsWith('.xlsx') ? faylNomi : faylNomi + '.xlsx'
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
