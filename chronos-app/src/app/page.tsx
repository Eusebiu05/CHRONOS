import Link from "next/link";
import { getEpochList } from "@/lib/content";

export default function Home() {
  const epochs = getEpochList();

  return (
    <main className="relative min-h-dvh overflow-hidden bg-ink px-5 py-8 sm:px-10">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_0%,rgba(63,122,196,0.16),transparent_70%)]"
      />

      <div className="relative mx-auto flex h-full max-w-4xl flex-col">
        <p className="font-display text-base tracking-[0.42em] text-plaster">CHRONOS</p>
        <p className="mt-1 text-[11px] tracking-[0.16em] text-plaster/40">
          companion pentru patrimoniul cultural
        </p>

        <h1 className="mt-12 max-w-[24ch] font-display text-[clamp(2.2rem,5vw,3.6rem)] font-light leading-[1.04] text-plaster">
          Alege epoca pe care vrei s-o asculți
        </h1>

        <ul className="mt-8 grid gap-2 sm:grid-cols-2">
          {epochs.map((epoch) => (
            <li key={epoch.id}>
              <Link
                href={`/epoch/${epoch.id}`}
                className="group block rounded-xl border border-plaster/12 px-6 py-5 transition-colors hover:border-ochre/60 hover:bg-plaster/5"
              >
                <p className="font-display text-[11px] tracking-[0.24em] text-ochre/80">
                  {epoch.perioada}
                </p>
                <p className="mt-1 font-display text-xl text-plaster">{epoch.titlu}</p>
                <p className="mt-2 text-xs text-plaster/45">
                  {epoch.capitole} capitole · {epoch.locuri} locuri pe hartă
                </p>
              </Link>
            </li>
          ))}

          <li className="sm:col-span-2">
            <div className="rounded-sm border border-dashed border-plaster/15 px-5 py-4 text-xs text-plaster/35">
              Următoarele epoci intră în aceeași structură: fiecare capitol are documentație,
              surse, imagini și puncte pe hartă.
            </div>
          </li>
        </ul>

        <div className="mt-auto flex items-center justify-between pt-10">
          <p className="text-[11px] text-plaster/30">25h@USV 2026 · patrimoniu cultural</p>
          <Link href="/robot" className="text-[11px] text-plaster/40 hover:text-plaster/70">
            Control robot
          </Link>
        </div>
      </div>
    </main>
  );
}
