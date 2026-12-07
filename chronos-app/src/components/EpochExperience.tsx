/* eslint-disable @next/next/no-img-element -- Local museum photography uses native image sizing. */
"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { BucovinaMap } from "./BucovinaMap";
import { ArViewer } from "./ArViewer";
import { ChatPanel } from "./ChatPanel";
import { ChronosMask } from "./ChronosMask";
import { getPoiForSection, type Epoch } from "@/lib/content";
import { createBridgeRobot } from "@/lib/robot/bridge";
import { createMockRobot } from "@/lib/robot/mock";
import { useSpeech } from "@/lib/voice/useSpeech";

export function EpochExperience({ epoch }: { epoch: Epoch }) {
  const [chapterId, setChapterId] = useState(epoch.capitole[0].id);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [view, setView] = useState<"story" | "map" | "3d">("story");
  const [tab, setTab] = useState<"info" | "chat">("info");
  const [voiceOn, setVoiceOn] = useState(true);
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
  const speech = useSpeech({
    onTranscript: (text) => {
      setTab("chat");
      setTranscript((p) => ({ text, seq: (p?.seq ?? 0) + 1 }));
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

  const playSection = useCallback(() => {
    if (robotOnline) {
      void sayThroughRobot(section.text);
      (section.actiuni ?? []).forEach((action, index) => {
        setTimeout(() => robot.send(action.name, action.args), 1500 + index * 900);
      });
      return;
    }
    speech.speak(section.text);
  }, [robot, robotOnline, sayThroughRobot, section, speech]);
  function chooseChapter(id: string, index = 0) {
    speech.cancel();
    speech.stop();
    setChapterId(id);
    setSectionIndex(index);
    setTranscript(null);
  }
  function ask(text: string, targetChapterId?: string) {
    if (targetChapterId && targetChapterId !== chapterId)
      chooseChapter(targetChapterId);
    setView("story");
    setTab("chat");
    setTranscript((p) => ({ text, seq: (p?.seq ?? 0) + 1 }));
  }
  function randomMoment() {
    const c = epoch.capitole[Math.floor(Math.random() * epoch.capitole.length)];
    chooseChapter(c.id, Math.floor(Math.random() * c.sectiuni.length));
    setView("story");
    setTab("info");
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
                key={poi?.imagine ?? chapter.media.src}
                className="art-image"
                src={poi?.imagine ?? chapter.media.src}
                alt={poi?.titlu ?? chapter.titlu}
              />
              <div className="story-shade" />
              <span className="location-badge">
                ◎ BUCOVINA · {poi?.an ?? chapter.an}
              </span>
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
            </div>
          ) : view === "map" ? (
            <BucovinaMap epoch={epoch} onAsk={ask} />
          ) : (
            <ArViewer onClose={() => setView("story")} />
          )}
          <div className="chapter-rail" aria-label="Capitole">
            {epoch.capitole.map((c, i) => (
              <button
                key={c.id}
                onClick={() => chooseChapter(c.id)}
                aria-pressed={chapterId === c.id}
              >
                <span>0{i + 1}</span>
                <span>
                  {c.titlu}
                  <small>{c.an}</small>
                </span>
                <span>↗</span>
              </button>
            ))}
          </div>
        </section>
        <aside className="guide-panel">
          <div className="guide-heading">
            <div className="guide-avatar">
              <ChronosMask
                level={speech.levelRef}
                speaking={speech.speaking}
                title={chapter.titlu}
              />
            </div>
            <div>
              <h2>Ghidul tău CHRONOS</h2>
              <p>Descoperă povestea din spatele locului</p>
            </div>
            <span className="status-dot" />
          </div>
          <div className="guide-tabs">
            <button
              onClick={() => setTab("info")}
              aria-pressed={tab === "info"}
            >
              Povestea locului
            </button>
            <button
              onClick={() => setTab("chat")}
              aria-pressed={tab === "chat"}
            >
              Întreabă ghidul
            </button>
          </div>
          <div className={tab === "info" ? "story-details" : "hidden"}>
            <div className="section-select">
              <label htmlFor="section">EXPLOREAZĂ CAPITOLUL</label>
              <select
                id="section"
                value={sectionIndex}
                onChange={(e) => {
                  speech.cancel();
                  setSectionIndex(Number(e.target.value));
                }}
              >
                {chapter.sectiuni.map((s, i) => (
                  <option value={i} key={s.titlu}>
                    {s.titlu}
                  </option>
                ))}
              </select>
            </div>
            <p className="eyebrow">
              FRAGMENT {sectionIndex + 1} DIN {chapter.sectiuni.length}
            </p>
            <h2>{section.titlu}</h2>
            <p className="section-body">{section.text}</p>
            <button
              className="listen-button"
              disabled={!speech.supported.tts && !robotOnline}
              onClick={playSection}
            >
              {speech.speaking ? "■ Oprește lectura" : "▷ Ascultă povestea"}
            </button>
            <div className="section-pagination">
              <button
                disabled={sectionIndex === 0}
                onClick={() => {
                  speech.cancel();
                  setSectionIndex((i) => i - 1);
                }}
              >
                ← Înapoi
              </button>
              <span>
                {sectionIndex + 1} / {chapter.sectiuni.length}
              </span>
              <button
                disabled={sectionIndex === chapter.sectiuni.length - 1}
                onClick={() => {
                  speech.cancel();
                  setSectionIndex((i) => i + 1);
                }}
              >
                Următorul →
              </button>
            </div>
            <button
              className="ask-section"
              onClick={() => ask(`Spune-mi despre ${section.titlu}.`)}
            >
              Hai să vorbim despre acest loc <span>↗</span>
            </button>
            <details className="sources">
              <summary>Surse și context istoric</summary>
              {chapter.needsReview && (
                <p>Text demonstrativ, în curs de verificare editorială.</p>
              )}
              {chapter.surse.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="noreferrer">
                  {s.titlu} ↗
                </a>
              ))}
            </details>
          </div>
          <div className={tab === "chat" ? "chat-container" : "hidden"}>
            <p className="chat-note">
              Răspunsuri din documentația capitolului. Fără un model AI
              conectat, ghidul selectează fragmente relevante.
            </p>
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
              onToggleVoice={() => {
                speech.cancel();
                setVoiceOn((v) => !v);
              }}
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
