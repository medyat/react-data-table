// tokens.css'i okuyan testlerin ortak yardımcısı.
import { readFileSync } from 'node:fs'

/** `selector { --a: b; }` bloklarını { selector: { --a: 'b' } } olarak okur. */
export function tokenBlocks(): Record<string, Record<string, string>> {
  const src = readFileSync(new URL('../src/styles/tokens.css', import.meta.url), 'utf8')
  const out: Record<string, Record<string, string>> = {}
  for (const m of src.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const selector = m[1]!
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .replaceAll("'", '"')
      .trim()
    const vars: Record<string, string> = {}
    for (const decl of m[2]!.split(';')) {
      const i = decl.indexOf(':')
      if (i > 0) vars[decl.slice(0, i).trim()] = decl.slice(i + 1).trim()
    }
    out[selector] = vars
  }
  return out
}

export const LIGHT = ':root, [data-theme="light"]'
export const DARK = '.dark, [data-theme="dark"]'
