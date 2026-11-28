/** عنوان الموقع الأساسي (للروابط في جوجل والواتساب) */
export function siteUrl(): string {
  const u =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    'http://localhost:3000';
  return u.replace(/\/$/, '');
}

export const BRAND = 'رَوْنَق RAWNQ';
export const SITE_DESC =
  'رونق RAWNQ متجر أزياء أونلاين في مصر: فساتين وبلوزات وملابس نسائية، ملابس رجالية، ملابس أطفال، شنط وإكسسوارات بأسعار مميزة. توصيل لكل المحافظات واسترجاع خلال 15 يومًا.';

/** تطبيع النص العربي للبحث: أ/إ/آ→ا، ة→ه، ى→ي، وإزالة التشكيل */
export function normalizeAr(s: string): string {
  return s
    .toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}
