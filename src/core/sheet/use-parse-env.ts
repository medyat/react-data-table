// Hücre metnini çözümleyen ortam: dil ve "bugün / evet / hayır" kelimeleri.
import { useDataTableContext } from '../provider'
import type { ParseEnv } from './parse'

export function useParseEnv(): ParseEnv {
  const { i18n, locale } = useDataTableContext()
  return {
    locale,
    today: new Date(),
    todayWord: i18n.t('date.today'),
    yesWord: i18n.t('common.yes'),
    noWord: i18n.t('common.no'),
  }
}
