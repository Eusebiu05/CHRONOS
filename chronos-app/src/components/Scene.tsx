"use client";

import type { Chapter } from "@/lib/content";
import { cn } from "@/lib/cn";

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
      className="gallery-wall flex h-full min-h-0 flex-col overflow-y-auto"
    >
      <div className="flex min-h-0 flex-1 items-center justify-center px-4 pt-4 sm:px-8 sm:pt-8">
        <figure className="art-mat relative h-full max-h-[62vh] w-full overflow-hidden rounded-sm md:max-h-none">
          {image ? (
            chapter.media.type === "video" && !focus ? (
              <video
                key={chapter.media.src}
                src={chapter.media.src}
                poster={chapter.media.poster}
                className="art-image absolute inset-0 h-full w-full object-cover"
                muted
                loop
                playsInline
                autoPlay
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={image}
                src={image}
                alt={titlu}
                className="art-image absolute inset-0 h-full w-full object-cover"
              />
            )
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(80%_60%_at_50%_30%,rgba(63,122,196,0.35),transparent_70%)]" />
          )}

          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/10 to-transparent"
          />

          {speaking ? (
            <span className="absolute right-3 top-3 flex items-center gap-2 rounded-full bg-ink/70 px-3 py-1 text-xs text-ochre backdrop-blur-sm">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-ochre" aria-hidden />
              vorbește
            </span>
          ) : null}
        </figure>
      </div>

      <div className="shrink-0 px-6 pb-6 pt-5 sm:px-10 sm:pb-8">
        <div className="rise">
          <p className="font-display text-xs tracking-[0.32em] text-ochre">{an}</p>
          <h1 className="mt-2 max-w-[22ch] break-words font-display text-[clamp(1.9rem,3.6vw,3.2rem)] font-light leading-[1.06] text-plaster">
            {titlu}
          </h1>

          <div className="mt-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-plaster/10 pt-3">
            <p className="text-sm text-plaster/80">{chapter.personaj.nume}</p>
            <p className="text-xs text-plaster/45">{chapter.personaj.rol}</p>
            {chapter.needsReview ? (
              <p className="text-xs text-plaster/35">material neconfirmat pe surse</p>
            ) : null}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-plaster/35">
            Surse:{" "}
            {chapter.surse.map((source, index) => (
              <span key={source.url}>
                {index > 0 ? " · " : null}
                <a
                  href={source.url}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(
                    "underline decoration-ochre/30 underline-offset-2",
                    "transition-colors hover:text-plaster/60",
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
