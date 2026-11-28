// `multiselect` editörü: liste seçimde kapanmaz, tık ya da Enter işaretler veya kaldırır.
import { Combobox } from '@base-ui/react/combobox'
import { CheckIcon } from '@phosphor-icons/react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { OptionDef } from '../../../types/columns'
import { optionLabel } from '../../cells/format'
import { fold } from '../parse'
import { columnName } from '../../columns/column-name'
import type { CellEditorProps } from './shared'
import { escapeToGrid, fieldBox, focusEnd } from './shared'
import { useParseEnv } from '../use-parse-env'

export function MultiCell<Row extends object>({
  def,
  text: start,
  value,
  options,
  onDraft,
  field,
  id,
  invalid,
}: CellEditorProps<Row> & { options: OptionDef[] }) {
  const env = useParseEnv()
  const [selected, setSelected] = useState<unknown[]>(() => (Array.isArray(value) ? value : []))
  const [query, setQuery] = useState(start ?? '')
  const [open, setOpen] = useState(!field)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (!field) focusEnd(input.current)
    // Yazarak açılışta harf aramadır: taslak eski değerdir.
    if (start !== undefined) onDraft(selected, '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const needle = fold(query, env.locale)
  const shown = needle ? options.filter((o) => fold(o.label, env.locale).includes(needle)) : options
  const labels = selected.map((v) => optionLabel(options, v)).join(', ')
  return (
    <Combobox.Root<unknown, true>
      multiple
      open={open}
      onOpenChange={setOpen}
      value={selected}
      onValueChange={(next) => {
        setSelected(next)
        onDraft(next, '')
      }}
      inputValue={query}
      onInputValueChange={(t, details) => {
        if (details.reason !== 'input-change') return
        setQuery(t)
        setOpen(true)
      }}
      items={shown.map((o) => o.value)}
      itemToStringLabel={(v) => optionLabel(options, v)}
      filter={null}
      autoHighlight
    >
      <Combobox.Input
        ref={input}
        className="dt-cell-input"
        aria-label={columnName(def)}
        id={id}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        // Kutuda arama durur; seçilenler yer tutucuda görünür.
        placeholder={labels}
        onKeyDown={field ? undefined : escapeToGrid}
      />
      <Combobox.Portal>
        <Combobox.Positioner
          className="dt-positioner"
          align="start"
          sideOffset={field ? 4 : 2}
          anchor={field ? () => fieldBox(input.current) : input}
        >
          <Combobox.Popup className="dt-pop dt-cell-list dt-sheet-layer" aria-label={columnName(def)}>
            <Combobox.List>
              {shown.map((o) => (
                <Combobox.Item key={String(o.value)} value={o.value} className="dt-pop-item dt-cell-option is-multi">
                  <span className="dt-cell-option-check" aria-hidden="true">
                    <Combobox.ItemIndicator>
                      <CheckIcon size={14} />
                    </Combobox.ItemIndicator>
                  </span>
                  <span>{o.label}</span>
                </Combobox.Item>
              ))}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

/**
 * Sunucuda aranan seçenek (form-grid.md §3.2): yazdıkça 250 ms sonra arar, aramaya satırı da verir. Yazılan metin
 * değer değildir; listeden seçilene kadar hücre eski değerini korur (Enter listede bir şey yoksa değişiklik yapmaz).
 * Liste ekranda kalan yükseklikte kayar; sona bir liste boyu kala sonraki sayfa istenir.
 */
/** `ajax` listesinde "yeni kayıt" öğesinin değeri; hiçbir seçenekle çakışmaz. */
