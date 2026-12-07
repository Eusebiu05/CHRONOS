"use client";

import { cn } from "@/lib/cn";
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
      aria-label={`Scenă: ${titlu}`}
      className="relative h-full min-h-0 w-full overflow-hidden bg-ink"
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={image}
          src={image}
          alt={titlu}
          className="art-image absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_30%,rgba(63,122,196,0.32),transparent_70%)]" />
      )}

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-ink/5"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 shadow-[inset_0_0_140px_rgba(0,0,0,0.75)]"
      />

      <div className="absolute inset-x-0 bottom-0 z-10 px-5 pb-6 pr-[45%] sm:px-10 sm:pb-8">
        <div className="rise max-w-[36rem]">
          <p className="font-display text-[11px] tracking-[0.3em] text-ochre">{an}</p>
          <h1 className="mt-1.5 break-words font-display text-[clamp(1.9rem,4.6vw,3.6rem)] font-light leading-[1.04] text-plaster">
            {titlu}
          </h1>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-plaster/50">
            <span className="text-plaster/75">{chapter.personaj.nume}</span>
            <span>{chapter.personaj.rol}</span>
            {chapter.needsReview ? <span>material neconfirmat</span> : null}
            {speaking ? (
              <span className="flex items-center gap-1.5 text-ochre">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ochre" aria-hidden />
                vorbește
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-[10px] leading-relaxed text-plaster/25">
            {chapter.surse.map((source, index) => (
              <span key={source.url}>
                {index > 0 ? " · " : null}
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    "underline decoration-ochre/20 underline-offset-2 hover:text-plaster/50",
                  )}
                >
                  {source.titlu}
                </a>
              </span>
            ))}
          </p>
        </div>
      </div>
    </section>
  );
}
