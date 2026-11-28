/* عناصر مشتركة: الشعار، الأيقونات، صورة المنتج */

export function Star({ size = 20, color = '#d9b45a' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden="true">
      <path d="M28 4 C30 20 36 26 52 28 C36 30 30 36 28 52 C26 36 20 30 4 28 C20 26 26 20 28 4 Z" fill={color} />
    </svg>
  );
}

export const SLOGAN_EN = 'Elegance • Beauty • Distinction';
export const TAGLINE_AR = 'اسم واحد، أناقة بلغات العالم';

/** الشعار: نجمة + رَوْنَق + RAWNQ. full = يعرض الاسم الإنجليزي والشعار تحته */
export function Logo({ size = 28, light = true, sub, full = false }: { size?: number; light?: boolean; sub?: string; full?: boolean }) {
  const main = light ? '#f7f4ec' : '#0b3a5b';
  const gold = light ? '#d9b45a' : '#b8913a';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: Math.round(size * 0.3) }}>
      <Star size={Math.round(size * 0.7)} color={gold} />
      <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1 }}>
        <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: Math.round(size * 0.3) }}>
          <span className="kufi" style={{ fontWeight: 700, fontSize: size, color: main }}>رَوْنَق</span>
          {full && <span style={{ fontSize: Math.round(size * 0.42), color: gold, opacity: 0.9 }}>|</span>}
          {full && (
            <span className="kufi" dir="ltr" style={{ fontWeight: 500, fontSize: Math.round(size * 0.55), letterSpacing: Math.round(size * 0.12), color: gold }}>
              RAWNQ
            </span>
          )}
        </span>
        {full && (
          <span dir="ltr" style={{ fontSize: Math.max(9, Math.round(size * 0.28)), letterSpacing: 1.5, color: light ? '#b7cfe3' : '#566575', marginTop: Math.round(size * 0.22), whiteSpace: 'nowrap' }}>
            {SLOGAN_EN}
          </span>
        )}
      </span>
      {sub && <span style={{ fontSize: 12, color: '#9db8d0', marginInlineStart: 4 }}>{sub}</span>}
    </span>
  );
}

const paths: Record<string, React.ReactNode> = {
  bag: (<><path d="M6 7h12l-1 13H7L6 7z" /><path d="M9 7a3 3 0 0 1 6 0" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>),
  home: <path d="M4 11l8-7 8 7v9H4z" />,
  grid: (<><rect x="4" y="4" width="7" height="7" /><rect x="13" y="4" width="7" height="7" /><rect x="4" y="13" width="7" height="7" /><rect x="13" y="13" width="7" height="7" /></>),
  list: (<><path d="M5 4h14v16H5z" /><path d="M9 9h6M9 13h6" /></>),
  chat: <path d="M4 18l2-4a8 8 0 1 1 3 3z" />,
  truck: (<><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7" /><circle cx="7" cy="17" r="1.6" /><circle cx="17" cy="17" r="1.6" /></>),
  cash: (<><rect x="3" y="6" width="18" height="12" rx="2" /><circle cx="12" cy="12" r="2.5" /></>),
  back: <path d="M9 6l6 6-6 6" />,
  plus: <path d="M4 12h16M12 4v16" />,
  bell: (<><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></>),
  star: (<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />),
  percent: (<><path d="M5 19L19 5" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>),
  user: (<><circle cx="9" cy="8" r="3.5" /><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" /></>),
  logout: (<><path d="M14 4h5v16h-5" /><path d="M10 8l-4 4 4 4M6 12h10" /></>),
  check: <path d="M5 12l5 5 9-10" />,
  image: (<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M21 17l-5-5-9 8" /></>),
};

export function Icon({ name, size = 22, color = 'currentColor', stroke = 1.8 }: { name: keyof typeof paths | string; size?: number; color?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[name]}
    </svg>
  );
}

export function ProductImage({ src, alt, eager = false }: { src?: string; alt: string; eager?: boolean }) {
  return (
    <div className="pimg">
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" {...(eager ? { fetchPriority: "high" as const } : {})} />
      ) : (
        <Icon name="image" size={40} color="#8a9aa8" stroke={1.3} />
      )}
    </div>
  );
}

/** نجوم التقييم (عرض فقط) */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  return (
    <span className="stars" aria-label={`${value.toFixed(1)} من 5`} style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} style={{ color: value >= i - 0.25 ? '#d9a21b' : '#cfd6dc' }}>★</span>
      ))}
    </span>
  );
}
