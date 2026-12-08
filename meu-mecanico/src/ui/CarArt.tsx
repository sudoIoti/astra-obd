/** Ilustração de um hatch médio (vista lateral), usada quando não há foto do carro. */
export function CarArt({ className, color = '#eef1f7' }: { className?: string; color?: string }) {
  return (
    <svg className={className} viewBox="0 0 300 120" fill="none" aria-hidden>
      <defs>
        <linearGradient id="car-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} />
          <stop offset="1" stopColor={color} stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id="car-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2a3246" />
          <stop offset="1" stopColor="#10141f" />
        </linearGradient>
        <radialGradient id="car-rim" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#e7eaf2" />
          <stop offset="0.7" stopColor="#9aa3b5" />
          <stop offset="1" stopColor="#5d6577" />
        </radialGradient>
      </defs>
      <ellipse cx="152" cy="112" rx="140" ry="6" fill="#000" opacity="0.25" />
      <path d="M14 92 L12 74 Q13 61 33 57 L114 47 Q146 25 178 21 L246 20 Q266 22 277 38 L289 58 Q293 78 288 92 Z" fill="url(#car-body)" />
      <path d="M126 48 Q152 30 180 26 L206 26 L206 48 Z" fill="url(#car-glass)" />
      <path d="M212 26 L247 26 Q262 28 270 46 L212 48 Z" fill="url(#car-glass)" />
      <path d="M30 70 L282 66" stroke="#000" strokeOpacity="0.12" strokeWidth="2" />
      <path d="M209 50 L209 86 M128 52 L134 88" stroke="#000" strokeOpacity="0.14" strokeWidth="1.5" />
      <rect x="186" y="56" width="12" height="3" rx="1.5" fill="#000" opacity="0.25" />
      <rect x="250" y="55" width="12" height="3" rx="1.5" fill="#000" opacity="0.25" />
      <path d="M16 63 Q26 58 44 58 L42 66 Q26 67 16 68 Z" fill="#fff8d6" />
      <path d="M281 46 L289 56 L289 66 L282 64 Z" fill="#ff4d4d" />
      <path d="M12 84 L40 84 M262 86 L290 86" stroke="#000" strokeOpacity="0.2" strokeWidth="3" strokeLinecap="round" />
      {[72, 232].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="92" r="25" fill="#0d1018" opacity="0.35" />
          <circle cx={cx} cy="92" r="21" fill="#151820" />
          <circle cx={cx} cy="92" r="13" fill="url(#car-rim)" />
          {[0, 72, 144, 216, 288].map((a) => (
            <rect key={a} x={cx - 1.5} y={92 - 12} width="3" height="9" rx="1.5" fill="#596173" transform={`rotate(${a} ${cx} 92)`} />
          ))}
          <circle cx={cx} cy="92" r="3" fill="#3b4252" />
        </g>
      ))}
    </svg>
  );
}

export function Logo({ size = 64, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 512 512" aria-hidden>
      <defs>
        <linearGradient id="lg-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff8a3d" />
          <stop offset="0.55" stopColor="#ff5236" />
          <stop offset="1" stopColor="#e0245e" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill="url(#lg-bg)" />
      <g transform="translate(256 270) scale(1.08) translate(-256 -270)">
        <path d="M160 252 L186 170 Q194 148 218 148 H294 Q318 148 326 170 L352 252 Z" fill="#fff" />
        <path d="M192 244 L209 188 Q213 176 226 176 H286 Q299 176 303 188 L320 244 Z" fill="#ff5a36" />
        <rect x="124" y="330" width="58" height="72" rx="20" fill="#fff" />
        <rect x="330" y="330" width="58" height="72" rx="20" fill="#fff" />
        <rect x="96" y="236" width="320" height="124" rx="46" fill="#fff" />
        <circle cx="162" cy="296" r="24" fill="#ff5a36" />
        <circle cx="350" cy="296" r="24" fill="#ff5a36" />
        <rect x="214" y="314" width="84" height="16" rx="8" fill="#ff5a36" />
      </g>
    </svg>
  );
}
