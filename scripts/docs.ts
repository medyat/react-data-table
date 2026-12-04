// Spesifikasyon Vue paketindedir (docs/react-kararlar.md); markdown tablolarını okur. Hem üretici script'ler
// hem testler kullanır: 02 → tokens.css, 09 → core/i18n/{en,tr}.ts. Parser dokümanların tablo biçimine bağlıdır.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Yalnızca Node ortamında çalışır (script'ler ve node ortamlı testler); jsdom'da import.meta.url http şemalı olur.
// Kardeş repo varsayılandır; CI gibi başka bir yerleşimde DT_SPEC ile verilir.
const DOCS = process.env.DT_SPEC ?? fileURLToPath(new URL('../../data-table/docs/data-table/', import.meta.url))

/** Spesifikasyon yoksa doküman karşılaştırmalı testler atlanır; üretilmiş dosyalar repoda olduğu için build etkilenmez. */
export const hasSpec = (): boolean => existsSync(DOCS + '09-i18n.md')

export const readDoc = (name: string): string => readFileSync(DOCS + name, 'utf8')

export interface MdTable {
  heading: string
  header: string[]
  rows: string[][]
}

/** Markdown tablolarını (başlık satırı + satırlar) bulunduğu bölüm başlığıyla döndürür. */
export function tables(md: string): MdTable[] {
  const out: MdTable[] = []
  let heading = ''
  let cur: MdTable | null = null
  for (const line of md.split('\n')) {
    const h = /^#{2,3} (.*)/.exec(line)
    if (h) {
      heading = h[1]!
      cur = null
      continue
    }
    if (!line.startsWith('|')) {
      cur = null
      continue
    }
    const cells = line
      .replace(/^\|/, '')
      .replace(/\|\s*$/, '')
      .split('|')
      .map((s) => s.trim())
    if (cells.every((c) => /^:?-+:?$/.test(c))) continue
    if (!cur) {
      cur = { heading, header: cells, rows: [] }
      out.push(cur)
    } else cur.rows.push(cells)
  }
  return out
}

const codes = (cell: string | undefined): string[] => [...(cell ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]!)
const px = (s: string): string => s.replace(/(\d)\s+px\b/g, '$1px').trim()

export type Density = 'comfortable' | 'standard' | 'compact'
export interface DocTokens {
  light: Record<string, string>
  dark: Record<string, string>
  /** Temadan bağımsız: tipografi ve yarıçap. */
  fixed: Record<string, string>
  density: Record<Density, Record<string, string>>
}

// R28: React satır yükseklikleri spesifikasyondan ayrılır; ikinci satır Standard'da ferah sığsın diye.
const REACT_ROW_H: Record<Density, string> = { comfortable: '64px', standard: '48px', compact: '36px' }

/** Spesifikasyonun yoğunluk blokları, React'in ayrıldığı değerlerle (R28); tokens.css bunu yazar, test bunu bekler. */
export const reactDensity = (spec: DocTokens['density']): DocTokens['density'] => ({
  comfortable: { ...spec.comfortable, '--dt-row-h': REACT_ROW_H.comfortable },
  standard: { ...spec.standard, '--dt-row-h': REACT_ROW_H.standard },
  compact: { ...spec.compact, '--dt-row-h': REACT_ROW_H.compact },
})

