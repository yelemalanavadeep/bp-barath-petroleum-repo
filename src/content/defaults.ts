// Built-in defaults for dynamic website content. The UI always falls back to these, so an empty or
// unreachable database never changes what users see today. Part 2 adds the Supabase tables behind this.
export const CONTENT_DEFAULTS = {
  'brand.name': 'BHARATH PETROLEUM',
  'brand.tagline': '',
  'login.title': 'BHARATH PETROLEUM',
  'login.subtitle': '',
  'contact.phone': '',
  'contact.address': '',
  'footer.text': '',
} as const;
export type ContentKey = keyof typeof CONTENT_DEFAULTS;
export const CONTENT_KEYS = Object.keys(CONTENT_DEFAULTS) as ContentKey[];
export const MAX_CONTENT_LEN = 2000;
