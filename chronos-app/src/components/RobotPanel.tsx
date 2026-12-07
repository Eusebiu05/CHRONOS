"use client";

import { useEffect, useRef, useState } from "react";
import type { RobotClient } from "@/lib/robot/client";
import { cn } from "@/lib/cn";

type LogEntry = { direction: "→" | "←"; text: string };

type RobotPanelProps = { robot: RobotClient; className?: string };

const DIRS = [
  { dir: "fwd", label: "înainte", glyph: "↑", cell: "col-start-2 row-start-1" },
  { dir: "left", label: "stânga", glyph: "←", cell: "col-start-1 row-start-2" },
  { dir: "right", label: "dreapta", glyph: "→", cell: "col-start-3 row-start-2" },
  { dir: "back", label: "înapoi", glyph: "↓", cell: "col-start-2 row-start-3" },
] as const;

export function RobotPanel({ robot, className }: RobotPanelProps) {
  const [speed, setSpeed] = useState(200);
  const [phrase, setPhrase] = useState("");
  const [log, setLog] = useState<LogEntry[]>([]);
  const [open, setOpen] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    return robot.onEvent((event) => {
      setLog((prev) => [...prev, { direction: "←" as const, text: JSON.stringify(event) }].slice(-20));
    });
  }, [robot]);

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [log, open]);

  const send = (name: Parameters<RobotClient["send"]>[0], args?: Record<string, unknown>) => {
    robot.send(name, args);
    setLog((prev) =>
      [...prev, { direction: "→" as const, text: JSON.stringify({ name, args: args ?? {} }) }].slice(-20),
    );
  };

  return (
    <section className={cn("border-t border-ochre/20", className)} aria-label="Control robot">
      <div className="flex items-center justify-between px-4 py-2">
        <h2 className="font-display text-sm text-plaster/70">Robot CHRONOS</h2>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          className="min-h-11 text-sm text-ochre underline-offset-4 hover:underline"
        >
          {open ? "Ascunde consola" : "Consolă robot"}
        </button>
      </div>

      <div className="flex flex-wrap items-start gap-4 px-4 pb-4">
        <div className="grid grid-cols-3 grid-rows-3 gap-1">
          {DIRS.map(({ dir, label, glyph, cell }) => (
            <button
              key={dir}
              type="button"
              aria-label={label}
              onClick={() => send("move", { dir, speed, ms: 400 })}
              className={cn(
                "h-11 w-11 rounded-sm border border-ochre/30 text-plaster/80 transition-colors hover:border-ochre hover:text-plaster",
                cell,
              )}
            >
              {glyph}
            </button>
          ))}
          <button
            type="button"
            onClick={() => send("stop")}
            className="col-start-2 row-start-2 h-11 w-11 rounded-sm bg-oxblood/80 text-xs text-plaster transition-colors hover:bg-oxblood"
          >
            stop
          </button>
        </div>

        <div className="flex min-w-[10rem] flex-1 flex-col gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => send("spin", { deg: -90, speed })}
              className="min-h-11 flex-1 rounded-sm border border-ochre/30 text-sm text-plaster/80 hover:border-ochre hover:text-plaster"
            >
              −90°
            </button>
            <button
              type="button"
              onClick={() => send("spin", { deg: 90, speed })}
              className="min-h-11 flex-1 rounded-sm border border-ochre/30 text-sm text-plaster/80 hover:border-ochre hover:text-plaster"
            >
              +90°
            </button>
            <button
              type="button"
              onClick={() => send("spin", { deg: 360, speed })}
              className="min-h-11 flex-1 rounded-sm border border-ochre/30 text-sm text-plaster/80 hover:border-ochre hover:text-plaster"
            >
              360°
            </button>
          </div>

          <label className="block text-xs text-plaster/60">
            viteză {speed}
            <input
              type="range"
              min={0}
              max={255}
              value={speed}
              onChange={(event) => setSpeed(Number(event.target.value))}
              onPointerUp={() => send("setSpeed", { value: speed })}
              onKeyUp={() => send("setSpeed", { value: speed })}
              className="mt-1 block w-full accent-ochre"
            />
          </label>

          <form
            className="flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!phrase.trim()) return;
              send("speak", { text: phrase.trim() });
              setPhrase("");
            }}
          >
            <input
              value={phrase}
              onChange={(event) => setPhrase(event.target.value)}
              placeholder="Ce să spună robotul"
              maxLength={200}
              className="min-h-11 flex-1 rounded-sm border border-ochre/25 bg-plaster/5 px-3 text-sm text-plaster placeholder:text-plaster/35 focus:border-ochre focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-11 rounded-sm border border-ochre/40 px-3 text-sm text-plaster/80 hover:border-ochre hover:text-plaster"
            >
              Vorbește
            </button>
          </form>
        </div>
      </div>

      {open ? (
        <pre
          ref={logRef}
          className="thin-scroll mx-4 mb-4 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-sm border border-ochre/15 bg-ink/60 p-3 text-xs leading-relaxed text-plaster/70"
        >
          {log.length ? log.map((entry) => `${entry.direction} ${entry.text}`).join("\n") : "nimic încă"}
        </pre>
      ) : null}
    </section>
  );
}