/** 02-design-tokens.md'deki tüm `--dt-*` token'ları. */
export function docTokens(): DocTokens {
  const light: Record<string, string> = {}
  const dark: Record<string, string> = {}
  const fixed: Record<string, string> = {}
  const density: DocTokens['density'] = { comfortable: {}, standard: {}, compact: {} }
  const DENSITIES: Density[] = ['comfortable', 'standard', 'compact']

  for (const t of tables(readDoc('02-design-tokens.md'))) {
    const h = t.header.map((s) => s.toLowerCase())
    if (h[0] === 'token' && h[1] === 'light' && h[2] === 'dark') {
      // Renk tabloları. "`a` / `b`" satırları iki token; dark boş ya da "aynı" ise light değeri.
      for (const r of t.rows) {
        const names = codes(r[0])
        const lv = codes(r[1])
        const dv = codes(r[2])
        names.forEach((n, i) => {
          light[n] = lv[i]!
          dark[n] = dv.length ? dv[i]! : lv[i]!
        })
      }
    } else if (h[0] === 'ton' && h[1] === 'ad') {
      for (const r of t.rows) {
        const id = codes(r[0])[0]!
        const lv = codes(r[2])
        const dv = codes(r[3])
        ;(['bg', 'fg', 'dot'] as const).forEach((k, i) => {
          light[`--dt-${id}-${k}`] = lv[i]!
          dark[`--dt-${id}-${k}`] = dv[i]!
        })
      }
    } else if (h[0] === 'token' && h[1] === 'değer') {
      for (const r of t.rows) fixed[codes(r[0])[0]!] = px(codes(r[1])[0] ?? r[1]!)
    } else if (h[0] === 'token' && h[1] === 'comfortable') {
      for (const r of t.rows) {
        const n = codes(r[0])[0]!
        DENSITIES.forEach((d, i) => (density[d][n] = px(r[i + 1]!)))
      }
    } else if (h[0] === 'token' && h[1] === 'light' && h.length === 2) {
      // Gölgeler (light). "`--dt-shadow-pin-l` / `-r`" satırı ± ile iki token yazar.
      for (const r of t.rows) {
        const names = codes(r[0])
        const v = codes(r[1])[0]!
        if (names.length === 2 && names[1]!.startsWith('-')) {
          const base = names[0]!
          light[base] = v.replaceAll('±', '')
          light[base.replace(/-l$/, '') + names[1]!] = v.replaceAll('±', '-')
        } else light[names[0]!] = v
      }
    } else if (h[0] === 'token' && h[1] === 'dark' && h.length === 2) {
      for (const r of t.rows) dark[codes(r[0])[0]!] = codes(r[1])[0]!
    }
  }
  for (const n of Object.keys(light)) if (!(n in dark)) dark[n] = light[n]!
  return { light, dark, fixed, density }
}

export interface DocMessages {
  en: Record<string, string>
  tr: Record<string, string>
}

// R1: sheet ve içe aktarma bu pakette yok; metinleri de taşınmaz. Telefon ⋯ › Export başlığı sheet bölümünden alınır.
// FormGrid (R34) sheet anahtarlarını kullandıkça tek tek alır: ru elle çevrildiği için bölüm toptan açılmaz.
const SKIPPED_SECTIONS = ['Toplu düzenleme (sheet)', 'İçe aktarma']
const KEPT_KEYS = [
  'sheet.export',
  'sheet.notANumber',
  'sheet.notADate',
  'sheet.notAnOption',
  'sheet.noFormulas',
  'sheet.required',
  'sheet.statusAria',
  // F1 E: hatalar ve alt çubuk.
  'sheet.errorsGoTo.one',
  'sheet.errorsGoTo.other',
  'sheet.hasErrors',
  'sheet.useOption',
  'sheet.selectionSummary',
  'sheet.agg.count',
  'sheet.agg.sum',
  'sheet.agg.avg',
  // F3: pano ve sağ tık menüsü.
  'sheet.menu.cut',
  'sheet.menu.copy',
  'sheet.menu.paste',
  'sheet.menu.fillDown',
  'sheet.menu.clear',
  'sheet.find',
  'sheet.findCount',
  // DataSheet DS1 (data-sheet.md): görünümler, kaydetme, sonuç ve onaylar.
  'sheet.changed',
  'sheet.addedRow',
  'sheet.duplicateKey',
  'sheet.menu.remove',
  'import.title',
  'import.body',
  'import.failed',
  'import.drop',
  'import.xlsxOnly',
  'import.sheetInfo',
  'import.headerRow',
  'import.headerRowN',
  'import.replace',
  'import.matchBy',
  'import.excelColumn',
  'import.field',
  'import.firstValue',
  'import.matchKey',
  'import.skip',
  'import.chooseField',
  'import.summary',
  'import.seeNew',
  'import.addNew',
  'import.apply',
  'import.keyRequired',
  'sheet.limitFile',
  'sheet.errDialog.title.one',
  'sheet.errDialog.title.other',
  'sheet.errDialog.body',
  'sheet.errDialog.fix',
  'sheet.errDialog.save',
  'sheet.discard.title',
  'sheet.discard.body',
  'sheet.discard.keep',
  'sheet.leave.discard',
]

