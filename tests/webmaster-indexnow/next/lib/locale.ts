export const LIVE_LOCALES = ['en', 'zh'] as const;
export function localizePath(path: string, locale: (typeof LIVE_LOCALES)[number]) {
  return '/' + locale + path;
}
