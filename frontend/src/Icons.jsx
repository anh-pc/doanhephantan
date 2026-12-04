/* Bộ biểu tượng SVG nét sắc (stroke 24x24) và ảnh minh hoạ danh mục vé nhiều lớp (zero external assets) */

const SvgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: '1.85',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
};

export function BrandLogoMark({ className = 'brand-logo-svg' }) {
  return (
    <svg className={className} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bv-brand-grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ff2d55" />
          <stop offset="55%" stopColor="#d91b42" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#bv-brand-grad)" />
      <rect x="0.75" y="0.75" width="34.5" height="34.5" rx="9.25" fill="none" stroke="rgba(255,255,255,0.24)" strokeWidth="1.2" />
      <g transform="rotate(-5 18 18)" opacity="0.26">
        <rect x="7" y="11" width="22" height="14" rx="2.2" fill="#ffffff" />
      </g>
      <g transform="rotate(-14 18 18)">
        <path
          d="M8.2 10.5H27.8A2.2 2.2 0 0 1 30 12.7V15.6A2.4 2.4 0 0 0 30 20.4V23.3A2.2 2.2 0 0 1 27.8 25.5H8.2A2.2 2.2 0 0 1 6 23.3V20.4A2.4 2.4 0 0 0 6 15.6V12.7A2.2 2.2 0 0 1 8.2 10.5Z"
          fill="#ffffff"
        />
        <circle cx="22.5" cy="14" r="1" fill="#d91b42" />
        <circle cx="22.5" cy="18" r="1" fill="#d91b42" />
        <circle cx="22.5" cy="22" r="1" fill="#d91b42" />
        <path d="M14.5 13.5L15.65 16.85L19 18L15.65 19.15L14.5 22.5L13.35 19.15L10 18L13.35 16.85Z" fill="#d91b42" />
      </g>
    </svg>
  );
}

export function IconTicket({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
      <path d="M13 5v2" />
      <path d="M13 17v2" />
      <path d="M13 11v2" />
    </svg>
  );
}

