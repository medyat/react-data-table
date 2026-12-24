# CLAUDE.md — React Data Table paketi

Bu repo `@medyat/react-data-table`'ı geliştirir: React 19 için tablo paketi. Üç bileşen (R34): `DataTable`
(liste), `FormGrid` (formun içindeki satırlar, `docs/form-grid.md`) ve `DataSheet` (toplu kayıt, içe / dışa aktarma dahil, `docs/data-sheet.md`).

## Her işe başlamadan önce

1. Kararlar `docs/react-kararlar.md`'de (R numaralı), bileşen belgeleri `docs/form-grid.md` ve
   `docs/data-sheet.md`'dedir. Yeni karar `react-kararlar.md`'ye eklenir.
2. Belgede geçmeyen davranışı kod ve testler gösterir; başka repoya bakılmaz (R73).
3. Bir karar uygulamada sorun çıkarırsa değiştirmeden önce sor. Açık soru varsa tek soru sor.

## Kurallar

- Renk, ölçü, gölge, yarıçap için sabit değer yok: `--dt-*` token'ları (`src/styles/tokens.css`).
- Metinler `core/i18n/` altındaki `en.ts`, `tr.ts` ve `ru.ts`'tedir; üçünün anahtarları ve parametreleri birebirdir.
- Paket veri çekmez (D18), adres okumaz/yazmaz (D25). İstek `table.request`, sonuç `result` (R4).
- TanStack Table yalnızca `core/columns/use-column-layout.ts` ve `list/use-list-table.ts` içinde; public
  API'de TanStack tipi yok (ESLint, D23). `core/` `list/`'i import etmez.
- Paket React Compiler'dan geçerek derlenir. `useMemo`/`useCallback`/`memo` varsayılan değil; TanStack
  Table ya da Virtualizer örneğini değiştiren dosyalar `"use no memo"` taşır (R11).
- Şunlar reddedildi, sorulmadan eklenmez: AND/OR filtre kurucu, telefonda kart görünümü, satırın tamamının link olması,
  toplu düzenlemede sunucudan silme, numaralı / daha fazla yükle / sonsuz kaydırma sayfalaması, filtreye uyan bütün
  kayıtları seçme, araç çubuğunda facet çipi, önizleme paneli, `tags` sütun tipi.
- Kullanıcıya görünen her metin i18n anahtarından gelir; erişilebilirlik işin parçasıdır, sonradan eklenmez.
- Dosyalar `kebab-case`, yorumlar Türkçe ve yalnızca nedeni anlatır.

## Komutlar

    pnpm dev        # playground (localhost:5175)
    pnpm check      # typecheck + lint + prettier + test + build

## Bitti tanımı (her faz)

- Fazın kabul kriterleri sağlandı ve testleri var; `pnpm check` temiz.
- Light/dark ve üç yoğunlukta tasarımla eşleşiyor (ölçerek, göz kararı değil); klavyeyle kullanılabiliyor.
- Playground'da senaryo sayfası var; `react-kararlar.md` güncel.

## Yayın

npm'e yalnızca GitHub Release yayınlar (`.github/workflows/publish.yml`, npm Trusted Publishing; token yok).

    npm version minor --no-git-tag-version   # ya da patch; dalda, "Sürüm x.y.z" commit'iyle
    # PR birleşince GitHub'da Release açılır; etiketi (`v`siz) o sırada `production` üstünde oluşturulur. package.json
    # sürümüyle aynı değilse Action durur. Daldayken etiket atılmaz: birleşme commit'i değiştirebilir.
