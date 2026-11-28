// `ajax` sütununa yapıştırılan ya da içe aktarılan metinler (kod, ad): uygulamanın `match`'i seçeneğe çevirir.
import type { ColumnDef, OptionDef } from '../../types/columns'
import type { RemoteLabels } from './remote-labels'

/**
 * Bütün metinler tek çağrıyla sorulur: sunucunun sınırına göre parçalamak uygulamanın işidir (kaç değer aldığını o
 * bilir). Bulunan seçenek önbelleğe yazılır, bulunamayan metin "yok" sayılır (`RemoteLabels.miss`). Hata yutulmaz:
 * yarısı eşleşmemiş ızgara sessizce kurulmaz, çağıran vazgeçer.
 */
export async function matchTexts<Row>(
  def: ColumnDef<Row> & { type: 'ajax' },
  texts: string[],
  labels: RemoteLabels,
): Promise<Map<string, OptionDef | null>> {
  const unique = [...new Set(texts.map((t) => t.trim()).filter(Boolean))]
  const map = new Map<string, OptionDef | null>()
  if (!def.remote.match || !unique.length) return map
  const options = await def.remote.match(unique, { signal: new AbortController().signal })
  unique.forEach((text, n) => map.set(text, options[n] ?? null))
  labels.seed(
    def.id,
    [...map.values()].filter((o): o is OptionDef => !!o),
  )
  labels.miss(
    def.id,
    unique.filter((text) => !map.get(text)),
  )
  return map
}

/** Sütun kimliği → metin → seçenek (`null`: eşleşmedi). */
export type MatchedTexts = Map<string, Map<string, OptionDef | null>>

/**
 * Yapıştırma ve içe aktarma için: her `ajax` sütununun metinleri `match`'e sorulur, öteki sütunlar atlanır. Bir sütun
 * hata verirse hepsi reddedilir (yarım eşleşme yazılmaz).
 */
export async function matchAjaxTexts<Row>(
  columns: Array<{ def: ColumnDef<Row> | undefined; texts: string[] }>,
  labels: RemoteLabels,
): Promise<MatchedTexts> {
  const found: MatchedTexts = new Map()
  for (const { def, texts } of columns) {
    if (def?.type !== 'ajax' || !def.remote.match) continue
    const map = await matchTexts(def, texts, labels)
    found.set(def.id, new Map([...(found.get(def.id) ?? []), ...map]))
  }
  return found
}
