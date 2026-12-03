/**
 * `position: fixed` öğenin referans kutusunun ekrandaki köşesi. Öğe ekran koordinatıyla yerleşir; ama `transform`,
 * `filter` ya da `container-type` taşıyan bir ata (uygulamanın Dialog'u) referans kutusu olur ve öğe o kadar kayar.
 * Yerleşen değerden bu köşe çıkarılır. Öğenin kendi `left` / `top` değeri ölçümden sonra geri yazılır.
 */
export function fixedOrigin(el: HTMLElement): { x: number; y: number } {
  const { left, top } = el.style
  el.style.left = '0px'
  el.style.top = '0px'
  const r = el.getBoundingClientRect()
  el.style.left = left
  el.style.top = top
  return { x: r.left, y: r.top }
}
