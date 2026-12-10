import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { createInstance } from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';

import { kv } from '@/lib/storage';

import {
  DEFAULT_LANGUAGE,
  DEFAULT_NAMESPACE,
  isLanguage,
  LANGUAGES,
  NAMESPACES,
  vi,
  type Language,
  type Namespace,
} from './languages';

export { LANGUAGES, NAMESPACES, type Language, type Namespace } from './languages';

const STORAGE_KEY = 'aurafit.language';

/** App-wide i18next instance (registered with react-i18next below). */
const i18n = createInstance();

/** Saved choice → device language if supported → Vietnamese. */
export function detectLanguage(): Language {
  const saved = kv.getString(STORAGE_KEY);
  if (isLanguage(saved)) return saved;
  try {
    const device = getLocales()[0]?.languageCode;
    if (isLanguage(device)) return device;
  } catch {
    // expo-localization unavailable (tests)
  }
  return DEFAULT_LANGUAGE;
}

/**
 * Vietnamese (the default) is bundled; other languages load on first use – on web a separate chunk,
 * so a Vietnamese start skips English (~47 KB). Native bundles everything, the import just resolves.
 */
const LOADERS: Record<Language, () => Promise<Record<Namespace, object>>> = {
  vi: async () => vi,
  en: () => import('./resources').then((m) => m.en),
};

/** Adds a language's resources to i18next once. Rejects if its chunk cannot be fetched. */
async function loadLanguage(language: Language): Promise<void> {
  if (i18n.hasResourceBundle(language, DEFAULT_NAMESPACE)) return;
  const bundle = await LOADERS[language]();
  for (const ns of NAMESPACES) i18n.addResourceBundle(language, ns, bundle[ns], true, true);
}

const initial = detectLanguage();

// Vietnamese is bundled, so init is synchronous (initAsync: false) – no flash of keys. When another
// language was detected, i18next starts in Vietnamese and switches once that language has loaded;
// app/_layout.tsx renders nothing until then (useLanguageReady).
void i18n.use(initReactI18next).init({
  resources: { [DEFAULT_LANGUAGE]: vi },
  lng: initial === DEFAULT_LANGUAGE ? initial : DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: [...LANGUAGES],
  ns: NAMESPACES,
  defaultNS: DEFAULT_NAMESPACE,
  interpolation: { escapeValue: false },
  returnNull: false,
  initAsync: false,
});

/** Web: keep <html lang> in sync (screen readers, hyphenation, translate prompts). */
function syncDocumentLanguage(language: string | undefined): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined' || !language) return;
  document.documentElement.lang = language;
}
syncDocumentLanguage(i18n.language);
i18n.on('languageChanged', syncDocumentLanguage);

let languageReady = initial === DEFAULT_LANGUAGE;
const readyListeners = new Set<() => void>();
if (!languageReady) {
  loadLanguage(initial)
    .then(() => i18n.changeLanguage(initial))
    .catch((error: unknown) => console.warn(`[AuraFit] Could not load language "${initial}", using Vietnamese.`, error))
    .finally(() => {
      languageReady = true;
      readyListeners.forEach((listener) => listener());
    });
}

function subscribeLanguageReady(listener: () => void): () => void {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

/** False only while the detected (non-default) language is loading at startup. Gate the first render on it. */
export function useLanguageReady(): boolean {
  return useSyncExternalStore(subscribeLanguageReady, () => languageReady);
}

/**
 * Switch language at runtime and remember the choice. Resolves once the new language shows; if its
 * resources cannot be loaded (offline web), the current language stays and the choice applies next start.
 */
export async function setLanguage(language: Language): Promise<void> {
  kv.setString(STORAGE_KEY, language);
  try {
    await loadLanguage(language);
  } catch (error) {
    console.warn(`[AuraFit] Could not load language "${language}".`, error);
    return;
  }
  await i18n.changeLanguage(language);
}

/** Current language + setter, re-renders on change. */
export function useLanguage(): [Language, (language: Language) => Promise<void>] {
  const { i18n: instance } = useTranslation();
  const current = isLanguage(instance.resolvedLanguage) ? instance.resolvedLanguage : DEFAULT_LANGUAGE;
  return [current, setLanguage];
}

export default i18n;
