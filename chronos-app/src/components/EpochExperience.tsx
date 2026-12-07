/* eslint-disable @next/next/no-img-element -- Local museum photography uses native image sizing. */
"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState } from "react";
import { BucovinaMap } from "./BucovinaMap";
import { ArViewer } from "./ArViewer";
import { ChatPanel } from "./ChatPanel";
import { ChronosMask } from "./ChronosMask";
import { getPoiForSection, type Epoch, type Poi } from "@/lib/content";
import { createBridgeRobot } from "@/lib/robot/bridge";
import { createMockRobot } from "@/lib/robot/mock";
import { useSpeech } from "@/lib/voice/useSpeech";

export function EpochExperience({ epoch }: { epoch: Epoch }) {
  const [chapterId, setChapterId] = useState(epoch.capitole[0].id);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [view, setView] = useState<"story" | "map" | "3d">("story");
  const [voiceOn] = useState(true);
  const [answerPoi, setAnswerPoi] = useState<Poi | null>(null);
  const endResolver = useRef<(() => void) | null>(null);
  const autoRef = useRef(false);
  const [transcript, setTranscript] = useState<{
    text: string;
    seq: number;
  } | null>(null);
  const robot = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_ROBOT_WS;
    return url ? createBridgeRobot() : createMockRobot();
  }, []);
  const robotOnline = Boolean(process.env.NEXT_PUBLIC_ROBOT_WS);
  const chapter =
    epoch.capitole.find((c) => c.id === chapterId) ?? epoch.capitole[0];
  const section = chapter.sectiuni[sectionIndex];
  const poi = getPoiForSection(epoch, chapter.id, section.titlu);
  // fotografia din spatele lui Chronos: locul din ultimul raspuns, altfel locul fragmentului
  const stagePoi = answerPoi ?? poi;
  const speech = useSpeech({
    onTranscript: (text) => {
      setTranscript((p) => ({ text, seq: (p?.seq ?? 0) + 1 }));
    },
    onEnd: () => {
      const resolve = endResolver.current;
      endResolver.current = null;
      resolve?.();
    },
  });
  const { speak } = speech;
  const sayThroughRobot = useCallback(async (text: string) => {
    try {
      await fetch("/api/robot/say", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
    } catch {
      // fara voce daca puntea seriala nu raspunde; textul ramane pe ecran
    }
  }, []);

  const onSpeak = useCallback(
    (text: string) => {
      if (robotOnline) {
        void sayThroughRobot(text);
        return;
      }
      if (voiceOn) speak(text);
    },
    [robotOnline, sayThroughRobot, voiceOn, speak],
  );

  const speakSection = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        endResolver.current = resolve;
        speech.speak(text);
      }),
    [speech],
  );

  // Povestea curge singura: fiecare fragment isi schimba imaginea in fundal.
  const playSection = useCallback(async () => {
    if (autoRef.current || speech.speaking) {
      autoRef.current = false;
      speech.cancel();
      return;
    }
    if (robotOnline) {
      void sayThroughRobot(chapter.sectiuni.map((s) => s.text).join(" "));
      const actions = chapter.sectiuni.flatMap((s) => s.actiuni ?? []);
      actions.forEach((action, index) => {
        setTimeout(() => robot.send(action.name, action.args), 1500 + index * 900);
      });
      return;
    }
    autoRef.current = true;
    for (let i = sectionIndex; i < chapter.sectiuni.length; i += 1) {
      if (!autoRef.current) break;
      setSectionIndex(i);
      setAnswerPoi(null);
      await speakSection(chapter.sectiuni[i].text);
    }
    autoRef.current = false;
  }, [
    chapter,
    robot,
    robotOnline,
    sayThroughRobot,
    sectionIndex,
    speech,
    speakSection,
  ]);
  function chooseChapter(id: string, index = 0) {
    speech.cancel();
    speech.stop();
    setChapterId(id);
    setSectionIndex(index);
    setAnswerPoi(null);
    setTranscript(null);
  }
  function ask(text: string, targetChapterId?: string) {
    if (targetChapterId && targetChapterId !== chapterId)
      chooseChapter(targetChapterId);
    setView("story");
    setTranscript((p) => ({ text, seq: (p?.seq ?? 0) + 1 }));
  }
  function randomMoment() {
    const c = epoch.capitole[Math.floor(Math.random() * epoch.capitole.length)];
    chooseChapter(c.id, Math.floor(Math.random() * c.sectiuni.length));
    setView("story");
  }
  return (
    <main className="explorer">
      <header className="explorer-header">
        <Link href="/" className="brand">
          <span className="brand-mark">C</span> CHRONOS
        </Link>
        <span className="explorer-breadcrumb">
          Colecția Bucovina <span>/</span> {epoch.titlu}
        </span>
        <Link className="back-link" href="/">
          ← Toate epocile
        </Link>
      </header>
      <div className="explorer-toolbar">
        <div>
          <p className="eyebrow">CĂLĂTORIA TA ÎN TIMP</p>
          <p className="toolbar-title">
            {epoch.titlu} <span>{epoch.perioada}</span>
          </p>
        </div>
        <div className="view-tabs" aria-label="Mod de explorare">
          {(
            [
              ["story", "Poveste"],
              ["map", "Hartă"],
              ["3d", "Obiect 3D"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setView(id)}
              aria-pressed={view === id}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="explorer-grid">
        <section className="explorer-stage" aria-label="Explorare vizuală">
          {view === "story" ? (
            <div className="story-art">
              <img
                key={stagePoi?.imagine ?? chapter.media.src}
                className="art-image"
                src={stagePoi?.imagine ?? chapter.media.src}
                alt={stagePoi?.titlu ?? chapter.titlu}
              />
              <div className="story-shade" />
              <span className="location-badge">
                ◎ BUCOVINA · {stagePoi?.an ?? chapter.an}
              </span>
              <div className="art-caption">
                <strong>{stagePoi?.titlu ?? chapter.titlu}</strong>
                <span>{section.titlu}</span>
              </div>
              <button className="surprise-button" onClick={randomMoment}>
                ↝ Surprinde-mă
              </button>
              <div className="story-caption">
                <p className="eyebrow">
                  CAPITOLUL{" "}
                  {String(epoch.capitole.indexOf(chapter) + 1).padStart(2, "0")}{" "}
                  / {String(epoch.capitole.length).padStart(2, "0")}
                </p>
                <h1>{chapter.titlu}</h1>
                <p>
                  {chapter.personaj.rol} · {chapter.personaj.nume}
                </p>
              </div>
              <div className="chronos-stage">
                <span className="chronos-hint">
                  {speech.speaking ? "■ Oprește" : "▷ Ascultă povestea"}
                </span>
                <button
                  type="button"
                  className="chronos-voice"
                  onClick={() => void playSection()}
                  aria-label={
                    speech.speaking
                      ? "Oprește lectura"
                      : "Ascultă povestea acestui fragment"
                  }
                >
                  <ChronosMask
                    level={speech.levelRef}
                    speaking={speech.speaking}
                    title={chapter.titlu}
                    backdrop={false}
                  />
                </button>
              </div>
            </div>
          ) : view === "map" ? (
            <BucovinaMap epoch={epoch} onAsk={ask} />
          ) : (
            <ArViewer onClose={() => setView("story")} />
          )}
        </section>
        <aside className="guide-panel">
          <div className="chat-container">
            <ChatPanel
              key={chapter.id}
              chapter={chapter}
              onSpeak={onSpeak}
              transcript={transcript}
              stt={{
                supported: speech.supported.stt,
                listening: speech.listening,
                error: speech.error,
                start: speech.start,
                stop: speech.stop,
              }}
              voiceOn={voiceOn}
              pois={epoch.puncte}
              onPoi={setAnswerPoi}
              className="min-h-0 flex-1"
            />
          </div>
        </aside>
      </div>
      <footer className="explorer-footer">
        <span>CHRONOS / PATRIMONIU VIU</span>
        <span>Explorează în ritmul tău.</span>
        <a href="/media/CREDITS.md" target="_blank" rel="noreferrer">
          Credite imagini ↗
        </a>
      </footer>
    </main>
  );
}
