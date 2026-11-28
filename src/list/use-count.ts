// Count total (05 §8): sonuç arama / filtre / sıralama değişene kadar geçerli; değişince bekleyen sayım iptal edilir.
import { useEffect, useRef, useState } from 'react'
import type { DataTableInstance } from './use-data-table'

export function useCount<Row extends object>(table: DataTableInstance<Row>) {
  const q = table.request
  const key = JSON.stringify([q.search, q.filters, q.sort])
  const [counted, setCounted] = useState<{ key: string; total: number; at: Date } | null>(null)
  const [counting, setCounting] = useState<string | null>(null)
  const ctl = useRef<AbortController | null>(null)
  useEffect(() => () => ctl.current?.abort(), [key])
  const count = () => {
    if (!table.count) return
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    setCounting(key)
    const { search, filters, sort, fields } = q
    table
      .count({ search, filters, sort, fields }, c.signal)
      .then((n) => !c.signal.aborted && setCounted({ key, total: n, at: new Date() }))
      .catch(() => {})
      .finally(() => !c.signal.aborted && setCounting(null))
  }
  return { count, counting: counting === key, counted: counted?.key === key ? counted : null }
}
