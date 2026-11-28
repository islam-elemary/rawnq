import { ImageResponse } from 'next/og';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'RAWNQ — Elegance • Beauty • Distinction';

export default function OG() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg,#0b3a5b,#1e6fa8 60%,#8cc8ec)', color: '#f7f4ec' }}>
        <svg width="120" height="120" viewBox="0 0 56 56"><path d="M28 4 C30 20 36 26 52 28 C36 30 30 36 28 52 C26 36 20 30 4 28 C20 26 26 20 28 4 Z" fill="#d9b45a" /></svg>
        <div style={{ fontSize: 120, fontWeight: 700, letterSpacing: 18, marginTop: 20 }}>RAWNQ</div>
        <div style={{ fontSize: 38, letterSpacing: 6, color: '#d9b45a', marginTop: 10 }}>Elegance • Beauty • Distinction</div>
      </div>
    ),
    size,
  );
}