// React'in bilinçli sapmaları (Vue'ya taşınmaz; docs/react-kararlar.md · Faz 7c): anahtar → [EN, TR], dokümandakini ezer.
const REACT_MESSAGES: Record<string, [string, string]> = {
  // DataSheet'te varlık adı yok (data-sheet.md §6): "kaydını" yerine satır; kaydetmenin ayrı adım olduğu açık.
  'import.body': [
    'Rows are matched by {key}: a {key} in the list updates its row, a new {key} becomes a new row. Nothing is saved until you save.',
    "Satırlar {key} ile eşleşir: tabloda olan {key} o satırı günceller, olmayan yeni satır olur. Kaydet'e basana kadar hiçbir şey kaydedilmez.",
  ],
  // WCAG 2.5.3: eksik çipin adı görünen metinle ("Status is Select…") başlar.
  'filter.chooseValueAria': ['{column} {op} {value}. Choose a value', '{column} {op} {value}. Bir değer seçin'],
  // "Değişti" sistemin kendiliğinden güncellediği diye okundu; kastedilen kaydedilmemiş değişiklik.
  'views.edited': ['Edited', 'Kaydedilmedi'],
  // R15: kaydetme menünün altında düğme satırı; düğme metinleri kısa, durum tek cümlede.
  'views.system': ['Built-in views', 'Hazır görünümler'],
  // ⋯ menüsünde öğenin adı "Dışa aktar"; kaç satır gideceği altında küçük yazıyla (sheet.export başlıktır).
  'toolbar.export.one': ['{count} row will be exported', '{count} satır dışa aktarılır'],
  'toolbar.export.other': ['{count} rows will be exported', '{count} satır dışa aktarılır'],
  'toolbar.exportSelected.one': ['{count} selected row will be exported', '{count} seçili satır dışa aktarılır'],
  'toolbar.exportSelected.other': ['{count} selected rows will be exported', '{count} seçili satır dışa aktarılır'],
  'views.discard': ['Revert', 'Geri al'],
  'views.saveAsNew': ['Save as…', 'Farklı kaydet…'],
  'views.saveChanges': ['Save', 'Kaydet'],
  'views.saveAsMine': ['Save as view…', 'Görünüm olarak kaydet…'],
  // Varsayılan system görünümünde "Set as default" yerine "Remove default" çıkar (R6); yasaklananı söylemek iki durumda da doğru.
  // form-grid.md §4: özet boş olmayan hücreleri sayar; "Adet" miktar sütunuyla karışıyordu.
  'sheet.agg.count': ['Cells', 'Hücre'],
  // Yine de kaydet hatalı satırları da gönderir: hata sunucudan gelmiş olabilir, kullanıcının düzeltecek bir şeyi
  // olmayabilir (docs/data-sheet.md §5, 2026-11-26).
  'sheet.errDialog.body': [
    'Rows with errors are sent too; if the server rejects them again, the error stays on the row.',
    'Hatalı satırlar da gönderilir; sunucu yine reddederse hata satırda kalır.',
  ],
  'sheet.errDialog.save': ['Save anyway', 'Yine de kaydet'],
  'views.systemNote': [
    "System views can't be renamed or deleted.",
    'Sistem görünümleri yeniden adlandırılamaz ve silinemez.',
  ],
}

