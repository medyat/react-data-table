// Daralma eşikleri kartın kendi genişliğinden (05 §3): ≥1024 tam, 640–1023 dar, <640 telefon.
import { useLayoutEffect, useState, type RefObject } from 'react'

export type CardSize = 'full' | 'narrow' | 'phone'

export function useCardSize(root: RefObject<HTMLElement | null>): CardSize {
  const [width, setWidth] = useState(1440)
  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth || 1440)
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [root])
  return width >= 1024 ? 'full' : width >= 640 ? 'narrow' : 'phone'
}
