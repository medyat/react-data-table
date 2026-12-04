/**
 * R64: ızgaranın kenarından klavyeyle çıkış. Tab / ⇧Tab sayfanın Tab sırasında sonraki / önceki alana; ↓ / ↑ yalnız
 * aynı formdaki sonraki / önceki ızgaraya (düğmeye ya da metin alanına ok tuşuyla düşülmez). Hedef yoksa false döner,
 * imleç ızgarada kalır.
 */
const TABBABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

// jsdom `checkVisibility` bilmez: orada her öğe görünür sayılır.
const visible = (el: HTMLElement) => el.checkVisibility?.() !== false && !el.closest('[inert]')
const after = (root: HTMLElement, el: Element) =>
  !!(root.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)

/** Tab sırası: ızgaranın içindekiler atlanır; açık bir pencere (dialog) varsa onun dışına çıkılmaz. */
export function tabOut(root: HTMLElement, back: boolean) {
  const scope = root.closest<HTMLElement>('[role="dialog"]') ?? document.body
  const all = [...scope.querySelectorAll<HTMLElement>(TABBABLE)].filter(
    (el) => !root.contains(el) && el.tabIndex >= 0 && visible(el),
  )
  const target = back ? all.filter((el) => !after(root, el)).at(-1) : all.find((el) => after(root, el))
  target?.focus()
  return !!target
}

/** Oklar: aynı formdaki (form yoksa aynı penceredeki) komşu ızgaranın giriş hücresi (R61: seçili hücre ya da ilk). */
export function arrowOut(root: HTMLElement, back: boolean) {
  const scope = root.closest<HTMLElement>('form, [role="dialog"]') ?? document.body
  const grids = [...scope.querySelectorAll<HTMLElement>('.dt-form-grid')].filter(visible)
  const target = grids[grids.indexOf(root) + (back ? -1 : 1)]
  const entry = target?.querySelector<HTMLElement>('.dt-cell[data-col][tabindex="0"]')
  entry?.focus()
  return !!entry
}
