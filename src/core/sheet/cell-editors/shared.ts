// Hücre editörlerinin ortak sözleşmesi ve tuş / odak yardımcıları.
import { isDecimalType, isDecimalValue } from '../../format/decimal'
import type { BaseUIEvent } from '@base-ui/react/types'
import type { KeyboardEvent } from 'react'
import type { ColumnDef, OptionDef } from '../../../types/columns'
import type { RemoteLabels } from '../../cells/remote-labels'
import { TYPE_SPECS } from '../../cells/specs'
import { plainNumber } from '../../format/parse'
import { inputText } from '../parse'

export interface CellEditorProps<Row extends object> {
  def: ColumnDef<Row>
  row: Row | undefined
  /** Bütün satırlar (`optionEnabled`). */
  rows: readonly Row[]
  /** `ajax` etiketleri: hücrenin gösterdiği ad ve aramanın döndürdüğü seçenekler (`onChange`'e gider). */
  labels: RemoteLabels
  /** Açılıştaki metin: yazarak açılışta yazılan harf, kaydırmayla yeniden çizilince son yazılan. */
  text: string | undefined
  value: unknown
  onDraft: (value: unknown, text: string) => void
  /** Listeden / takvimden seçim: taslağı yazıp onaylar; imleç hücrede kalır. */
  onPick: (value: unknown) => void
  /**
   * `ajax` "yeni kayıt"tan dönen seçenek: editör o sırada kapanmış olabilir, yazma çağıranın işidir. `unmatched`: hücrede `match`'te bulunamamış metin vardı; kayıt o metni taşıyan bütün
   * hücrelere yazılır (`store.relink`).
   */
  onCreated?: (value: unknown, option: OptionDef, unmatched?: unknown) => void
  /** Satır penceresinin alanı: açılışta odak almaz, liste kendiliğinden açılmaz, uzun metin yerinde yazılır. */
  field?: boolean
  /** Pencere alanı: etiketin bağlandığı id ve hata (`aria-invalid`). */
  id?: string
  invalid?: boolean
}

/**
 * Editörün ilk metni: sayı ve ondalık metin yerel ondalıkla. Sunucunun metninde `.` her zaman ondalıktır; tahmin eden
 * temizleyiciye verilseydi "123.456" binlik sayılıp 123456 okunurdu.
 */
export function initialText(def: ColumnDef, value: unknown, locale: string): string {
  if (typeof value === 'number' && TYPE_SPECS[def.type].numeric) return plainNumber(locale, value)
  if (isDecimalType(def.type) && isDecimalValue(value))
    return String(value).replace('.', plainNumber(locale, 0.5).replace(/\d/g, ''))
  return inputText(def, value)
}

/**
 * `select` / `ajax` hücresinde liste düzenlemeyle kendiliğinden açılır, ikisi tek şeydir: Esc listeyi kapatmakla
 * kalmaz, düzenlemeyi iptal eder (Excel gibi; Vue 07 §5'teki iki Esc'ten sapma, form-grid.md §8). Base UI Esc'i
 * kendisi işleyip yayılımı durdurur; onun işleyicisi atlanır, tuş ızgaraya gider.
 */
export const escapeToGrid = (e: BaseUIEvent<KeyboardEvent<HTMLInputElement>>) => {
  if (e.key === 'Escape') e.preventBaseUIHandler()
}

/**
 * Tab listede vurgulu seçeneği alır (Excel'in otomatik tamamlaması gibi): taslağa yazar, onaylayıp sağa geçmek
 * ızgaranın Tab'ıdır. Böylece seçim için Enter'a mecbur kalınmaz.
 */
export const listKeys = (
  e: BaseUIEvent<KeyboardEvent<HTMLInputElement>>,
  highlighted: unknown,
  take: (value: unknown) => void,
) => {
  escapeToGrid(e)
  if (e.key === 'Tab' && highlighted !== undefined) take(highlighted)
}

/** Pencere alanında liste input'a değil çerçeveli kutuya bağlanır: kenarları ve genişliği kutuyla aynı olsun. */
export const fieldBox = (input: HTMLElement | null): HTMLElement | null => input?.closest('.dt-rd-input') ?? input

/** Odak editöre, imleç sonda (F2 ve yazarak açılış aynı: yazılan harften sonra devam edilir). */
export function focusEnd(el: HTMLInputElement | HTMLTextAreaElement | null) {
  if (!el) return
  el.focus({ preventScroll: true })
  el.setSelectionRange(el.value.length, el.value.length)
}
