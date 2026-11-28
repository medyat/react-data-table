// Hücre editörleri (form-grid.md §8, Vue 07 §5): hücrenin yerinde açılır; metin her tuşta çözümlenir ve depoya taslak
// olarak yazılır. Enter / Tab / Esc'i ızgara yönetir; açık liste ya da takvimdeyken tuş önce onlara gider (ızgara
// `aria-expanded` ve `defaultPrevented`'a bakar). Listeden ya da takvimden seçmek onaylar. Portallı içerik
// `dt-sheet-layer` taşır: oradaki tık ızgara dışı sayılmaz.
import type { CellEditorProps } from './cell-editors/shared'
import { AjaxCell } from './cell-editors/ajax-cell'
import { DateCell } from './cell-editors/date-cell'
import { InputCell } from './cell-editors/input-cell'
import { MultiCell } from './cell-editors/multi-cell'
import { OptionCell } from './cell-editors/option-cell'
import { TextCell } from './cell-editors/text-cell'

export function CellEditor<Row extends object>(props: CellEditorProps<Row>) {
  const { def } = props
  if (def.type === 'select') return <OptionCell {...props} options={def.options} />
  if (def.type === 'multiselect') return <MultiCell {...props} options={def.options} />
  if (def.type === 'ajax') return <AjaxCell {...props} />
  if (def.type === 'date' || def.type === 'datetime') return <DateCell {...props} />
  if (def.type === 'text') return <TextCell {...props} />
  return <InputCell {...props} />
}
