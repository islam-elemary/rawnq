'use client';
import { useEffect, useState } from 'react';
import { ProductImage } from '@/components/ui';

/** نسخة عالية الدقة من صورة المورد (حذف لاحقة الصورة المصغرة) */
export function hiRes(url: string) {
  return url.replace(/_square/g, '').replace(/_thumbnail_\d+x\d*/g, '').replace(/_\d+x\d+(?=\.\w+$)/, '');
}

export const COLOR_EVENT = 'rawnq:color';

/**
 * معرض الصور: عند اختيار لون له صورة، تظهر صورته أولاً.
 * إذا كانت صورة اللون مجرد عينة قماش صغيرة (مربعة/منخفضة الدقة) تبقى صور المنتج كما هي.
 */
export default function Gallery({ images, title }: { images: string[]; title: string }) {
  const [colorImg, setColorImg] = useState<string | null>(null);
  // معرض كامل للون المختار (عند توفره)
  const [colorImgs, setColorImgs] = useState<string[] | null>(null);

  useEffect(() => {
    const onColor = (e: Event) => {
      const d = (e as CustomEvent<{ image: string | null; images: string[] | null }>).detail;
      if (d?.images?.length) { setColorImgs(d.images); setColorImg(null); return; }
      setColorImgs(null);
      const src = d?.image;
      if (!src) return setColorImg(null);
      const candidates = [hiRes(src), src];
      const tryLoad = (i: number) => {
        if (i >= candidates.length) return setColorImg(null);
        const img = new Image();
        img.onload = () => {
          // صورة منتج حقيقية: عرض معقول وأطول من عرضها (نسبة صور الأزياء 3:4)
          const w = img.naturalWidth, h = img.naturalHeight;
          if ((w >= 150 && h / w >= 1.05) || w >= 400) setColorImg(candidates[i]);
          else tryLoad(i + 1);
        };
        img.onerror = () => tryLoad(i + 1);
        img.src = candidates[i];
      };
      tryLoad(0);
    };
    window.addEventListener(COLOR_EVENT, onColor);
    return () => window.removeEventListener(COLOR_EVENT, onColor);
  }, []);

  const list = colorImgs ?? (colorImg ? [colorImg, ...images.filter((u) => hiRes(u) !== colorImg)] : images.length ? images : [undefined]);

  return (
    <div className="gallery" key={colorImgs?.[0] ?? colorImg ?? 'base'}>
      {list.map((src, i) => <ProductImage key={`${src}-${i}`} src={src} alt={`${title} — صورة ${i + 1}`} />)}
    </div>
  );
}
