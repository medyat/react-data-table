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
