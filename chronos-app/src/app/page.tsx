"use client";

import { useCallback, useMemo, useState } from "react";
import { ChapterNav } from "@/components/ChapterNav";
import { ChatPanel } from "@/components/ChatPanel";
import { RobotPanel } from "@/components/RobotPanel";
import { Scene } from "@/components/Scene";
import { cn } from "@/lib/cn";
import { getChapters, getEpoch } from "@/lib/content";
import { createMockRobot } from "@/lib/robot/mock";
import { useSpeech } from "@/lib/voice/useSpeech";

type Tab = "scena" | "chat" | "robot";

export default function Home() {
  const epoch = useMemo(() => getEpoch("bucovina-medievala"), []);
  const chapters = useMemo(() => getChapters(epoch), [epoch]);
  const [activeId, setActiveId] = useState(chapters[0].id);
  const [tab, setTab] = useState<Tab>("scena");
  const [transcript, setTranscript] = useState<{ text: string; seq: number } | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);

  const chapter = chapters.find((item) => item.id === activeId) ?? chapters[0];

  const robot = useMemo(() => createMockRobot(), []);
  const { supported, listening, speaking, error, start, stop, speak } = useSpeech({
    onTranscript: (text) => setTranscript((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 })),
  });

  const handleSelect = useCallback((id: string) => {
    setActiveId(id);
    setTranscript(null);
    setTab("scena");
  }, []);

  const speakIfOn = useCallback(
    (text: string) => {
      if (voiceOn) speak(text);
    },
    [speak, voiceOn],
  );

  return (
    <div className="flex h-dvh flex-col bg-ink">
      <header className="hidden shrink-0 items-baseline justify-between border-b border-ochre/20 px-6 py-3 md:flex">
        <p className="font-display text-xl tracking-[0.18em] text-plaster">CHRONOS</p>
        <p className="text-sm text-plaster/50">
          {epoch.titlu} · {epoch.perioada}
        </p>
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[1.45fr_1fr] md:grid-rows-[minmax(0,1fr)]">
        <div
          className={cn(
            "min-h-0 flex-col",
            tab === "scena" ? "flex" : "hidden md:flex",
            "md:h-full",
          )}
        >
          <div className="min-h-0 flex-1">
            <Scene chapter={chapter} speaking={speaking} />
          </div>
          <div className="shrink-0 md:hidden">
            <ChapterNav chapters={chapters} activeId={chapter.id} onSelect={handleSelect} />
          </div>
        </div>

        <aside
          className={cn(
            "flex min-h-0 flex-col border-ochre/20 md:border-l",
            tab === "scena" && "hidden md:flex",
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

      <nav className="grid shrink-0 grid-cols-3 border-t border-ochre/20 pb-[env(safe-area-inset-bottom)] md:hidden">
        {(["scena", "chat", "robot"] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTab(item)}
            aria-pressed={tab === item}
            className={cn(
              "min-h-12 text-sm transition-colors",
              tab === item ? "bg-ochre/15 text-plaster" : "text-plaster/55",
            )}
          >
            {item === "scena" ? "Scenă" : item === "chat" ? "Conversație" : "Robot"}
          </button>
        ))}
      </nav>
    </div>
  );
}
