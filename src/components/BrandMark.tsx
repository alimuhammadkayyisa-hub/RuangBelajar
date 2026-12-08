import React from 'react';

export function RuangBarengLogoSvg({ className = 'w-11 h-9 shrink-0' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 64 52" fill="none" aria-hidden="true">
      <circle cx="19" cy="14" r="6" fill="#3F49A5" />
      <path d="M9 28c0-5 4.5-8 10-8s10 3 10 8" fill="#3F49A5" />
      <circle cx="38" cy="15" r="5.5" fill="#AB3730" />
      <path d="M29 28c0-4.5 4-7.5 9-7.5s9 3 9 7.5" fill="#AB3730" />
      <path d="M46 9l4-5M49 14l6-2" stroke="#AB3730" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M7 30c7-1.5 14 1 20 6v9c-6-4.5-13-6.5-20-5.5V30Z" fill="#3F49A5" />
      <path d="M49 30c-7-1.5-14 1-20 6v9c6-4.5 13-6.5 20-5.5V30Z" fill="#3F49A5" />
    </svg>
  );
}

export function RuangBarengBrand({
  subtitle = 'Fasilkom UI',
  compact = false,
}: {
  subtitle?: string;
  compact?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-3">
      <RuangBarengLogoSvg className={compact ? 'w-7 h-6 shrink-0' : 'w-11 h-9 shrink-0'} />
      <span className="flex flex-col leading-none">
        <span
          className={
            compact
              ? 'font-headline text-headline-sm tracking-tight'
              : 'font-headline text-headline-md tracking-tight'
          }
        >
          <span className="text-navy">Ruang</span>
          <span className="text-strawberry">Bareng</span>
        </span>
        {subtitle && !compact && (
          <span className="font-mono text-mono-md text-light-on-surface-variant">{subtitle}</span>
        )}
      </span>
    </span>
  );
}

export function MakaraBadge({ className = 'w-4 h-4 object-contain shrink-0' }: { className?: string }) {
  return (
    <img
      src="/assets/aistudio/logo_a3dba2ce.png"
      alt="Makara Fasilkom UI"
      className={className}
    />
  );
}

export function MakaraWatermark() {
  return (
    <img
      src="/assets/aistudio/logo_a3dba2ce.png"
      alt=""
      aria-hidden="true"
      className="pointer-events-none select-none fixed lg:absolute inset-0 m-auto w-[340px] sm:w-[440px] lg:w-[500px] h-auto object-contain opacity-[0.06] z-0"
    />
  );
}


export function StationeryHeroSvg({ className = 'w-52 h-44' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 220 180" fill="none" aria-hidden="true">
      <path
        d="M35 95c-8-38 20-72 68-76 48-4 88 24 94 64 6 40-26 76-78 80-52 4-76-30-84-68Z"
        fill="#FFFBF0"
      />
      <rect x="44" y="54" width="112" height="84" rx="10" fill="#3F49A5" />
      <rect x="52" y="60" width="46" height="72" rx="4" fill="#FFFBF0" />
      <rect x="102" y="60" width="46" height="72" rx="4" fill="#FFFBF0" />
      <path
        d="M60 74h30M60 84h26M60 94h30M60 104h22M110 74h30M110 84h28M110 94h24"
        stroke="#B6C8DF"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <g transform="rotate(7 158 58)">
        <rect x="134" y="34" width="52" height="52" rx="6" fill="#EDBD60" />
        <rect x="150" y="30" width="20" height="8" rx="2" fill="#AB3730" />
        <path
          d="M144 52h32M144 62h24"
          stroke="#1F2557"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </g>
      <g transform="rotate(-24 72 132)">
        <rect x="50" y="122" width="68" height="12" rx="3" fill="#AB3730" />
        <path d="M118 122l14 6-14 6v-12Z" fill="#EDBD60" />
        <path d="M128 126l4 2-4 2v-4Z" fill="#1F2557" />
      </g>
      <path d="M36 42l8-6M32 54l10-1" stroke="#AB3730" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