/** Vue dokümanında olmayan, yalnızca React'te bulunan anahtarlar; dokümanda varsa REACT_MESSAGES'a girer. */
const REACT_ONLY_MESSAGES: Record<string, [string, string]> = {
  // İçe aktarma (data-sheet.md §6): boş anahtarlı satır her zaman yeni satırdır (sunucu numara verir); çok sayfalı dosya.
  'import.blankKeys': ['{count} rows without {key} become new rows', '{key} boş olan {count} satır yeni satır olur'],
  'import.sheet': ['Sheet', 'Sayfa'],
  // FormGrid alt çubuğu (form-grid.md §4): "1 rows" yazmasın; özet Excel gibi en küçük ve en büyüğü de verir.
  'sheet.agg.min': ['Min', 'En küçük'],
  // FormGrid `maxRows` (form-grid.md §5): sığmayan yapıştırma satırları alınmaz; Vue'da yapıştırma hiç uygulanmıyordu.
  'sheet.pasteSkipped.one': [
    "{count} row wasn't pasted: the limit is {max} rows",
    '{count} satır yapıştırılmadı: en çok {max} satır',
  ],
  'sheet.pasteSkipped.other': [
    "{count} rows weren't pasted: the limit is {max} rows",
    '{count} satır yapıştırılmadı: en çok {max} satır',
  ],
  'sheet.agg.max': ['Max', 'En büyük'],
  // FormGrid'in alttaki boş satırı: yazınca satır doğar (form-grid.md §5).
  'sheet.newRow': ['New row', 'Yeni satır'],
  'sheet.locked': ['Not editable', 'Düzenlenmez'],
  // ajax listesinin "yeni kayıt" öğesi (form-grid.md §3.2).
  'remote.create': ['New record', 'Yeni kayıt'],
  'remote.createWith': ['New record with “{text}”', '“{text}” ile yeni kayıt'],
  'sheet.edit': ['Edit', 'Düzenle'],
  // Şifre sütunu ve `generate` aksiyonu (form-grid.md §3.3).
  'type.password': ['Password', 'Şifre'],
  'sheet.generatePassword': ['Generate strong password', 'Güçlü şifre oluştur'],
  'sheet.aboutField': ['About {label}', '{label} hakkında'],
  // Tarih editörünün kalıp harfleri (placeholder) ve canlı açıklaması.
  'sheet.maskDay': ['dd', 'gg'],
  'sheet.maskMonth': ['mm', 'aa'],
  'sheet.maskYear': ['yyyy', 'yyyy'],
  'sheet.maskHour': ['hh', 'ss'],
  'sheet.maskMinute': ['mm', 'dd'],
  'sheet.dateHint': ['Format: {pattern}', 'Biçim: {pattern}'],
  'sheet.rowTitle': ['Row {n}', 'Satır {n}'],
  'sheet.prevRow': ['Previous row', 'Önceki satır'],
  'sheet.nextRow': ['Next row', 'Sonraki satır'],
  'sheet.addNext': ['Add and new row', 'Ekle ve yeni satır'],
  'sheet.addRow': ['Add row', 'Satır ekle'],
  // FormGrid sağ tık menüsü (form-grid.md §8, pano ContextMenu): grup başlıkları, "Seç ›" alt menüsü; silme seçili
  // satırların hepsini alır (§5).
  'sheet.menu.fillDownFirst': ['The first row is copied to the rows below.', 'İlk satırın değeri alttakilere yazılır.'],
  'sheet.menu.fillDownAbove': ['The row above is copied here.', 'Üstteki satırın değeri yazılır.'],
  'sheet.menu.select': ['Select', 'Seç'],
  'sheet.menu.selectRow': ['Select row', 'Satırı seç'],
  'sheet.menu.selectColumn': ['Select column', 'Sütunu seç'],
  'sheet.menu.selectAll': ['Select all', 'Tümünü seç'],
  // Menüden yapıştırma tarayıcının pano iznini ister; izin yoksa kısayol söylenir.
  'sheet.pasteDenied': ["Couldn't read the clipboard. Paste with {kbd}.", 'Pano okunamadı. {kbd} ile yapıştırın.'],
  'sheet.menu.editRow': ['Edit row', 'Satırı düzenle'],
  'sheet.menu.duplicateRows.one': ['Duplicate row', 'Satırı çoğalt'],
  'sheet.menu.duplicateRows.other': ['Duplicate {count} rows', '{count} satırı çoğalt'],
  'sheet.menu.insertAbove.one': ['Insert row above', 'Üste satır ekle'],
  'sheet.menu.insertAbove.other': ['Insert {count} rows above', 'Üste {count} satır ekle'],
  'sheet.menu.insertBelow.one': ['Insert row below', 'Alta satır ekle'],
  'sheet.menu.insertBelow.other': ['Insert {count} rows below', 'Alta {count} satır ekle'],
  'sheet.menu.moveUp.one': ['Move row up', 'Satırı yukarı taşı'],
  'sheet.menu.moveUp.other': ['Move {count} rows up', '{count} satırı yukarı taşı'],
  'sheet.menu.moveDown.one': ['Move row down', 'Satırı aşağı taşı'],
  'sheet.menu.moveDown.other': ['Move {count} rows down', '{count} satırı aşağı taşı'],
  'sheet.dragRow': ['Drag to move', 'Sürükleyerek taşıyın'],
  'sheet.menu.removeRows.one': ['Delete row', 'Satırı sil'],
  'sheet.menu.removeRows.other': ['Delete {count} rows', '{count} satırı sil'],
  // R6: sistem görünümü olmayan ekranda varsayılandan dönmenin tek yolu.
  'views.removeDefault': ['Remove default', 'Varsayılanı kaldır'],
  // Sütun menüsünden Columns dialog'u: Display popover'ına gitmeden.
  'header.columnSettings': ['Column settings', 'Sütun ayarları'],
  'views.unsaved': ['This view has unsaved changes.', 'Bu görünümde kaydedilmemiş değişiklik var.'],
  // R19: her tabloda hazır gelen görünüm.
  'views.all': ['All', 'Tümü'],
  // R21: satır sıralama tutamağı ve duyuruları (Columns dialog'undaki columns.drag* ile aynı kalıp).
  'reorder.column': ['Order', 'Sıra'],
  'reorder.handleAria': ['Move {row}', '{row} satırını taşı'],
  'reorder.instructions': [
    'Press space to pick up a row, use the up and down arrow keys to move it, then press space again to drop it. Press escape to cancel.',
    "Satırı almak için boşluk tuşuna basın, yukarı ve aşağı ok tuşlarıyla taşıyın, bırakmak için yeniden boşluk tuşuna basın. İptal için Escape'e basın.",
  ],
  'reorder.dragStart': ['Picked up {row}. Position {position} of {total}.', '{row} alındı. Sıra {position} / {total}.'],
  'reorder.dragOver': [
    '{row} moved to position {position} of {total}.',
    '{row} {position} / {total} sırasına taşındı.',
  ],
  'reorder.dragEnd': [
    '{row} dropped at position {position} of {total}.',
    '{row} {position} / {total} sırasına bırakıldı.',
  ],
  'reorder.dragCancel': [
    'Reordering cancelled. {row} returned to its place.',
    'Taşıma iptal edildi. {row} yerine döndü.',
  ],
}

