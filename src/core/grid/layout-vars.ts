// Liste ızgarası ve FormGrid'in ortak yerleşim değişkenleri (React dışında, use-column-layout · subscribeSizing).
import type { ColumnLayoutApi } from '../columns/use-column-layout'

/** Kökün satır yüksekliği ve sütun ölçeği: genişlikler 13 px yazıya göredir, ölçek `--dt-fs / 13`. */
export function readRowAndScale(el: HTMLElement, fallbackRow: number): { row: number; scale: number } {
  const css = getComputedStyle(el)
  const row = parseFloat(css.getPropertyValue('--dt-row-h'))
  const fs = parseFloat(css.getPropertyValue('--dt-fs'))
  return { row: Number.isFinite(row) ? row : fallbackRow, scale: Number.isFinite(fs) ? fs / 13 : 1 }
}

/**
 * `--cols`, `--dt-min-w`, `--dt-pin-start-w` ve sabit ofsetler. `lead`: sütunlardan önceki sabit izler (tutamak, seçim,
 * satır no), `menuW`: sondaki ⋯ izi. Başa sabit ofsetlere `lead`, sona sabitlere ⋯ eklenir. Döner: iki sabit kenarın
 * genişliği (px; sondakine ⋯ dahil değil).
 */
export function writeLayoutVars<Row extends object>(
  el: HTMLElement,
  layout: ColumnLayoutApi<Row>,
  { lead, menuW }: { lead: number[]; menuW: string | null },
): { start: number; end: number } {
  const leadW = lead.reduce((a, b) => a + b, 0)
  const start = leadW + layout.start.reduce((w, c) => w + layout.widthOf(c.id), 0)
  const end = layout.end.reduce((w, c) => w + layout.widthOf(c.id), 0)
  el.style.setProperty(
    '--cols',
    [...lead.filter(Boolean).map((w) => `${w}px`), layout.cols(), menuW].filter(Boolean).join(' '),
  )
  const min = `${layout.minWidth() + leadW}px`
  el.style.setProperty('--dt-min-w', menuW ? `calc(${min} + ${menuW})` : min)
  // Grup adının yapışma payı (grid.css `.dt-head-group-text`).
  el.style.setProperty('--dt-pin-start-w', `${start}px`)
  const starts = new Set(layout.start.map((c) => c.offsetVar))
  const ends = new Set(layout.end.map((c) => c.offsetVar))
  for (const [name, value] of Object.entries(layout.offsets())) {
    if (starts.has(name)) el.style.setProperty(name, `${parseFloat(value) + leadW}px`)
    else if (ends.has(name) && menuW) el.style.setProperty(name, `calc(${value} + ${menuW})`)
    else el.style.setProperty(name, value)
  }
  return { start, end }
}
