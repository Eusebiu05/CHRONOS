"use client";

import Link from "next/link";
import { RobotPanel } from "@/components/RobotPanel";
import { useRobot } from "@/lib/robot/useRobot";

export default function RobotPage() {
  const robot = useRobot();

  return (
    <main className="gallery-wall min-h-dvh px-5 py-6 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Link href="/" className="text-xs text-plaster/45 hover:text-plaster">
            Înapoi
          </Link>
          <p className="font-display text-base tracking-[0.4em] text-plaster">CHRONOS</p>
          <span className="text-[11px] text-plaster/30">control</span>
        </div>

        <h1 className="mt-8 font-display text-3xl font-light text-plaster">Mișcare robot</h1>
        <Link href="/robot/ai" className="mt-3 inline-flex min-h-11 items-center border-b border-ochre/35 text-sm text-ochre hover:border-ochre">
          Control AI prin USB Serial →
        </Link>
        <p className="mt-1 text-xs text-plaster/45">
          {robot.kind === "simulator"
            ? "Simulator local: comenzile nu ajung la motoare și nu produc telemetrie fizică."
            : "Robot fizic prin WebSocket: comanda este trimisă doar când legătura este confirmată."}
        </p>

        <div className="mt-6 rounded-sm border border-plaster/12 bg-ink-soft/60">
          <RobotPanel robot={robot} />
        </div>
      </div>
    </main>
  );
}
