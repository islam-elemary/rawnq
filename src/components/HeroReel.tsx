import Link from 'next/link';
import { SLOGAN_EN, Star, TAGLINE_AR } from '@/components/ui';

type Pick = { id: string; image: string; title: string };
const N = 6; // عدد اللقطات في الدورة (كل لقطة 4 ثوانٍ = دورة 24 ثانية)

/**
 * بانر رئيسي بشكل فيديو متكرر لا يتوقف — بدون ملف فيديو ثقيل:
 * لقطات من منتجات المتجر بحركة تقريب سينمائية (Ken Burns) مع شريط أفلام متحرك وشريط عناوين.
 * لاستخدام فيديو حقيقي بدلًا منه: ضع رابط ملف mp4 في NEXT_PUBLIC_HERO_VIDEO.
 */
export default function HeroReel({ picks }: { picks: Pick[] }) {
  const video = process.env.NEXT_PUBLIC_HERO_VIDEO;
  const slides = picks.length ? Array.from({ length: N }, (_, i) => picks[i % picks.length]) : [];
  const strip = picks.length ? [...picks, ...picks, ...picks].slice(0, Math.max(8, picks.length * 2)) : [];
  const words = TAGLINE_AR.split(' ');
  const ticker = ['NEW IN', 'وصل حديثًا', 'ELEGANCE', 'فساتين', 'BEAUTY', 'شنط', 'DISTINCTION', 'إكسسوارات', 'STYLE', 'رَوْنَق'];

  return (
    <section className="reel" aria-label="رَوْنَق — أحدث صيحات الموضة">
      <div className="reel-stage" aria-hidden="true">
        {video ? (
          <video className="reel-video" src={video} autoPlay muted loop playsInline preload="metadata" poster={picks[0]?.image} />
        ) : slides.length ? (
          slides.map((s, i) => (
            <div key={i} className="reel-slide" style={{ backgroundImage: `url("${s.image}")`, animationDelay: `${i * 4}s` }} />
          ))
        ) : (
          <div className="reel-fallback" />
        )}
        <div className="reel-shade" />
        <div className="reel-light" />
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="reel-spark" style={{ insetInlineStart: `${8 + i * 12}%`, animationDelay: `${i * 1.3}s` }}><Star size={10 + (i % 3) * 6} /></span>
        ))}
      </div>

      <div className="reel-copy">
        <h1 className="kufi">
          {words.map((w, i) => <span key={i} className="reel-word" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>{w}</span>)}
        </h1>
        <div className="reel-slogan" dir="ltr">{SLOGAN_EN}</div>
        <p>رَوْنَق RAWNQ — متجر أزياء أونلاين في مصر: ملابس نسائية ورجالية وأطفال وشنط وإكسسوارات</p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/?c=women" className="btn btn-gold">تسوّقي الآن</Link>
          <Link href="/?c=men" className="btn reel-ghost">أزياء الرجال</Link>
        </div>
        {!video && slides.length > 0 && (
          <div className="reel-progress" aria-hidden="true">
            {slides.map((_, i) => <i key={i}><b style={{ animationDelay: `${i * 4}s` }} /></i>)}
          </div>
        )}
      </div>

      {strip.length > 0 && (
        <div className="reel-film" aria-hidden="true">
          <div className="reel-film-track">
            {[...strip, ...strip].map((s, i) => (
              <Link key={i} href={`/p/${s.id}`} tabIndex={-1} className="reel-frame"><img src={s.image} alt="" loading="lazy" decoding="async" /></Link>
            ))}
          </div>
        </div>
      )}

      <div className="reel-ticker" dir="ltr" aria-hidden="true">
        <div className="reel-ticker-track">
          {[...ticker, ...ticker, ...ticker, ...ticker].map((t, i) => <span key={i}>{t}<em>✦</em></span>)}
        </div>
      </div>
    </section>
  );
}
