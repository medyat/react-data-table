// `text` editörü: hücrede kısa kutu, uzun metin açılır kutuda; pencere alanında yerinde.
import { Popover } from '@base-ui/react/popover'
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { inputText, parseInput } from '../parse'
import { columnName } from '../../columns/column-name'
import type { CellEditorProps } from './shared'
import { focusEnd } from './shared'
import { useParseEnv } from '../use-parse-env'

export function TextCell<Row extends object>(props: CellEditorProps<Row>) {
  return props.field ? <TextField {...props} /> : <TextPop {...props} />
}

function TextField<Row extends object>({ def, value, onDraft, id, invalid }: CellEditorProps<Row>) {
  const env = useParseEnv()
  const [text, setText] = useState(() => inputText(def, value))
  return (
    <textarea
      className="dt-rd-textarea"
      value={text}
      aria-label={columnName(def)}
      id={id}
      aria-invalid={invalid || undefined}
      rows={3}
      onChange={(e) => {
        setText(e.target.value)
        onDraft(parseInput(def, e.target.value, env), e.target.value)
      }}
    />
  )
}

function TextPop<Row extends object>({ def, text: start, value, onDraft }: CellEditorProps<Row>) {
  const env = useParseEnv()
  const [text, setText] = useState(() => start ?? inputText(def, value))
  const cell = useRef<HTMLSpanElement>(null)
  const el = useRef<HTMLTextAreaElement>(null)
  const change = (t: string) => {
    setText(t)
    onDraft(parseInput(def, t, env), t)
  }
  // Kutu portalda, açılış animasyonundan sonra yerleşir: odak bir kare sonra.
  useLayoutEffect(() => {
    if (start !== undefined) onDraft(parseInput(def, start, env), start)
    const id = requestAnimationFrame(() => focusEnd(el.current))
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // ⇧↵ tarayıcının kendisiyle, ⌥↵ burada satır atlatır (Mac'te ⌥↵ textarea'ya satır yazmaz).
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || !e.altKey) return
    e.preventDefault()
    const t = e.currentTarget
    t.setRangeText('\n', t.selectionStart, t.selectionEnd, 'end')
    change(t.value)
  }
  return (
    <>
      <span ref={cell} className="dt-cell-content">
        {text.split('\n')[0]}
      </span>
      <Popover.Root open>
        <Popover.Portal>
          <Popover.Positioner
            className="dt-positioner"
            align="start"
            sideOffset={2}
            anchor={() => cell.current?.closest('.dt-cell') ?? null}
          >
            <Popover.Popup className="dt-pop dt-text-pop dt-sheet-layer" initialFocus={false} finalFocus={false}>
              <textarea
                ref={el}
                className="dt-text-pop-input"
                value={text}
                aria-label={columnName(def)}
                rows={5}
                onChange={(e) => change(e.target.value)}
                onKeyDown={onKeyDown}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>
  )
}
