'use client';
import { useEffect, useRef, useState } from 'react';
import { Icon, ProductImage } from '@/components/ui';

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
  const [idx, setIdx] = useState(0);
  const touchX = useRef<number | null>(null);
  const n = list.length;

  // عند تغيير اللون نرجع لأول صورة
  useEffect(() => setIdx(0), [colorImgs, colorImg]);

  // في الواجهة العربية: السهم الأيمن = السابق، والأيسر = التالي
  const go = (d: number) => setIdx((i) => (i + d + n) % n);

  return (
    <div
      className="gallery-view"
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx > 0 ? 1 : -1);
        touchX.current = null;
      }}
    >
      <ProductImage src={list[idx]} alt={`${title} — صورة ${idx + 1} من ${n}`} />
      {n > 1 && (
        <>
          <button type="button" className="gal-arrow gal-prev" aria-label="الصورة السابقة" onClick={() => go(-1)}>
            <Icon name="back" size={22} color="#0b3a5b" stroke={2.2} />
          </button>
          <button type="button" className="gal-arrow gal-next" aria-label="الصورة التالية" onClick={() => go(1)}>
            <Icon name="back" size={22} color="#0b3a5b" stroke={2.2} />
          </button>
          <div className="gal-count" dir="ltr">{idx + 1} / {n}</div>
          <div className="gal-dots">
            {list.map((_, i) => (
              <button key={i} type="button" aria-label={`صورة ${i + 1}`} className={i === idx ? 'on' : ''} onClick={() => setIdx(i)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
