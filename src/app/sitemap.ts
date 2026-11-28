import type { MetadataRoute } from 'next';
import { getCategories, listStoreProducts } from '@/lib/data';
import { siteUrl } from '@/lib/site';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const [cats, products] = await Promise.all([getCategories(), listStoreProducts()]).catch(() => [[], []] as [Awaited<ReturnType<typeof getCategories>>, Awaited<ReturnType<typeof listStoreProducts>>]);
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    ...cats.filter((c) => c.slug !== 'default').map((c) => ({ url: `${base}/?c=${c.slug}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.8 })),
    { url: `${base}/policy`, changeFrequency: 'monthly', priority: 0.3 },
    ...products.filter((p) => p.in_stock).map((p) => ({
      url: `${base}/p/${p.id}`,
      lastModified: p.updated_at ? new Date(p.updated_at) : now,
      changeFrequency: 'weekly' as const,
      priority: 0.7,
      images: p.images.slice(0, 3),
    })),
  ];
}
