import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { TRANSLATIONS, type Language } from '../i18n/translations';

const LANG_STORAGE_KEY = 'orthoclinic_lang_v1';

interface LanguageContextValue {
  lang: Language;
  dir: 'ltr' | 'rtl';
  isAr: boolean;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  t: (typeof TRANSLATIONS)['en'];
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'ar' ? 'ar' : 'en';
    } catch {
      return 'en';
    }
  });

  const dir: 'ltr' | 'rtl' = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang, dir]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      dir,
      isAr: lang === 'ar',
      setLang: (next) => setLangState(next),
      toggleLang: () => setLangState((prev) => (prev === 'en' ? 'ar' : 'en')),
      t: TRANSLATIONS[lang],
    }),
    [lang, dir]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used within LanguageProvider');
  return ctx;
}
