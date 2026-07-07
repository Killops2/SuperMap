import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { translations, type Language, type TranslationKeys } from './translations';

interface I18nState {
  language: Language;
  setLanguage: (language: Language) => void;
  t: TranslationKeys;
}

export const useI18n = create<I18nState>()(
  persist(
    (set) => ({
      language: 'uk' as Language,
      t: translations.uk as TranslationKeys,
      setLanguage: (language: Language) => set({ 
        language, 
        t: translations[language] as TranslationKeys
      }),
    }),
    {
      name: 'strategic-map-language',
      partialize: (state) => ({ language: state.language }),
      onRehydrateStorage: () => (state) => {
        if (state) {
          state.t = translations[state.language] as TranslationKeys;
        }
      },
    }
  )
);

export { translations, type Language, type TranslationKeys };
