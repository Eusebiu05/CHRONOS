"use client";

import { useMemo, useState } from "react";
import type { Epoch, Poi } from "@/lib/content";
import { cn } from "@/lib/cn";

type BucovinaMapProps = { epoch: Epoch; onAsk(question: string): void };

export function BucovinaMap({ epoch, onAsk }: BucovinaMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(epoch.puncte[0]?.id ?? null);

  const positions = useMemo(() => {
    const lats = epoch.puncte.map((poi) => poi.lat);
    const lons = epoch.puncte.map((poi) => poi.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const spanLat = maxLat - minLat || 1;
    const spanLon = maxLon - minLon || 1;

    return new Map<string, { x: number; y: number }>(
      epoch.puncte.map((poi) => [
        poi.id,
        {
          x: 16 + ((poi.lon - minLon) / spanLon) * 68,
          y: 16 + ((maxLat - poi.lat) / spanLat) * 54,
        },
      ]),
    );
  }, [epoch.puncte]);

  const selected: Poi | null = epoch.puncte.find((poi) => poi.id === selectedId) ?? null;
  const chapter = selected
    ? epoch.capitole.find((item) => item.id === selected.capitolId) ?? null
    : null;
  const section = chapter?.sectiuni.find((item) => item.titlu === selected?.sectiune) ?? null;

  return (
    <section aria-label="Hartă" className="relative flex h-full min-h-0 flex-col">
      <div className="scene-field relative min-h-0 flex-1 overflow-hidden">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(240,231,214,0.4) 1px, transparent 1px), linear-gradient(to bottom, rgba(240,231,214,0.4) 1px, transparent 1px)",
            backgroundSize: "10% 10%",
          }}
        />

        {epoch.puncte.map((poi) => {
          const position = positions.get(poi.id);
          if (!position) return null;
          const active = poi.id === selectedId;
          return (
            <button
              key={poi.id}
              type="button"
              onClick={() => setSelectedId(poi.id)}
              aria-pressed={active}
              aria-label={poi.titlu}
              style={{ left: `${position.x}%`, top: `${position.y}%` }}
              className="group absolute -translate-x-1/2 -translate-y-1/2 focus:outline-none"
            >
              <span
                className={cn(
                  "block h-4 w-4 rounded-full border-2 transition-colors",
                  active
                    ? "border-ochre bg-ochre"
                    : "border-ochre/60 bg-ink group-hover:border-ochre group-focus-visible:border-ochre",
                )}
              />
              <span
                className={cn(
                  "mt-1 block -translate-x-1/2 whitespace-nowrap pl-1/2 text-xs transition-colors",
                  active ? "text-plaster" : "text-plaster/60 group-hover:text-plaster",
                )}
              >
                {poi.titlu}
              </span>
            </button>
          );
        })}
      </div>

      {selected && section ? (
        <article className="absolute inset-x-0 bottom-0 border-t border-ochre/30 bg-ink/95 px-4 py-3 backdrop-blur-sm">
          <div className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selected.imagine}
              alt={selected.titlu}
              className="h-20 w-28 shrink-0 rounded-sm object-cover"
            />
            <div className="min-w-0">
              <p className="font-display text-lg leading-tight text-plaster">{selected.titlu}</p>
              <p className="mt-1 line-clamp-3 text-sm leading-snug text-plaster/70">
                {section.text}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAsk(`Spune-mi despre ${selected.titlu}.`)}
            className="mt-3 min-h-11 w-full rounded-sm bg-ochre/15 text-sm text-ochre transition-colors hover:bg-ochre/25"
          >
            Întreabă despre {selected.titlu}
          </button>
        </article>
      ) : null}
    </section>
  );
}
