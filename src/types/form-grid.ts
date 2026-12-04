// FormGrid (R34, docs/form-grid.md): formun içindeki satır dizisi; kontrollü, kaydetmez.
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import type { Density } from './core'
import type { ColumnDef, OptionDef } from './columns'
import type { RowAction } from './list'

export interface FormGridChange {
  kind: 'edit' | 'paste' | 'fill' | 'import' | 'remove' | 'duplicate' | 'insert' | 'move' | 'undo' | 'redo'
  /** Değişen hücreler: satır sırası (yeni dizide) ve sütun id. */
  cells: Array<{ row: number; column: string }>
}

interface FormGridBase<Row extends object> {
  rows: Row[]
  columns: Array<ColumnDef<Row>>
  /** role=grid aria-label. */
  label: string
  /** Verilmezse geçici kimlik (form-grid.md §2). */
  getRowId?: (row: Row) => string
  /**
   * Sunucu hataları: anahtar satır sırası + alan yolu ("3.detail.delivery_term"); en uzun ön eki sütun id'si olan
   * sütuna düşer, düşmeyen satırındır (form-grid.md §6).
   */
  errors?: Record<string, string | string[]>
  /** Boş satıra ilk değer yazılınca satırın öbür alanları (form-grid.md §5); yazılan hücre bunu ezer. */
  newRow?: (rows: readonly Row[]) => Partial<Row>
  /** Satır sınırı: dolunca alttaki boş satır kaybolur. */
  maxRows?: number
  /** false: ⌘F ızgara araması kapalı, tarayıcınınki çalışır (form-grid.md §8.1). */
  find?: boolean
  /** Varsayılan true: satırda kalem, ⌘↵ ve ⋯ › Satırı düzenle satır penceresini açar (§7). */
  rowDialog?: boolean
  /** ⋯ menüsü. */
  rowActions?: Array<RowAction<Row>>
  /** Varsayılan `standard` (formda 42 px satır, R40). */
  density?: Density
  /** false: çerçeve ve köşe yuvarlaklığı yok; ızgara içinde durduğu kartın kenarına oturur (belge detayı, R41). */
  frame?: boolean
  /**
   * Toplam satırı (R54): sütun id → hücre içeriği. Alt çubuğun üstünde, sütunlarla hizalı, sabit sütunlar yerinde.
   * Uygulama satırlarından hesaplar; paket toplamaz (birim, para ve "eksik" gibi anlam uygulamanın). Örnek: lot
   * penceresinde Lot altında lot sayısı, Alınacak altında toplam.
   */
  totals?: Partial<Record<string, ReactNode>>
  /**
   * Birinci sütundan sonra başa ve sona sabitlenen sütun id'leri (R55). DataSheet'te Sütunlar penceresi yazar; formda
   * uygulama verir (lot penceresinde Stokta ve Alınacak sağda).
   */
  pinned?: { start: string[]; end: string[] }
  /**
   * Kabın yüksekliğini doldurur (R56): çerçeve kısa listede de kabın dibine iner, alt çubuk dipte durur; satırlar
   * kaydırılan kabın içinde akar. Kap yüksekliği belli olmalı (pencere, Dialog). Örnek: lot penceresi.
   */
  fill?: boolean
  /**
   * Açılışta boş satırın ilk hücresi aktif ve odakta (R57; `fixedRows`'ta ilk satır): barkod okuyucu pencere açılır
   * açılmaz yazar. Örnek: lot / seri penceresi.
   */
  autoFocus?: boolean
}

/** Düzenlenen satırlar. */
interface FormGridEditing<Row extends object> extends FormGridBase<Row> {
  readOnly?: false
  /**
   * Satırlar uygulamanındır (R51): hücreler düzenlenir; boş satır, ekleme, çoğaltma ve silme yok. Örnek: her vergiye
   * hesap seçilen tablo, satır firmanın vergisidir.
   */
  fixedRows?: boolean
  /**
   * Satırı silinemez yapan neden (R52): seçimde böyle bir satır varsa ⋯ › Sil pasiftir ve nedeni ikinci satırda
   * yazar, ⌘⌫ satır silmez ve nedeni durum çubuğunda söyler. Hücreler yine `editable` ile kilitlenir. Örnek:
   * faturalanmış sevk belgesi satırı.
   */
  removeLock?: (row: Row) => string | null | undefined
  /**
   * Varsayılan false. true: satırlar taşınır (R67): satır başındaki tutamakla sürüklenir, ⌥⇧↑ / ⌥⇧↓ seçimi bir sıra
   * kaydırır, ⋯ menüsünde Yukarı / Aşağı taşı. Sıra anlamlıysa açılır (hesap sırası, belgedeki satır sırası).
   */
  reorder?: boolean
  /** Her düzenleme, geri al ve yinele yeni diziyle tek çağrı; eski dizi değişmez. */
  onRowsChange: (rows: Row[], change: FormGridChange) => void
  onRowOpen?: undefined
  /** Satır yüksekliği px (R58); yoğunluğun yazı boyu ve boşlukları kalır, yalnız satır boyu değişir. */
  rowHeight?: number
}

/**
 * Gösterim (R41): belgenin kaydedilmiş satırları. Boş satır, düzenleyici, yapıştırma, silme, doldurma ve satır
 * penceresi yok; seçim, kopya, ⌘F ve alt çubuğun seçim özeti kalır.
 */
interface FormGridShowing<Row extends object> extends FormGridBase<Row> {
  readOnly: true
  fixedRows?: undefined
  removeLock?: undefined
  reorder?: undefined
  onRowsChange?: undefined
  /**
   * Verilirse satırda aç düğmesi, çift tık ve ⌘↵ satırı açar (satır detayı uygulamanın). Listedeki `onRowOpen` ile aynı
   * biçim; ızgarada link olmadığı için `href` yok.
   */
  onRowOpen?: (open: { row: Row; event: MouseEvent | KeyboardEvent }) => void
  /**
   * `auto`: satır içeriği kadar uzar (çok satırlı hücre); sayı: satır yüksekliği px (R58); varsayılan yoğunluğun sabit
   * yüksekliği.
   */
  rowHeight?: 'auto' | number
}

export type FormGridProps<Row extends object> = FormGridEditing<Row> | FormGridShowing<Row>

/** Satır penceresinin bir alanı (`renderField`); değer taslaktır, Tamam'a kadar satıra yazılmaz. */
export interface RowFieldProps {
  /** Etiketin `htmlFor`'u; iç içe pencerelerde tekil. */
  id: string
  label: string
  hint?: string
  required: boolean
  /** Satır için kilitli (`editable(row)` false). */
  disabled: boolean
  /** Hücredeki hata ya da uyarının tam metni; alan değişince kalkar. */
  error?: string
  value: unknown
  /** `option`: seçilen seçenek (`ajax`), sütunun `onChange`'ine gider (Ürün → Ad). */
  onChange: (value: unknown, option?: OptionDef) => void
  row: object
}
