"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { BucovinaMap } from "@/components/BucovinaMap";
import { ArViewer } from "@/components/ArViewer";
import { ChatPanel } from "@/components/ChatPanel";
import { Scene } from "@/components/Scene";
import { cn } from "@/lib/cn";
import { getChapters, getPoiForSection, type Epoch } from "@/lib/content";
import { findMentionedPoi } from "@/lib/map";
import { useSpeech } from "@/lib/voice/useSpeech";

type EpochExperienceProps = { epoch: Epoch };

export function EpochExperience({ epoch }: EpochExperienceProps) {
  const chapters = useMemo(() => getChapters(epoch), [epoch]);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [arOpen, setArOpen] = useState(false);
  const [transcript, setTranscript] = useState<{ text: string; seq: number } | null>(null);
  const [announcement, setAnnouncement] = useState<{ text: string; seq: number } | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);

  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0];
  const focus = epoch.puncte.find((poi) => poi.id === focusId) ?? null;

  const { supported, listening, speaking, error, start, stop, speak } = useSpeech({
    onTranscript: (text) => setTranscript((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 })),
  });

  const speakIfOn = useCallback(
    (text: string) => {
      if (voiceOn) speak(text);
    },
    [speak, voiceOn],
  );

  const chooseChapter = useCallback(
    (id: string) => {
      setChapterId(id);
      setFocusId(null);
      const item = chapters.find((chapterItem) => chapterItem.id === id);
      const opening = item?.replici[0];
      if (opening) {
        setAnnouncement((prev) => ({ text: opening, seq: (prev?.seq ?? 0) + 1 }));
        speakIfOn(opening);
      }
    },
    [chapters, speakIfOn],
  );

  const handleAnswer = useCallback(
    (text: string) => {
      const poi = findMentionedPoi(text, epoch.puncte);
      setFocusId(poi?.id ?? null);
    },
    [epoch.puncte],
  );

  const ask = useCallback((question: string) => {
    setTranscript((prev) => ({ text: question, seq: (prev?.seq ?? 0) + 1 }));
    setChatOpen(true);
  }, []);

  const randomMoment = useCallback(() => {
    const pool = epoch.capitole.flatMap((item) =>
      item.sectiuni.map((section) => ({ chapter: item, section })),
    );
    if (pool.length === 0) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    setChapterId(pick.chapter.id);
    const poi = getPoiForSection(epoch, pick.chapter.id, pick.section.titlu);
    setFocusId(poi?.id ?? null);
    setAnnouncement((prev) => ({ text: pick.section.text, seq: (prev?.seq ?? 0) + 1 }));
    speakIfOn(pick.section.text);
  }, [epoch, speakIfOn]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink">
      <Scene chapter={chapter} speaking={speaking} focus={focus} />

      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 py-3 sm:px-8">
        <Link
          href="/"
          className="font-display text-base tracking-[0.4em] text-plaster/90 transition-colors hover:text-plaster"
        >
          CHRONOS
        </Link>
        <p className="hidden text-[11px] tracking-[0.16em] text-plaster/45 sm:block">
          {epoch.titlu} · {epoch.perioada}
        </p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={randomMoment}
            className="min-h-10 rounded-full border border-plaster/15 px-4 text-xs text-plaster/70 transition-colors hover:border-ochre/60 hover:text-plaster"
          >
            Aleatoriu
          </button>
          <button
            type="button"
            onClick={() => setMapOpen(true)}
            className="min-h-10 rounded-full border border-plaster/15 px-4 text-xs text-plaster/70 transition-colors hover:border-ochre/60 hover:text-plaster"
          >
            Hartă
          </button>
          <button
            type="button"
            onClick={() => setArOpen(true)}
            className="min-h-10 rounded-full border border-plaster/15 px-4 text-xs text-plaster/70 transition-colors hover:border-ochre/60 hover:text-plaster"
          >
            AR
          </button>
          <button
            type="button"
            onClick={() => setChatOpen((value) => !value)}
            aria-expanded={chatOpen}
            className={cn(
              "min-h-10 rounded-full border px-4 text-xs transition-colors",
              chatOpen
                ? "border-ochre/70 text-ochre"
                : "border-plaster/15 text-plaster/70 hover:border-ochre/60 hover:text-plaster",
            )}
          >
            Chat
          </button>
          <Link
            href="/robot"
            className="min-h-10 rounded-full border border-plaster/15 px-4 text-xs leading-10 text-plaster/45 transition-colors hover:text-plaster/80"
          >
            Robot
          </Link>
        </div>
      </header>

      <div className="absolute bottom-5 right-4 z-20 flex max-w-[44%] flex-wrap justify-end gap-1.5 sm:right-8">
        {chapters.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => chooseChapter(item.id)}
            className={cn(
              "shrink-0 rounded-full border px-3 py-1.5 text-[11px] transition-colors",
              item.id === chapter.id
                ? "border-ochre/70 text-plaster"
                : "border-plaster/12 text-plaster/50 hover:text-plaster",
            )}
          >
            {item.titlu}
          </button>
        ))}
      </div>

      {chapterId === null ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-ink/80 px-5 backdrop-blur-sm">
          <div className="w-full max-w-xl">
            <p className="font-display text-[11px] tracking-[0.3em] text-ochre">
              {epoch.perioada}
            </p>
            <h2 className="mt-2 font-display text-3xl font-light text-plaster sm:text-4xl">
              Alege un capitol
            </h2>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {chapters.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => chooseChapter(item.id)}
                  className="group rounded-sm border border-plaster/12 px-4 py-3 text-left transition-colors hover:border-ochre/60 hover:bg-plaster/5"
                >
                  <p className="font-display text-[11px] tracking-[0.18em] text-ochre/80">
                    {item.an}
                  </p>
                  <p className="mt-1 text-sm text-plaster">{item.titlu}</p>
                  <p className="mt-1 text-xs text-plaster/45">{item.personaj.nume}</p>
                </button>
              ))}
              <button
                type="button"
                onClick={randomMoment}
                className="rounded-sm border border-dashed border-plaster/20 px-4 py-3 text-left text-sm text-plaster/60 transition-colors hover:border-ochre/60 hover:text-plaster sm:col-span-2"
              >
                Nu știu — alege tu un moment la întâmplare
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {arOpen ? <ArViewer onClose={() => setArOpen(false)} /> : null}

      {mapOpen ? (
        <div className="absolute inset-0 z-40 bg-ink">
          <BucovinaMap epoch={epoch} onAsk={ask} />
          <button
            type="button"
            onClick={() => setMapOpen(false)}
            className="absolute right-4 top-4 z-[600] min-h-10 rounded-full border border-plaster/20 bg-ink/80 px-4 text-xs text-plaster/80 backdrop-blur-sm hover:text-plaster"
          >
            Închide harta
          </button>
        </div>
      ) : null}

      <aside
        className={cn(
          "fixed z-50 flex flex-col border-plaster/10 bg-ink/97 backdrop-blur-md transition-transform duration-300",
          "inset-x-0 bottom-0 h-[58dvh] border-t",
          "sm:inset-y-0 sm:left-auto sm:right-0 sm:h-full sm:w-[420px] sm:border-t-0 sm:border-l",
          chatOpen
            ? "translate-y-0 sm:translate-x-0"
            : "translate-y-full sm:translate-y-0 sm:translate-x-full",
        )}
        aria-label="Conversație"
      >
        <div className="flex items-center justify-between border-b border-plaster/10 px-4 py-2">
          <button
            type="button"
            onClick={() => setChapterId(null)}
            className="text-xs text-plaster/45 transition-colors hover:text-plaster"
          >
            Capitole
          </button>
          <p className="font-display text-[11px] tracking-[0.2em] text-plaster/50">
            {chapter.personaj.nume}
          </p>
          <button
            type="button"
            onClick={() => setChatOpen(false)}
            className="min-h-9 text-xs text-plaster/45 transition-colors hover:text-plaster"
          >
            Închide
          </button>
        </div>
        <ChatPanel
          key={chapter.id}
          chapter={chapter}
          onSpeak={speakIfOn}
          transcript={transcript}
          onAnswer={handleAnswer}
          announcement={announcement}
          stt={{ supported: supported.stt, listening, error, start, stop }}
          voiceOn={voiceOn}
          onToggleVoice={() => setVoiceOn((value) => !value)}
          className="min-h-0 flex-1"
        />
      </aside>
    </div>
  );
}
