"use client";

import Link from "next/link";
import { useMemo } from "react";
import { RobotPanel } from "@/components/RobotPanel";
import { createMockRobot } from "@/lib/robot/mock";
import { createWebSocketRobot } from "@/lib/robot/ws";

export default function RobotPage() {
  const robot = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_ROBOT_WS;
    return url ? createWebSocketRobot(url) : createMockRobot();
  }, []);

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
        <p className="mt-1 text-xs text-plaster/45">
          Comenzi trimise către ESP. Aplicația de patrimoniu rulează separat, în altă pagină.
        </p>

        <div className="mt-6 rounded-sm border border-plaster/12 bg-ink-soft/60">
          <RobotPanel robot={robot} />
        </div>
      </div>
    </main>
  );
}
