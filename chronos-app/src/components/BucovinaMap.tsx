"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import type { Epoch, Poi } from "@/lib/content";
import { MAX_YEAR, MIN_YEAR, poisUpToYear } from "@/lib/map";
import { useOnlineStatus } from "@/lib/useOnlineStatus";

const LeafletMap = dynamic(
  () => import("./LeafletMap").then((mod) => mod.LeafletMap),
  {
    ssr: false,
    loading: () => <div className="h-full w-full bg-voronet" />,
  },
);

type BucovinaMapProps = {
  epoch: Epoch;
  year: number;
  selectedId: string | null;
  onYearChange(year: number): void;
  onSelect(poi: Poi | null): void;
  onAsk(question: string, poi: Poi): void;
};

export function BucovinaMap({ epoch, year, selectedId, onYearChange, onSelect, onAsk }: BucovinaMapProps) {
  const years = useMemo(
    () => epoch.puncte.map((poi) => poi.an),
    [epoch.puncte],
  );
  const minYear = years.length ? Math.min(...years) : MIN_YEAR;
  const maxYear = years.length ? Math.max(...years) : MAX_YEAR;

  const online = useOnlineStatus();
  const [tileUnavailable, setTileUnavailable] = useState(false);

  useEffect(() => {
    const retryMap = () => setTileUnavailable(false);
    window.addEventListener("online", retryMap);
    return () => window.removeEventListener("online", retryMap);
  }, []);

  const visible = useMemo(
    () => poisUpToYear(epoch.puncte, year),
    [epoch.puncte, year],
  );
  const mapBounds = useMemo(() => {
    if (!visible.length) return { minLat: 0, maxLat: 0, minLon: 0, maxLon: 0 };
    return {
      minLat: Math.min(...visible.map((poi) => poi.lat)),
      maxLat: Math.max(...visible.map((poi) => poi.lat)),
      minLon: Math.min(...visible.map((poi) => poi.lon)),
      maxLon: Math.max(...visible.map((poi) => poi.lon)),
    };
  }, [visible]);

  const selected: Poi | null = visible.find((poi) => poi.id === selectedId) ?? null;
  const chapter = selected
    ? (epoch.capitole.find((item) => item.id === selected.capitolId) ?? null)
    : null;
  const section =
    chapter?.sectiuni.find((item) => item.titlu === selected?.sectiune) ?? null;

  return (
    <section
      aria-label="Hartă"
      className="relative h-full min-h-0 overflow-hidden"
    >
      {online && !tileUnavailable ? (
        <LeafletMap
          puncte={visible}
          selectedId={selected?.id ?? null}
          onSelect={(id) => onSelect(epoch.puncte.find((poi) => poi.id === id) ?? null)}
          onTileError={() => setTileUnavailable(true)}
        />
      ) : (
        <div className="offline-map" aria-label="Hartă schematică offline cu reperele Bucovinei">
          <div className="offline-map__grid" />
          <p className="offline-map__note">Hartă schematică · fundalul cartografic nu este disponibil offline</p>
          {visible.map((poi) => {
            const top = mapBounds.maxLat === mapBounds.minLat ? 50 : 14 + (mapBounds.maxLat - poi.lat) / (mapBounds.maxLat - mapBounds.minLat) * 72;
            const left = mapBounds.maxLon === mapBounds.minLon ? 50 : 10 + (poi.lon - mapBounds.minLon) / (mapBounds.maxLon - mapBounds.minLon) * 78;
            return (
              <button
                key={poi.id}
                type="button"
                className={`offline-map__pin${selectedId === poi.id ? " is-active" : ""}`}
                style={{ top: `${top}%`, left: `${left}%` }}
                aria-label={`${poi.titlu}, ${poi.an}`}
                aria-pressed={selectedId === poi.id}
                onClick={() => onSelect(poi)}
              >
                <span aria-hidden="true" />
              </button>
            );
          })}
        </div>
      )}

      <div className="absolute inset-x-0 top-0 z-[500] flex items-center gap-3 border-b border-plaster/10 bg-ink/85 px-5 py-2.5 backdrop-blur-sm">
        <label
          htmlFor="year"
          className="text-[11px] tracking-[0.14em] text-plaster/45"
        >
          anul
        </label>
        <input
          id="year"
          type="range"
          min={minYear}
          max={maxYear}
          step={1}
          value={year}
          onChange={(event) => onYearChange(Number(event.target.value))}
          className="flex-1 accent-ochre"
        />
        <span className="w-12 text-right font-display text-base text-ochre">
          {year}
        </span>
        <span className="text-[11px] text-plaster/40" aria-live="polite">
          {visible.length} locuri
        </span>
      </div>

      {selected && section ? (
        <article className="absolute inset-x-0 bottom-0 z-[500] border-t border-ochre/25 bg-ink/95 px-5 py-4 backdrop-blur-sm">
          <div className="flex gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={selected.imagine}
              alt={selected.titlu}
              className="h-20 w-28 shrink-0 rounded-sm object-cover"
            />
            <div className="min-w-0">
              <p className="font-display text-lg leading-tight text-plaster">
                {selected.titlu}
                <span className="ml-2 text-sm text-ochre">{selected.an}</span>
              </p>
              <p className="mt-1 line-clamp-3 text-sm leading-snug text-plaster/70">
                {section.text}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onAsk(`Spune-mi despre ${selected.titlu}.`, selected)}
            className="mt-3 min-h-11 w-full rounded-sm border border-ochre/40 text-sm text-ochre transition-colors hover:bg-ochre/10"
          >
            Întreabă despre {selected.titlu}
          </button>
        </article>
      ) : null}
    </section>
  );
}
