"use client";

import { useCallback, useMemo, useState } from "react";
import { BucovinaMap } from "@/components/BucovinaMap";
import { ChapterNav } from "@/components/ChapterNav";
import { ChatPanel } from "@/components/ChatPanel";
import { RobotPanel } from "@/components/RobotPanel";
import { Scene } from "@/components/Scene";
import { cn } from "@/lib/cn";
import { getChapters, getEpoch } from "@/lib/content";
import { findMentionedPoi } from "@/lib/map";
import { createMockRobot } from "@/lib/robot/mock";
import { createWebSocketRobot } from "@/lib/robot/ws";
import { useSpeech } from "@/lib/voice/useSpeech";

type Tab = "scena" | "harta" | "chat" | "robot";

const TABS: { id: Tab; label: string }[] = [
  { id: "scena", label: "Scenă" },
  { id: "harta", label: "Hartă" },
  { id: "chat", label: "Conversație" },
  { id: "robot", label: "Robot" },
];

export default function Home() {
  const epoch = useMemo(() => getEpoch("bucovina-medievala"), []);
  const chapters = useMemo(() => getChapters(epoch), [epoch]);
  const [activeId, setActiveId] = useState(chapters[0].id);
  const [tab, setTab] = useState<Tab>("scena");
  const [transcript, setTranscript] = useState<{ text: string; seq: number } | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [focusId, setFocusId] = useState<string | null>(null);

  const chapter = chapters.find((item) => item.id === activeId) ?? chapters[0];
  const focus = epoch.puncte.find((poi) => poi.id === focusId) ?? null;
  const onMap = tab === "harta";

  const robot = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_ROBOT_WS;
    return url ? createWebSocketRobot(url) : createMockRobot();
  }, []);
  const { supported, listening, speaking, error, start, stop, speak } = useSpeech({
    onTranscript: (text) => setTranscript((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 })),
  });

  const handleSelect = useCallback((id: string) => {
    setActiveId(id);
    setTranscript(null);
    setFocusId(null);
    setTab("scena");
  }, []);

  const handleAnswer = useCallback(
    (text: string) => {
      const poi = findMentionedPoi(text, epoch.puncte);
      setFocusId(poi?.id ?? null);
    },
    [epoch.puncte],
  );

  const handleAsk = useCallback((question: string) => {
    setTranscript((prev) => ({ text: question, seq: (prev?.seq ?? 0) + 1 }));
    setTab("chat");
  }, []);

  const speakIfOn = useCallback(
    (text: string) => {
      if (voiceOn) speak(text);
    },
    [speak, voiceOn],
  );

  return (
    <div className="flex h-dvh flex-col bg-ink">
      <header className="hidden shrink-0 items-center justify-between border-b border-plaster/10 px-8 py-4 md:flex">
        <p className="font-display text-lg tracking-[0.42em] text-plaster">CHRONOS</p>
        <nav aria-label="Vedere" className="flex gap-6">
          {TABS.slice(0, 2).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-pressed={tab === id}
              className={cn(
                "min-h-9 border-b pb-1 text-[13px] transition-colors",
                tab === id
                  ? "border-ochre text-plaster"
                  : "border-transparent text-plaster/45 hover:text-plaster",
              )}
            >
              {label}
            </button>
          ))}
        </nav>
        <p className="text-[11px] tracking-[0.16em] text-plaster/40">
          {epoch.titlu} · {epoch.perioada}
        </p>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[1.45fr_1fr] md:grid-rows-[minmax(0,1fr)]">
        <div
          className={cn(
            "min-h-0 flex-col",
            tab === "scena" || onMap ? "flex" : "hidden md:flex",
            "md:h-full",
          )}
        >
          <div className="min-h-0 flex-1">
            {onMap ? (
              <BucovinaMap epoch={epoch} onAsk={handleAsk} />
            ) : (
              <Scene chapter={chapter} speaking={speaking} focus={focus} />
            )}
          </div>
          {!onMap ? (
            <div className="shrink-0 md:hidden">
              <ChapterNav chapters={chapters} activeId={chapter.id} onSelect={handleSelect} />
            </div>
          ) : null}
        </div>

        <aside
          className={cn(
            "flex min-h-0 flex-col border-plaster/10 md:border-l",
            (tab === "scena" || onMap) && "hidden md:flex",
          )}
        >
          <div className="hidden md:block">
            <ChapterNav chapters={chapters} activeId={chapter.id} onSelect={handleSelect} />
          </div>

          <div className="flex min-h-0 flex-1 flex-col">
            <ChatPanel
              key={chapter.id}
              chapter={chapter}
              onSpeak={speakIfOn}
              transcript={transcript}
              stt={{ supported: supported.stt, listening, error, start, stop }}
              onAnswer={handleAnswer}
              voiceOn={voiceOn}
              onToggleVoice={() => setVoiceOn((value) => !value)}
              className={cn("min-h-0 flex-1", tab === "chat" ? "flex" : "hidden md:flex")}
            />
            <RobotPanel
              robot={robot}
              className={cn("shrink-0", tab === "robot" ? "block" : "hidden md:block")}
            />
          </div>
        </aside>
      </main>

      <nav className="grid shrink-0 grid-cols-4 border-t border-plaster/10 pb-[env(safe-area-inset-bottom)] md:hidden">
        {TABS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-pressed={tab === id}
            className={cn(
              "min-h-12 text-[13px] transition-colors",
              tab === id ? "text-plaster" : "text-plaster/45",
            )}
          >
            <span className={cn("block pt-1", tab === id && "border-b border-ochre")}>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
