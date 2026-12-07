"use client";

import type { Chapter } from "@/lib/content";

type SceneProps = {
  chapter: Chapter;
  speaking: boolean;
  focus?: { titlu: string; an: number; imagine: string } | null;
};

export function Scene({ chapter, speaking, focus }: SceneProps) {
  const image = focus?.imagine || chapter.media.src;
  const titlu = focus?.titlu ?? chapter.titlu;
  const an = focus ? String(focus.an) : chapter.an;

  return (
    <section
      className="scene-field relative flex h-full min-h-0 flex-col justify-end overflow-hidden"
      aria-label={`Scenă: ${titlu}`}
    >
      {image ? (
        chapter.media.type === "video" && !focus ? (
          <video
            src={chapter.media.src}
            poster={chapter.media.poster}
            className="absolute inset-0 h-full w-full object-cover"
            muted
            loop
            playsInline
            autoPlay
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={titlu}
            className="absolute inset-0 h-full w-full object-cover"
          />
        )
      ) : null}

      {image ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/45 to-ink/10"
        />
      ) : null}

      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-[8%] h-[68%] w-[64%] -translate-x-1/2 rounded-t-full border border-ochre/40"
        style={{ boxShadow: "inset 0 0 90px rgba(196,145,59,0.08)" }}
      />

      <div className="relative z-10 rise px-6 pb-8 pt-16 sm:px-12 sm:pb-12">
        <p className="font-display text-sm tracking-[0.2em] text-ochre">{an}</p>
        <h1 className="mt-3 max-w-[20ch] break-words font-display text-[clamp(2.1rem,4.2vw,3.9rem)] font-light leading-[1.05] text-plaster">
          {titlu}
        </h1>

        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ochre/30 pt-4">
          <div>
            <p className="font-display text-lg text-plaster">{chapter.personaj.nume}</p>
            <p className="text-sm text-plaster/60">{chapter.personaj.rol}</p>
          </div>
          {speaking ? (
            <span className="flex items-center gap-2 text-sm text-ochre">
              <span className="h-2 w-2 animate-pulse rounded-full bg-ochre" aria-hidden />
              vorbește
            </span>
          ) : null}
          {chapter.needsReview ? (
            <span className="text-xs text-plaster/50">material neconfirmat pe surse</span>
          ) : null}
        </div>

        <p className="mt-3 text-xs leading-relaxed text-plaster/40">
          Surse:{" "}
          {chapter.surse.map((source, index) => (
            <span key={source.url}>
              {index > 0 ? " · " : null}
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-ochre/40 underline-offset-2 hover:text-plaster/70"
              >
                {source.titlu}
              </a>
            </span>
          ))}
        </p>
      </div>
    </section>
  );
}
