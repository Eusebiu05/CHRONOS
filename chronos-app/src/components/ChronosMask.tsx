"use client";

import { useEffect, useRef } from "react";

type LevelSource = { current: number };

type Props = {
  level?: LevelSource;
  speaking?: boolean;
  title?: string;
  /** false = fara cadran si halou, ca sa stea peste fotografie. */
  backdrop?: boolean;
};

// Chronos batran, ca un relief de piatra: frunte cutata, barba grea, ochi de jar.
// Gura urmeaza nivelul audio real al vocii.
export function ChronosMask({
  level,
  speaking = false,
  title,
  backdrop = true,
}: Props) {
  const mouthRef = useRef<SVGEllipseElement | null>(null);
  const glowRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    // Cat timp nu vorbeste, nu atingem DOM-ul: altfel intra in conflict cu HTML-ul de la server.
    if (!speaking) {
      mouthRef.current?.setAttribute("ry", "1.5");
      glowRef.current?.setAttribute("opacity", "0.85");
      return;
    }
    let frame = 0;
    let smooth = 0;
    const tick = () => {
      const measured = level?.current ?? 0;
      // Fara acces la semnal (voce locala), gura flutura cat timp vorbeste.
      const fallback =
        measured === 0
          ? 0.28 + Math.abs(Math.sin(performance.now() / 160)) * 0.3
          : 0;
      const target = Math.min(1, Math.max(measured, fallback));
      smooth += (target - smooth) * 0.32;
      mouthRef.current?.setAttribute("ry", (1.5 + smooth * 5.5).toFixed(2));
      glowRef.current?.setAttribute(
        "opacity",
        (0.5 + smooth * 0.5).toFixed(2),
      );
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [level, speaking]);

  return (
    <svg
      className="chronos-mask"
      viewBox="0 0 120 120"
      role="img"
      aria-label={title ? `Masca CHRONOS, ${title}` : "Masca CHRONOS"}
    >
      <defs>
        <radialGradient id="mask-halo" cx="50%" cy="38%" r="62%">
          <stop offset="0%" stopColor="#3a3427" stopOpacity="0.9" />
          <stop offset="70%" stopColor="#201d16" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#14120e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="mask-stone" x1="0.15" y1="0" x2="0.85" y2="1">
          <stop offset="0%" stopColor="#f0e3c8" />
          <stop offset="42%" stopColor="#d6c3a0" />
          <stop offset="100%" stopColor="#a08a67" />
        </linearGradient>
        <linearGradient id="mask-hair" x1="0" y1="0" x2="0.2" y2="1">
          <stop offset="0%" stopColor="#d9cdb2" />
          <stop offset="60%" stopColor="#b3a07c" />
          <stop offset="100%" stopColor="#8c7a58" />
        </linearGradient>
        <linearGradient id="mask-beard" x1="0.3" y1="0" x2="0.7" y2="1">
          <stop offset="0%" stopColor="#e0d2b2" />
          <stop offset="50%" stopColor="#bda983" />
          <stop offset="100%" stopColor="#7e6c4c" />
        </linearGradient>
        <linearGradient id="mask-robe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5c5343" />
          <stop offset="100%" stopColor="#2e2a22" />
        </linearGradient>
        <radialGradient id="mask-eye" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#ffe2a8" />
          <stop offset="45%" stopColor="#e0a243" />
          <stop offset="100%" stopColor="#8a5518" />
        </radialGradient>
        <filter id="mask-glow" x="-100%" y="-100%" width="300%" height="300%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id="mask-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="1.1" />
        </filter>
      </defs>

      {backdrop ? (
        <>
          <rect width="120" height="120" fill="url(#mask-halo)" />

          {/* cadranul timpului */}
          <g stroke="#d7bc87" strokeOpacity="0.32" strokeWidth="0.9">
            <circle cx="60" cy="52" r="56" fill="none" />
            {Array.from({ length: 12 }, (_, i) => {
              const angle = (i * Math.PI) / 6;
              const round = (value: number) => Number(value.toFixed(2));
              const x1 = round(60 + Math.sin(angle) * 52);
              const y1 = round(52 - Math.cos(angle) * 52);
              const x2 = round(60 + Math.sin(angle) * 56);
              const y2 = round(52 - Math.cos(angle) * 56);
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} />;
            })}
          </g>
        </>
      ) : null}

      {/* umeri si vesmant */}
      <path
        d="M22 120c3-18 16-28 38-28s35 10 38 28Z"
        fill="url(#mask-robe)"
      />
      <g stroke="#8a7d64" strokeOpacity="0.3" strokeWidth="1" fill="none">
        <path d="M34 120c2-12 8-19 16-23" />
        <path d="M86 120c-2-12-8-19-16-23" />
        <path d="M60 96v24" />
      </g>

      {/* gat */}
      <path d="M53 72h14v18H53Z" fill="#b8a583" />
      <path d="M53 80c4 3 10 3 14 0v6c-4 3-10 3-14 0Z" fill="#8e7c5c" fillOpacity="0.6" />

      {/* parul, incadrat pe langa fata */}
      <path
        d="M60 13c18 0 33 14 33 37 0 13-2 24-7 34-3 6-6 10-9 12l-4-15c7-9 10-21 9-31-1-12-9-19-22-19s-21 7-22 19c-1 10 2 22 9 31l-4 15c-3-2-6-6-9-12-5-10-7-21-7-34 0-23 15-37 33-37Z"
        fill="url(#mask-hair)"
        stroke="#7b6a4f"
        strokeWidth="0.8"
      />
      <g stroke="#8e7c5c" strokeOpacity="0.5" strokeWidth="0.9" fill="none">
        <path d="M33 42c-2 12 0 24 5 33" />
        <path d="M87 42c2 12 0 24-5 33" />
        <path d="M39 30c-4 6-6 14-6 22" />
        <path d="M81 30c4 6 6 14 6 22" />
      </g>

      {/* fata */}
      <path
        d="M60 21c14 0 23 11 23 28 0 16-9 29-23 29s-23-13-23-29c0-17 9-28 23-28Z"
        fill="url(#mask-stone)"
        stroke="#6d5f47"
        strokeWidth="0.9"
      />
      {/* lumina din stanga */}
      <path
        d="M47 24c-6 5-9 14-9 25 0 14 6 25 15 28-11 0-16-13-16-28 0-12 4-20 10-25Z"
        fill="#fff6e2"
        fillOpacity="0.35"
      />
      {/* umbra tampla dreapta */}
      <path
        d="M79 30c3 6 4 13 4 19 0 15-8 27-20 29 13-4 18-16 18-29 0-7-1-13-2-19Z"
        fill="#7b6a4f"
        fillOpacity="0.22"
      />

      {/* urechi */}
      <path
        d="M37 49c-4-1-7 2-6 6s4 6 7 5"
        fill="#c9b696"
        stroke="#7b6a4f"
        strokeWidth="0.9"
      />
      <path
        d="M83 49c4-1 7 2 6 6s-4 6-7 5"
        fill="#c9b696"
        stroke="#7b6a4f"
        strokeWidth="0.9"
      />

      {/* frunte cutata */}
      <g stroke="#8a7a60" strokeOpacity="0.55" fill="none" strokeWidth="1">
        <path d="M45 31c9-3 21-3 30 0" />
        <path d="M44 36c10-3 22-3 32 0" />
        <path d="M46 41c8-2 20-2 28 0" />
      </g>

      {/* arcade proeminente */}
      <path
        d="M37 45c7-6 16-6 23-1l-2 4c-6-3-14-3-19 1Z"
        fill="#8b7a5c"
        fillOpacity="0.55"
      />
      <path
        d="M83 45c-7-6-16-6-23-1l2 4c6-3 14-3 19 1Z"
        fill="#8b7a5c"
        fillOpacity="0.55"
      />

      {/* ochi adanci */}
      <path d="M38 51c6-6 15-6 21 0-6 6-15 6-21 0Z" fill="#1e1911" />
      <path d="M61 51c6-6 15-6 21 0-6 6-15 6-21 0Z" fill="#1e1911" />
      <g filter="url(#mask-soft)">
        <path d="M40 49c5-2 10-2 15 0" stroke="#000" strokeWidth="1.4" fill="none" strokeOpacity="0.6" />
        <path d="M65 49c5-2 10-2 15 0" stroke="#000" strokeWidth="1.4" fill="none" strokeOpacity="0.6" />
      </g>
      <g filter="url(#mask-glow)" opacity="0.9">
        <circle cx="48.5" cy="51" r="4.2" fill="url(#mask-eye)" />
        <circle cx="71.5" cy="51" r="4.2" fill="url(#mask-eye)" />
      </g>
      <g ref={glowRef} opacity="0.85">
        <circle cx="48.5" cy="51" r="2.4" fill="url(#mask-eye)" />
        <circle cx="71.5" cy="51" r="2.4" fill="url(#mask-eye)" />
        <circle cx="48" cy="50.2" r="0.8" fill="#fff1d4" />
        <circle cx="71" cy="50.2" r="0.8" fill="#fff1d4" />
      </g>
      <g stroke="#6b5c44" strokeWidth="0.8" strokeOpacity="0.6" fill="none">
        <path d="M36 57l-3 2M36 55l-4-1M84 57l3 2M84 55l4-1" />
      </g>

      {/* nas sculptat */}
      <path
        d="M57 43c-1 10-3 16-6 19 3 3 6 4 9 4s6-1 9-4c-3-3-5-9-6-19"
        fill="#cbb896"
        fillOpacity="0.55"
        stroke="#7f6f55"
        strokeWidth="0.9"
      />
      <path d="M53 62c2 1 4 2 5 2M67 62c-2 1-4 2-5 2" stroke="#5e5240" strokeWidth="1.1" strokeLinecap="round" fill="none" />
      <path d="M56 44c-1 8-2 13-4 16" stroke="#fff5e0" strokeOpacity="0.45" strokeWidth="1" fill="none" />

      {/* obraji scobiti */}
      <path
        d="M43 58c-2 6-1 11 2 15-4-3-6-9-4-15Z"
        fill="#7b6a4f"
        fillOpacity="0.28"
      />
      <path
        d="M77 58c2 6 1 11-2 15 4-3 6-9 4-15Z"
        fill="#7b6a4f"
        fillOpacity="0.28"
      />

      {/* mustata */}
      <path
        d="M60 69c-6 0-12 1-16-2 1 6 8 9 16 8 8 1 15-2 16-8-4 3-10 2-16 2Z"
        fill="url(#mask-hair)"
        stroke="#7b6a4f"
        strokeWidth="0.8"
      />

      {/* barba grea, cu suvite sapate */}
      <path
        d="M41 62c-2 15 2 29 9 38 4 5 7 7 10 7s6-2 10-7c7-9 11-23 9-38-5 8-13 12-19 12s-14-4-19-12Z"
        fill="url(#mask-beard)"
        stroke="#6f5f45"
        strokeWidth="1"
      />
      <path
        d="M45 66c3 6 8 9 15 9s12-3 15-9c-1 9-7 15-15 15s-14-6-15-15Z"
        fill="#6f5f45"
        fillOpacity="0.28"
      />
      <g stroke="#7d6c4e" strokeOpacity="0.55" strokeWidth="0.9" fill="none">
        <path d="M50 72c-2 10-1 19 3 26" />
        <path d="M60 76v25" />
        <path d="M70 72c2 10 1 19-3 26" />
        <path d="M45 70c-1 12 2 22 7 28" />
        <path d="M75 70c1 12-2 22-7 28" />
        <path d="M55 78c-1 8 0 15 1 20" />
        <path d="M65 78c1 8 0 15-1 20" />
      </g>

      {/* gura: se deschide cu vocea */}
      <ellipse
        ref={mouthRef}
        className="chronos-mouth"
        cx="60"
        cy="82"
        rx="6.5"
        ry="1.5"
        fill="#15120d"
      />
    </svg>
  );
}
