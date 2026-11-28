// Düz metin, sayı ve kısa alan editörü: her tuşta çözümlenir, depoya taslak yazılır.
import { useLayoutEffect, useRef, useState } from 'react'
import { applyMask, decimalPlaces } from '../../cells/format'
import { TYPE_SPECS } from '../../cells/specs'
import { cleanNumber } from '../../format/parse'
import { parseInput } from '../parse'
import { columnName } from '../../columns/column-name'
import type { CellEditorProps } from './shared'
import { focusEnd, initialText } from './shared'
import { useParseEnv } from '../use-parse-env'

export function InputCell<Row extends object>({
  def,
  row,
  text: start,
  value,
  onDraft,
  field,
  id,
  invalid,
}: CellEditorProps<Row>) {
  const env = useParseEnv()
  const numeric = TYPE_SPECS[def.type].numeric
  const clean = (t: string) => (numeric ? cleanNumber(env.locale, t, decimalPlaces(def) === 0) : t)
  const [text, setText] = useState(() => start ?? initialText(def, value, env.locale))
  const el = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const change = (typed: string) => {
    const t = applyMask(def, typed)
    setText(t)
    onDraft(parseInput(def, t, env), t)
  }
  useLayoutEffect(() => {
    if (!field) focusEnd(el.current)
    // Yazarak açılışta taslak ham harftir; çözümlenmiş hali yazılır.
    if (start !== undefined) onDraft(parseInput(def, text, env), text)
    // Yalnız açılışta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const currency =
    def.type === 'currency' ? (typeof def.currency === 'function' ? row && def.currency(row) : def.currency) : null
  const suffix = def.type === 'percentage' ? '%' : currency
  return (
    <span className={numeric ? 'dt-cell-editor is-number' : 'dt-cell-editor'}>
      <input
        ref={el}
        className={numeric ? 'dt-cell-input is-right' : 'dt-cell-input'}
        type="text"
        inputMode={numeric ? 'decimal' : undefined}
        autoComplete="off"
        value={text}
        aria-label={columnName(def)}
        id={id}
        aria-invalid={invalid || undefined}
        onChange={(e) => change(clean(e.target.value))}
      />
      {suffix && (
        <span className="dt-ccy" aria-hidden="true">
          {suffix}
        </span>
      )}
    </span>
  )
}
