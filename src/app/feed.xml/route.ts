import { listStoreProducts } from '@/lib/data';
import { siteUrl } from '@/lib/site';

/** ملف منتجات Google Merchant Center (الظهور المجاني في تبويب "Shopping" بجوجل) */
export const revalidate = 3600;

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]!));
const GOOGLE_CAT: Record<string, string> = { women: '1604', men: '1604', kids: '182', accessories: '167', bags: '6551', sale: '1604', default: '166' };
const GENDER: Record<string, string> = { women: 'female', men: 'male' };

export async function GET() {
  const base = siteUrl();
  const products = (await listStoreProducts().catch(() => [])).filter((p) => p.images.length);
  const items = products.map((p) => {
    const col = p.colors[0];
    const price = (p.compareAt ?? p.price).toFixed(2);
    return `<item>
<g:id>${esc(p.id)}</g:id>
<title>${esc(p.title_ar)}</title>
<description>${esc(`${p.title_ar} — ${p.categoryName} من رونق RAWNQ. توصيل لكل محافظات مصر واسترجاع خلال 15 يومًا.`)}</description>
<link>${base}/p/${p.id}</link>
<g:image_link>${esc(p.images[0])}</g:image_link>
${p.images.slice(1, 10).map((i) => `<g:additional_image_link>${esc(i)}</g:additional_image_link>`).join('\n')}
<g:availability>${p.in_stock ? 'in_stock' : 'out_of_stock'}</g:availability>
<g:price>${price} EGP</g:price>
${p.compareAt ? `<g:sale_price>${p.price.toFixed(2)} EGP</g:sale_price>` : ''}
<g:brand>RAWNQ</g:brand>
<g:condition>new</g:condition>
<g:identifier_exists>no</g:identifier_exists>
<g:google_product_category>${GOOGLE_CAT[p.category] ?? '166'}</g:google_product_category>
<g:product_type>${esc(p.categoryName)}</g:product_type>
${p.spu ? `<g:item_group_id>${esc(p.spu)}</g:item_group_id>` : ''}
${col ? `<g:color>${esc(col.name)}</g:color>` : ''}
${p.sizes.length ? `<g:size>${esc(p.sizes.join('/'))}</g:size>` : ''}
${GENDER[p.category] ? `<g:gender>${GENDER[p.category]}</g:gender><g:age_group>adult</g:age_group>` : p.category === 'kids' ? '<g:age_group>kids</g:age_group>' : ''}
</item>`;
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>RAWNQ رونق</title>
<link>${base}</link>
<description>منتجات متجر رونق</description>
${items.join('\n')}
</channel>
</rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
