"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BucovinaMap } from "@/components/BucovinaMap";
import { ArViewer } from "@/components/ArViewer";
import { ChatPanel } from "@/components/ChatPanel";
import { Scene } from "@/components/Scene";
import { cn } from "@/lib/cn";
import { getChapters, getPoiForSection, type Epoch } from "@/lib/content";
import { findMentionedPoi } from "@/lib/map";
import { createMockRobot } from "@/lib/robot/mock";
import { createWebSocketRobot } from "@/lib/robot/ws";
import { useSpeech } from "@/lib/voice/useSpeech";

type EpochExperienceProps = { epoch: Epoch };

export function EpochExperience({ epoch }: EpochExperienceProps) {
  const chapters = useMemo(() => getChapters(epoch), [epoch]);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [panel, setPanel] = useState<"none" | "info" | "chat">("none");
  const [sectionIndex, setSectionIndex] = useState(0);
  const [mapOpen, setMapOpen] = useState(false);
  const [arOpen, setArOpen] = useState(false);
  const [transcript, setTranscript] = useState<{ text: string; seq: number } | null>(null);
  const [announcement, setAnnouncement] = useState<{ text: string; seq: number } | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [playing, setPlaying] = useState(false);
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const robot = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_ROBOT_WS;
    return url ? createWebSocketRobot(url) : createMockRobot();
  }, []);

  const chapter = chapters.find((item) => item.id === chapterId) ?? chapters[0];
  const focus = epoch.puncte.find((poi) => poi.id === focusId) ?? null;
  const section = chapter.sectiuni[sectionIndex] ?? chapter.sectiuni[0];

  const { supported, listening, speaking, error, start, stop, speak } = useSpeech({
    onTranscript: (text) => setTranscript((prev) => ({ text, seq: (prev?.seq ?? 0) + 1 })),
  });

  const speakIfOn = useCallback(
    (text: string) => {
      if (voiceOn) speak(text);
    },
    [speak, voiceOn],
  );

  const robotOnline = Boolean(process.env.NEXT_PUBLIC_ROBOT_WS);
  const capIndex = chapters.findIndex((item) => item.id === chapter.id);

  const speakSection = useCallback(
    (cap: number, sec: number, text: string, hasActions: boolean) => {
      if (hasActions) {
        robot.send("speak", { id: `${epoch.id}/${cap}/${sec}` });
        if (robotOnline) return;
      }
      speakIfOn(text);
    },
    [epoch.id, robot, robotOnline, speakIfOn],
  );

  const chooseChapter = useCallback(
    (id: string) => {
      setChapterId(id);
      setFocusId(null);
      setSectionIndex(0);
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
    setPanel("chat");
  }, []);

  const stopScene = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current = [];
    robot.send("stop");
    setPlaying(false);
  }, [robot]);

  const playScene = useCallback(() => {
    timersRef.current.forEach((timer) => clearTimeout(timer));
    timersRef.current = [];
    setPlaying(true);

    const STEP_MS = 9000;
    chapter.sectiuni.forEach((item, index) => {
      timersRef.current.push(
        setTimeout(() => {
          setSectionIndex(index);
          setAnnouncement((prev) => ({ text: item.text, seq: (prev?.seq ?? 0) + 1 }));
          speakSection(capIndex, index, item.text, (item.actiuni ?? []).length > 0);
          (item.actiuni ?? []).forEach((action, actionIndex) => {
            timersRef.current.push(
              setTimeout(
                () => robot.send(action.name, action.args),
                1000 + actionIndex * 900,
              ),
            );
          });
        }, index * STEP_MS),
      );
    });

    timersRef.current.push(
      setTimeout(() => setPlaying(false), chapter.sectiuni.length * STEP_MS),
    );
  }, [capIndex, chapter.sectiuni, robot, speakSection]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => clearTimeout(timer));
    };
  }, []);

  const hasActions = chapter.sectiuni.some((item) => (item.actiuni ?? []).length > 0);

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
    speakSection(
      chapters.findIndex((item) => item.id === pick.chapter.id),
      pick.chapter.sectiuni.indexOf(pick.section),
      pick.section.text,
      (pick.section.actiuni ?? []).length > 0,
    );
  }, [chapters, epoch, speakSection]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-ink">
      <Scene chapter={chapter} speaking={speaking} focus={focus} />

      <header className="absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-8">
        <Link
          href="/"
          className="font-display text-base tracking-[0.4em] text-plaster/90 transition-colors hover:text-plaster"
        >
          CHRONOS
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={randomMoment}
            className="min-h-10 rounded-full bg-ochre px-4 text-xs font-medium text-ink transition-colors hover:bg-ochre/85"
          >
            Aleatoriu
          </button>
          <button
            type="button"
            onClick={() => setPanel(panel === "info" ? "none" : "info")}
            aria-expanded={panel === "info"}
            className={cn(
              "min-h-10 rounded-full border px-4 text-xs transition-colors",
              panel === "info"
                ? "border-ochre/70 text-ochre"
                : "border-plaster/15 text-plaster/70 hover:border-ochre/60 hover:text-plaster",
            )}
          >
            Detalii
          </button>
          <button
            type="button"
            onClick={() => setPanel(panel === "chat" ? "none" : "chat")}
            aria-expanded={panel === "chat"}
            className={cn(
              "min-h-10 rounded-full border px-4 text-xs transition-colors",
              panel === "chat"
                ? "border-ochre/70 text-ochre"
                : "border-plaster/15 text-plaster/70 hover:border-ochre/60 hover:text-plaster",
            )}
          >
            Chat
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
          <Link
            href="/robot"
            className="min-h-10 rounded-full border border-plaster/15 px-4 text-xs leading-10 text-plaster/45 transition-colors hover:text-plaster/80"
          >
            Robot
          </Link>
        </div>
        <p className="ml-auto hidden text-[11px] tracking-[0.16em] text-plaster/45 lg:block">
          {epoch.titlu} · {epoch.perioada}
        </p>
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
            className="absolute right-4 top-14 z-[600] min-h-10 rounded-full border border-plaster/20 bg-ink/80 px-4 text-xs text-plaster/80 backdrop-blur-sm hover:text-plaster"
          >
            Închide harta
          </button>
        </div>
      ) : null}

      <aside
        className={cn(
          "fixed z-50 flex flex-col border-plaster/10 bg-ink/97 backdrop-blur-md transition-transform duration-300",
          "inset-x-0 bottom-0 h-[62dvh] rounded-t-2xl border-t",
          "sm:inset-y-0 sm:left-auto sm:right-0 sm:h-full sm:w-[420px] sm:rounded-none sm:rounded-l-2xl sm:border-t-0 sm:border-l",
          panel === "none"
            ? "translate-y-full sm:translate-y-0 sm:translate-x-full"
            : "translate-y-0 sm:translate-x-0",
        )}
        aria-label={panel === "chat" ? "Conversație" : "Detalii"}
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
            {panel === "chat" ? chapter.personaj.nume : "detaliu"}
          </p>
          <button
            type="button"
            onClick={() => setPanel("none")}
            className="min-h-9 text-xs text-plaster/45 transition-colors hover:text-plaster"
          >
            Închide
          </button>
        </div>

        {panel === "info" ? (
          <div className="thin-scroll flex min-h-0 flex-1 flex-col">
            <div className="flex flex-wrap gap-1.5 border-b border-plaster/10 px-4 py-2.5">
              {chapter.sectiuni.map((item, index) => (
                <button
                  key={item.titlu}
                  type="button"
                  onClick={() => setSectionIndex(index)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11px] transition-colors",
                    index === sectionIndex
                      ? "border-ochre/70 text-plaster"
                      : "border-plaster/12 text-plaster/50 hover:text-plaster",
                  )}
                >
                  {item.titlu}
                </button>
              ))}
            </div>

            <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">
              <p className="font-display text-3xl font-light leading-tight text-plaster">
                {section.titlu}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-plaster/75">{section.text}</p>

              <div className="mt-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSectionIndex(Math.max(0, sectionIndex - 1))}
                  disabled={sectionIndex === 0}
                  className="min-h-10 flex-1 rounded-sm border border-plaster/15 text-xs text-plaster/60 transition-colors hover:border-ochre/60 hover:text-plaster disabled:opacity-30"
                >
                  Înapoi
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setSectionIndex(Math.min(chapter.sectiuni.length - 1, sectionIndex + 1))
                  }
                  disabled={sectionIndex === chapter.sectiuni.length - 1}
                  className="min-h-10 flex-1 rounded-sm border border-plaster/15 text-xs text-plaster/60 transition-colors hover:border-ochre/60 hover:text-plaster disabled:opacity-30"
                >
                  Următor
                </button>
              </div>

              {hasActions ? (
                <button
                  type="button"
                  onClick={playing ? stopScene : playScene}
                  className={cn(
                    "mt-2 min-h-11 w-full rounded-sm text-sm font-medium transition-colors",
                    playing
                      ? "border border-ochre/60 text-ochre"
                      : "bg-plaster/10 text-plaster hover:bg-plaster/15",
                  )}
                >
                  {playing ? "Oprește scena" : "Pornește scena cu robotul"}
                </button>
              ) : null}

              <button
                type="button"
                onClick={() => ask(`Spune-mi despre ${section.titlu}.`)}
                className="mt-2 min-h-11 w-full rounded-sm bg-ochre text-sm font-medium text-ink transition-colors hover:bg-ochre/85"
              >
                Întreabă despre {section.titlu}
              </button>

              <p className="mt-5 text-[10px] leading-relaxed text-plaster/30">
                Surse:{" "}
                {chapter.surse.map((source, index) => (
                  <span key={source.url}>
                    {index > 0 ? " · " : null}
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline decoration-ochre/20 underline-offset-2 hover:text-plaster/60"
                    >
                      {source.titlu}
                    </a>
                  </span>
                ))}
              </p>
            </div>
          </div>
        ) : (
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
        )}
      </aside>
    </div>
  );
}
