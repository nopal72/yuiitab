import type { ReactNode } from 'react'
import { LanguageContext, dictionaries, type LocaleId } from './i18n'

export function LanguageProvider({
  locale,
  children,
}: {
  locale: LocaleId
  children: ReactNode
}) {
  return (
    <LanguageContext.Provider value={{ locale, t: dictionaries[locale] }}>
      {children}
    </LanguageContext.Provider>
  )
}