export function IconUsers({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function IconShield({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
      <path d="m9.5 12 1.8 1.8L15 10" />
    </svg>
  );
}

export function IconActivity({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}

export function IconPlus({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps} strokeWidth="2.2">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function IconLogOut({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export function IconUser({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export function IconCrown({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="m2 8 4.5 4L12 5l5.5 7L22 8l-2 11H4L2 8Z" />
      <path d="M4 19h16" />
    </svg>
  );
}

export function IconBriefcase({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <rect x="2" y="7" width="20" height="14" rx="2" />
      <path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" />
      <path d="M2 12h20" />
    </svg>
  );
}

export function IconCheck({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps} strokeWidth="2.2">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function IconCheckCircle({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <circle cx="12" cy="12" r="9.5" />
      <path d="m8.5 12.2 2.4 2.4 4.8-4.8" />
    </svg>
  );
}

export function IconAlertTriangle({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="m10.29 3.86-7.48 13A2 2 0 0 0 4.53 20h14.94a2 2 0 0 0 1.72-3.14l-7.48-13a2 2 0 0 0-3.42 0Z" />
      <line x1="12" y1="9" x2="12" y2="13.5" />
      <line x1="12" y1="16.8" x2="12.01" y2="16.8" />
    </svg>
  );
}

export function IconRefresh({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M3 12a9 9 0 0 1 15.36-6.36L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-15.36 6.36L3 16" />
      <path d="M3 21v-5h5" />
    </svg>
  );
}

export function IconContainer({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  );
}

export function IconBolt({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

export function IconDatabase({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <ellipse cx="12" cy="5" rx="9" ry="3" />
      <path d="M3 5v14a9 3 0 0 0 18 0V5" />
      <path d="M3 12a9 3 0 0 0 18 0" />
    </svg>
  );
}

export function IconCopy({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function IconSearch({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

export function IconEdit({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

export function IconTrash({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

export function IconGrid({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <rect x="3" y="3" width="7" height="7" rx="1.2" />
      <rect x="14" y="3" width="7" height="7" rx="1.2" />
      <rect x="3" y="14" width="7" height="7" rx="1.2" />
      <rect x="14" y="14" width="7" height="7" rx="1.2" />
    </svg>
  );
}

export function IconList({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <line x1="8" y1="6" x2="21" y2="6" />
      <line x1="8" y1="12" x2="21" y2="12" />
      <line x1="8" y1="18" x2="21" y2="18" />
      <circle cx="4" cy="6" r="1" fill="currentColor" stroke="none" />
      <circle cx="4" cy="12" r="1" fill="currentColor" stroke="none" />
      <circle cx="4" cy="18" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconEye({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export function IconEyeOff({ className = 'icon-16' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
      <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
      <path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
      <line x1="2" y1="2" x2="22" y2="22" />
    </svg>
  );
}

export function IconBookmarkCheck({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16Z" />
      <path d="m9 10 2 2 4-4" />
    </svg>
  );
}

export function IconMapPin({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function IconChevronLeft({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <polyline points="15 18 9 12 15 6" />
    </svg>
  );
}

export function IconChevronRight({ className = 'icon-18' }) {
  return (
    <svg className={className} {...SvgProps}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export function IconCalendar({ className = 'icon-14' }) {
  return (
    <svg className={className} {...SvgProps}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

export function QrMatrixSvg({ code = 'BV-000', className = 'qr-svg' }) {
  const N = 15;
  let hash = 2166136261;
  const src = String(code || 'BV');
  for (let i = 0; i < src.length; i++) {
    hash ^= src.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const inFinder = (r, c) =>
    (r < 5 && c < 5) ||
    (r < 5 && c >= N - 5) ||
    (r >= N - 5 && c < 5);

  const rects = [];
  const drawFinder = (ox, oy, key) => (
    <g key={key}>
      <rect x={ox} y={oy} width="5" height="5" rx="0.6" fill="#09090b" />
      <rect x={ox + 1} y={oy + 1} width="3" height="3" fill="#ffffff" />
      <rect x={ox + 1.8} y={oy + 1.8} width="1.4" height="1.4" fill="#09090b" />
    </g>
  );

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (inFinder(r, c)) continue;
      if (r === 5 || c === 5) {
        if ((r + c) % 2 === 0) rects.push(<rect key={`${r}-${c}`} x={c} y={r} width="0.92" height="0.92" fill="#09090b" />);
        continue;
      }
      const bit = ((hash >>> ((r * N + c) % 24)) ^ (r * 7 + c * 13)) & 1;
      if (bit) {
        rects.push(<rect key={`${r}-${c}`} x={c} y={r} width="0.92" height="0.92" rx="0.15" fill="#09090b" />);
      }
    }
  }

  return (
    <svg className={className} viewBox="-0.5 -0.5 16 16" role="img" aria-label={`Mã QR vé ${src}`}>
      <rect x="-0.5" y="-0.5" width="16" height="16" rx="1.2" fill="#ffffff" />
      {drawFinder(0, 0, 'f-tl')}
      {drawFinder(N - 5, 0, 'f-tr')}
      {drawFinder(0, N - 5, 'f-bl')}
      {rects}
    </svg>
  );
}

/* ===== HÌNH MINH HOẠ DANH MỤC VÉ SỰ KIỆN NHIỀU LỚP ===== */
export function PosterArtwork({ kind }) {
  if (kind === 'music') {
    return (
      <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
        <polygon points="0,0 135,0 65,120 0,120" fill="rgba(255,255,255,0.08)" />
        <polygon points="180,0 285,0 215,120 140,120" fill="rgba(255,255,255,0.06)" />
        <circle cx="242" cy="54" r="46" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
        <circle cx="242" cy="54" r="32" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" strokeDasharray="4 4" />
        <rect x="234" y="24" width="16" height="28" rx="8" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.88)" strokeWidth="2.2" />
        <path d="M226 45a16 16 0 0 0 32 0" stroke="rgba(255,255,255,0.88)" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M242 61v17M232 78h20" stroke="rgba(255,255,255,0.88)" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M24 94v12M36 80v26M48 68v38M60 84v22M72 72v34M84 88v18M96 78v28M108 90v16" stroke="rgba(255,255,255,0.36)" strokeWidth="4" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'tech') {
    return (
      <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
        <path d="M18 32h48l16 16h34M18 68h32l14-14h26" stroke="rgba(255,255,255,0.18)" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="118" cy="48" r="3" fill="rgba(255,255,255,0.45)" />
        <circle cx="92" cy="54" r="3" fill="rgba(255,255,255,0.45)" />
        <rect x="176" y="18" width="118" height="74" rx="8" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.75)" strokeWidth="2.2" />
        <line x1="176" y1="34" x2="294" y2="34" stroke="rgba(255,255,255,0.45)" strokeWidth="1.6" />
        <circle cx="188" cy="26" r="2.2" fill="rgba(255,255,255,0.75)" />
        <circle cx="197" cy="26" r="2.2" fill="rgba(255,255,255,0.55)" />
        <circle cx="206" cy="26" r="2.2" fill="rgba(255,255,255,0.35)" />
        <circle cx="206" cy="54" r="6" fill="rgba(94,234,212,0.4)" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
        <circle cx="236" cy="46" r="6" fill="rgba(94,234,212,0.4)" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
        <circle cx="236" cy="68" r="6" fill="rgba(94,234,212,0.4)" stroke="rgba(255,255,255,0.9)" strokeWidth="2" />
        <circle cx="268" cy="57" r="7" fill="rgba(255,255,255,0.28)" stroke="rgba(255,255,255,0.95)" strokeWidth="2" />
        <path d="M212 52l18-5M212 56l18 10M242 48l19 7M242 66l19-7" stroke="rgba(255,255,255,0.78)" strokeWidth="1.8" />
      </svg>
    );
  }
  if (kind === 'sport') {
    return (
      <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
        <path d="M-10 92c55-24 125-24 185 0" stroke="rgba(255,255,255,0.16)" strokeWidth="6" />
        <path d="M-10 106c55-24 125-24 185 0" stroke="rgba(255,255,255,0.26)" strokeWidth="4" />
        <circle cx="246" cy="54" r="44" fill="rgba(255,255,255,0.1)" />
        <path d="M225 26h42v20a21 21 0 0 1-42 0V26Z" fill="rgba(255,255,255,0.2)" stroke="rgba(255,255,255,0.92)" strokeWidth="2.4" />
        <path d="M225 32h-11a7 7 0 0 0 0 14h11M267 32h11a7 7 0 0 1 0 14h-11" stroke="rgba(255,255,255,0.86)" strokeWidth="2.2" />
        <path d="M246 67v14M232 81h28M226 88h40" stroke="rgba(255,255,255,0.9)" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M180 34h26M170 46h32" stroke="rgba(255,255,255,0.42)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'stage') {
    return (
      <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
        <path d="M0 0h48c-14 36-18 76-8 120H0V0Z" fill="rgba(255,255,255,0.12)" />
        <path d="M320 0h-48c14 36 18 76 8 120h40V0Z" fill="rgba(255,255,255,0.12)" />
        <polygon points="105,0 145,0 245,120 185,120" fill="rgba(255,255,255,0.06)" />
        <polygon points="275,0 305,0 215,120 165,120" fill="rgba(255,255,255,0.07)" />
        <path d="M214 26h50v28c0 16-11 28-25 32-14-4-25-16-25-32V26Z" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.88)" strokeWidth="2.3" strokeLinejoin="round" />
        <path d="M224 44l7-4 7 4M240 44l7-4 7 4" stroke="rgba(255,255,255,0.88)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M229 64c4-5 16-5 20 0" stroke="rgba(255,255,255,0.88)" strokeWidth="2.2" strokeLinecap="round" />
        <ellipse cx="239" cy="96" rx="44" ry="8" fill="rgba(255,255,255,0.12)" />
      </svg>
    );
  }
  if (kind === 'art') {
    return (
      <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
        <polygon points="195,0 250,0 295,120 155,120" fill="rgba(255,255,255,0.08)" />
        <rect x="190" y="22" width="66" height="54" rx="4" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.9)" strokeWidth="2.3" />
        <rect x="198" y="30" width="50" height="38" rx="2" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" />
        <circle cx="212" cy="42" r="5" fill="rgba(255,255,255,0.82)" />
        <path d="M200 66l15-16 11 10 9-8 11 14H200Z" fill="rgba(255,255,255,0.48)" />
        <rect x="266" y="32" width="38" height="44" rx="3" fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.68)" strokeWidth="1.8" />
        <circle cx="285" cy="54" r="10" stroke="rgba(255,255,255,0.72)" strokeWidth="2" />
      </svg>
    );
  }
  if (kind === 'workshop') {
    return (
      <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
        <circle cx="246" cy="58" r="46" fill="rgba(255,255,255,0.1)" />
        <path d="M220 48h42v18a21 21 0 0 1-42 0V48Z" fill="rgba(255,255,255,0.2)" stroke="rgba(255,255,255,0.9)" strokeWidth="2.4" />
        <path d="M262 52h8a7 7 0 0 1 0 14h-8" stroke="rgba(255,255,255,0.9)" strokeWidth="2.3" />
        <path d="M214 90h54" stroke="rgba(255,255,255,0.78)" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M231 38c-3-6 4-10 1-16M243 38c-3-6 4-10 1-16M255 38c-3-6 4-10 1-16" stroke="rgba(255,255,255,0.8)" strokeWidth="2" strokeLinecap="round" />
        <path d="M24 28h56M24 44h38M24 60h48" stroke="rgba(255,255,255,0.16)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg className="poster-svg" viewBox="0 0 320 120" fill="none" aria-hidden="true">
      <circle cx="246" cy="54" r="36" stroke="rgba(255,255,255,0.82)" strokeWidth="2.4" />
      <circle cx="246" cy="54" r="24" stroke="rgba(255,255,255,0.36)" strokeWidth="1.6" />
      <circle cx="246" cy="54" r="6" fill="rgba(255,255,255,0.9)" />
      <path d="M246 18v72M210 54h72M220.5 28.5l51 51M271.5 28.5l-51 51" stroke="rgba(255,255,255,0.45)" strokeWidth="1.6" />
      <path d="M232 94l14-40 14 40M222 94h48" stroke="rgba(255,255,255,0.88)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="246" cy="18" r="4" fill="rgba(255,255,255,0.9)" />
      <circle cx="282" cy="54" r="4" fill="rgba(255,255,255,0.9)" />
      <circle cx="210" cy="54" r="4" fill="rgba(255,255,255,0.9)" />
    </svg>
  );
}
