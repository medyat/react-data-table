// `select` editörü: liste düzenlemeyle kendiliğinden açılır; seçmek onaylar.
import { Combobox } from '@base-ui/react/combobox'
import { useLayoutEffect, useRef, useState } from 'react'
import type { OptionDef } from '../../../types/columns'
import { Badge } from '../../cells/render-cell'
import { useDataTableContext } from '../../provider'
import { fold, inputText, parseInput } from '../parse'
import { columnName } from '../../columns/column-name'
import type { CellEditorProps } from './shared'
import { fieldBox, focusEnd, listKeys } from './shared'
import { useParseEnv } from '../use-parse-env'

export function OptionCell<Row extends object>({
  def,
  row,
  rows,
  text: start,
  value,
  options,
  onDraft,
  onPick,
  field,
  id,
  invalid,
}: CellEditorProps<Row> & { options: OptionDef[] }) {
  const { i18n } = useDataTableContext()
  const env = useParseEnv()
  const [text, setText] = useState(() => start ?? inputText(def, value))
  const [open, setOpen] = useState(!field)
  const input = useRef<HTMLInputElement>(null)
  useLayoutEffect(() => {
    if (!field) focusEnd(input.current)
    if (start !== undefined) onDraft(parseInput(def, start, env), start)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Yazılanla süzülür (İ/ı ve büyük/küçük harf duyarsız); F2 ya da tıkla açılınca kutuda değerin etiketi durur, liste
  // tam kalır. Yazıldı mı metinden çıkarılmaz: yazarak açılışta taslak değer ham harftir ("4"), etiketi de "4" okunur.
  const [typed, setTyped] = useState(start !== undefined)
  const needle = fold(text, env.locale)
  // Değerin tam yazımı da eşleşir (taksit 1 → Tek çekim), yapıştırmadaki gibi; değer parçası aranmaz (kod gürültüsü).
  const shown = typed
    ? options.filter((o) => fold(o.label, env.locale).includes(needle) || String(o.value) === text.trim())
    : options
  const highlighted = useRef<unknown>(undefined)
  return (
    <Combobox.Root<unknown>
      open={open}
      onOpenChange={setOpen}
      value={value ?? null}
      onValueChange={(v) => {
        if (v === null || v === undefined) return
        // Pencere alanı açık kalır: kutuda seçilenin adı durur.
        if (field) setText(inputText(def, v))
        onPick(v)
      }}
      inputValue={text}
      onInputValueChange={(t, details) => {
        // Seçim etiketi input'a kendisi yazar; yalnız kullanıcının yazdığı taslağa gider.
        if (details.reason !== 'input-change') return
        setText(t)
        setTyped(true)
        setOpen(true)
        onDraft(parseInput(def, t, env), t)
      }}
      items={shown}
      itemToStringLabel={(v) => inputText(def, v)}
      filter={null}
      // Yazarak açılışta ilk eşleşen hemen vurgulu: tek Enter seçer (yoksa Enter yalnız listeyi kapatırdı).
      // shortcut: ComboboxRoot tipi 'always'u gizler ama AriaCombobox'a iletir; Base UI yükselince test kırılırsa
      // onItemHighlighted + Enter'da ilk seçeneği seçmeye geçilir.
      autoHighlight={(typed ? 'always' : true) as boolean}
      onItemHighlighted={(v) => (highlighted.current = open ? (v as OptionDef | undefined)?.value : undefined)}
    >
      <Combobox.Input
        ref={input}
        className="dt-cell-input"
        aria-label={columnName(def)}
        id={id}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        onKeyDown={field ? undefined : (e) => listKeys(e, highlighted.current, (v) => onDraft(v, inputText(def, v)))}
      />
      <Combobox.Portal>
        <Combobox.Positioner
          className="dt-positioner"
          align={field ? 'start' : 'end'}
          sideOffset={field ? 4 : 2}
          anchor={field ? () => fieldBox(input.current) : input}
        >
          <Combobox.Popup className="dt-pop dt-cell-list dt-sheet-layer" aria-label={columnName(def)}>
            <Combobox.List>
              {shown.map((o) => (
                <Combobox.Item
                  key={String(o.value)}
                  value={o.value}
                  className="dt-pop-item dt-cell-option"
                  disabled={!!def.optionEnabled && !def.optionEnabled(o, row ?? ({} as Row), rows)}
                >
                  {def.type === 'select' && def.display === 'text' ? (
                    <span>{o.label}</span>
                  ) : (
                    <Badge tone={o.tone} label={o.label} icon={o.icon} />
                  )}
                  <kbd className="dt-kbd dt-cell-option-enter" aria-hidden="true">
                    ↵
                  </kbd>
                </Combobox.Item>
              ))}
              {shown.length === 0 && <div className="dt-options-empty">{i18n.t('remote.noResults')}</div>}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  )
}

/**
 * Çoklu seçim (form-grid.md §8): liste düzenlemeyle açılır ve seçimde kapanmaz; tık ya da Enter işaretler veya
 * kaldırır, her değişiklik taslağa yazılır. Kutuya yazılan aramadır, değer değil. Tab onaylayıp sağa geçer, Esc
 * vazgeçer (ızgaranın tuşları).
 */