/** Vue dokümanında olup React'te bilerek olmayan anahtarlar. */
const REACT_DROPPED_KEYS = [
  // R18: satır menüsünde yerleşik Copy ve "Copied" toast'u yok.
  'row.copyId',
  'cell.copied',
  // Vue'da olup React'te karşılığı olmayan öğeler (paket incelemesi 16, 2026-11-28): kodda okunmuyordu.
  'common.apply',
  'common.close',
  'common.undo',
  'common.redo',
  'common.dismiss',
  'common.plusMore',
  'common.copyLink',
  'kbd.mod',
  'toolbar.import',
  'filter.sheetNote',
  'views.builtIn',
  'views.onlyYou',
  'views.updates',
  'views.keepsUnchanged',
  'views.editedName',
  'page.scrollPos',
  'cell.copy',
]

/** 09-i18n.md'deki anahtar tabloları: `| \`key\` | EN | TR |`. */
export function docMessages(): DocMessages {
  const en: Record<string, string> = {}
  const tr: Record<string, string> = {}
  for (const t of tables(readDoc('09-i18n.md'))) {
    const skipped = SKIPPED_SECTIONS.includes(t.heading)
    for (const r of t.rows) {
      const m = /^`([a-z][A-Za-z0-9_.]*)`$/.exec(r[0] ?? '')
      if (!m || r.length !== 3) continue
      const key = m[1]!
      if (skipped && !KEPT_KEYS.includes(key)) continue
      if (key in en) throw new Error(`09-i18n.md: anahtar iki kez tanımlı: ${key}`)
      en[key] = r[1]!
      tr[key] = r[2]!
    }
  }
  for (const key of REACT_DROPPED_KEYS) {
    if (!(key in en)) throw new Error(`REACT_DROPPED_KEYS: dokümanda olmayan anahtar: ${key}`)
    delete en[key]
    delete tr[key]
  }
  for (const [key, [e, t]] of Object.entries(REACT_MESSAGES)) {
    if (!(key in en)) throw new Error(`REACT_MESSAGES: dokümanda olmayan anahtar: ${key}`)
    en[key] = e
    tr[key] = t
  }
  for (const [key, [e, t]] of Object.entries(REACT_ONLY_MESSAGES)) {
    if (key in en) throw new Error(`REACT_ONLY_MESSAGES: anahtar dokümanda var, REACT_MESSAGES'a taşıyın: ${key}`)
    en[key] = e
    tr[key] = t
  }
  return { en, tr }
}
