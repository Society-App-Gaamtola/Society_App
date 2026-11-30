const KEY = 'admin_brand';

/** The society's names and logo from App Settings, kept in the browser for the login page (shown before any API call) */
export type Brand = { name: string; nameGu: string | null; logoUrl: string | null };

export const DEFAULT_BRAND: Brand = { name: 'Shri Gamtola Yuvak Mitra Mandal', nameGu: 'શ્રી ગામટોળા યુવક મિત્ર મંડળ', logoUrl: null };

export function savedBrand(): Brand {
  if (typeof window === 'undefined') return DEFAULT_BRAND;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULT_BRAND, ...(JSON.parse(raw) as Partial<Brand>) } : DEFAULT_BRAND;
  } catch {
    return DEFAULT_BRAND;
  }
}

export function saveBrand(brand: { name?: string | null; nameGu?: string | null; logoUrl?: string | null }) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ name: brand.name || DEFAULT_BRAND.name, nameGu: brand.nameGu ?? null, logoUrl: brand.logoUrl ?? null }));
  } catch {
    // storage full or blocked: the login page keeps the defaults
  }
}
