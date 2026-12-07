/* eslint-disable @next/next/no-img-element -- Local museum photography uses native image sizing. */
"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { BucovinaMap } from "./BucovinaMap";
import { ArViewer } from "./ArViewer";
import { ChatPanel } from "./ChatPanel";
import { RobotLinkStatus } from "./RobotLinkStatus";
import { getPoiForSection, type Epoch } from "@/lib/content";
import { useReadingProgress } from "@/lib/useReadingProgress";
import { useRobot } from "@/lib/robot/useRobot";
import { useSpeech } from "@/lib/voice/useSpeech";

type View = "story" | "map" | "3d";
type MobileTab = View | "guide";
type CompanionState = "idle" | "listening" | "thinking" | "speaking" | "unavailable";

const STATE_LABEL: Record<CompanionState, string> = {
  idle: "Ghid pregătit",
  listening: "Te ascultă",
  thinking: "Răsfoiește sursele",
  speaking: "Citește răspunsul",
  unavailable: "Vocea nu este disponibilă · poți scrie",
};

export function EpochExperience({ epoch }: { epoch: Epoch }) {
  const [chapterId, setChapterId] = useState(epoch.capitole[0].id);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [view, setView] = useState<View>("story");
  const [mobileTab, setMobileTab] = useState<MobileTab>("story");
  const [tab, setTab] = useState<"info" | "chat">("info");
  const [voiceOn, setVoiceOn] = useState(false);
  const [robotSpeakerOn, setRobotSpeakerOn] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [transcript, setTranscript] = useState<{ text: string; seq: number } | null>(null);
  const robot = useRobot();
  const { completed, toggle } = useReadingProgress();
  const chapter = epoch.capitole.find((item) => item.id === chapterId) ?? epoch.capitole[0];
  const section = chapter.sectiuni[sectionIndex];
  const poi = getPoiForSection(epoch, chapter.id, section.titlu);
  const allFragmentKeys = useMemo(
    () => epoch.capitole.flatMap((item) => item.sectiuni.map((_, index) => `${epoch.id}:${item.id}:${index}`)),
    [epoch],
  );
  const currentFragmentKey = `${epoch.id}:${chapter.id}:${sectionIndex}`;
  const progressCount = allFragmentKeys.filter((key) => completed.has(key)).length;

  const speech = useSpeech({
    onTranscript: (text) => {
      setTab("chat");
      setMobileTab("guide");
      setTranscript((previous) => ({ text, seq: (previous?.seq ?? 0) + 1 }));
    },
  });
  const { speak } = speech;
  const onSpeak = useCallback((text: string) => {
    if (voiceOn && speech.supported.tts) speak(text);
    if (robotSpeakerOn && robot.kind === "physical" && robot.status === "connected") {
      robot.send("speak", { text: text.slice(0, 200) });
    }
  }, [voiceOn, speech.supported.tts, speak, robotSpeakerOn, robot]);
  const narrateFromViewer = useCallback((text: string) => {
    if (speech.supported.tts) {
      setVoiceOn(true);
      speak(text);
    }
    if (robotSpeakerOn && robot.kind === "physical" && robot.status === "connected") {
      robot.send("speak", { text: text.slice(0, 200) });
    }
  }, [speech.supported.tts, speak, robotSpeakerOn, robot]);
  const canNarrate = speech.supported.tts || (robotSpeakerOn && robot.kind === "physical" && robot.status === "connected");

  function chooseChapter(id: string, index = 0) {
    speech.cancel();
    speech.stop();
    setChapterId(id);
    setSectionIndex(index);
    setTranscript(null);
  }
  function selectView(next: View) {
    setView(next);
    setMobileTab(next);
  }
  function ask(text: string, targetChapterId?: string) {
    if (targetChapterId && targetChapterId !== chapterId) chooseChapter(targetChapterId);
    setView("story");
    setMobileTab("guide");
    setTab("chat");
    setTranscript((previous) => ({ text, seq: (previous?.seq ?? 0) + 1 }));
  }
  function randomMoment() {
    const next = epoch.capitole[Math.floor(Math.random() * epoch.capitole.length)];
    chooseChapter(next.id, Math.floor(Math.random() * next.sectiuni.length));
    setView("story");
    setMobileTab("story");
    setTab("info");
  }

  const companionState: CompanionState = speech.listening
    ? "listening"
    : thinking
      ? "thinking"
      : speech.speaking
        ? "speaking"
        : !speech.supported.tts && !speech.supported.stt
          ? "unavailable"
          : "idle";

  return (
    <main className="explorer">
      <header className="explorer-header">
        <Link href="/" className="brand" aria-label="Înapoi la atlasul CHRONOS">
          <span className="brand-mark" aria-hidden="true">C</span> CHRONOS
        </Link>
        <span className="explorer-breadcrumb">Colecția Bucovina <span>/</span> {epoch.titlu}</span>
        <div className="explorer-header__actions">
          <RobotLinkStatus robot={robot} compact />
          <Link className="back-link" href="/">Atlas</Link>
        </div>
      </header>

      <div className="explorer-toolbar">
        <div className="explorer-toolbar__title">
          <p className="eyebrow">ATLAS TEMPORAL · {epoch.perioada}</p>
          <h1 className="toolbar-title">{epoch.titlu}</h1>
        </div>
        <div className="view-tabs" aria-label="Mod de explorare">
          {([ ["story", "Poveste"], ["map", "Hartă"], ["3d", "Spațiu"] ] as const).map(([id, label]) => (
            <button key={id} onClick={() => selectView(id)} aria-pressed={view === id}>{label}</button>
          ))}
        </div>
        <div className="progress-summary" aria-label={`Ai parcurs ${progressCount} din ${allFragmentKeys.length} fragmente`}>
          <div className="progress-summary__text"><span>PROGRESUL TĂU</span><span>{progressCount} / {allFragmentKeys.length}</span></div>
          <div className="progress-track" role="progressbar" aria-label="Fragmente parcurse" aria-valuemin={0} aria-valuemax={allFragmentKeys.length} aria-valuenow={progressCount}>
            <span style={{ width: `${allFragmentKeys.length ? progressCount / allFragmentKeys.length * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      <div className={`explorer-grid explorer-grid--${mobileTab} explorer-grid--view-${view}`}>
        <section className="explorer-stage" aria-label="Explorare vizuală">
          {view === "story" ? (
            <div className="story-art">
              <img key={poi?.imagine ?? chapter.media.src} className="art-image" src={poi?.imagine ?? chapter.media.src} alt={poi?.titlu ?? chapter.titlu} />
              <div className="story-shade" aria-hidden="true" />
              <span className="location-badge">◎ BUCOVINA · {poi?.an ?? chapter.an}</span>
              <button className="surprise-button" onClick={randomMoment}>↝ Surprinde-mă</button>
              <div className="story-caption">
                <p className="eyebrow">CAPITOLUL {String(epoch.capitole.indexOf(chapter) + 1).padStart(2, "0")} / {String(epoch.capitole.length).padStart(2, "0")}</p>
                <h2>{chapter.titlu}</h2>
                <p>{chapter.personaj.rol} · {chapter.personaj.nume}</p>
                <button className="story-read-link" onClick={() => { setTab("info"); setMobileTab("guide"); }}>
                  Citește fragmentul <span aria-hidden="true">↓</span>
                </button>
              </div>
            </div>
          ) : view === "map" ? (
            <BucovinaMap epoch={epoch} onAsk={ask} />
          ) : (
            <ArViewer key={chapter.id} chapterId={chapter.id} chapterTitle={chapter.titlu} onClose={() => selectView("story")} onSpeak={narrateFromViewer} canNarrate={canNarrate} onStopNarration={speech.cancel} sections={chapter.sectiuni} />
          )}
          <nav className="chapter-rail" aria-label="Capitole">
            {epoch.capitole.map((item, index) => (
              <button key={item.id} onClick={() => chooseChapter(item.id)} aria-pressed={chapterId === item.id}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <span>{item.titlu}<small>{item.an}</small></span>
                <span aria-hidden="true">↗</span>
              </button>
            ))}
          </nav>
        </section>

        <aside className="guide-panel" aria-label="Ghidul CHRONOS">
          <div className={`guide-heading companion-state--${companionState}`}>
            <div className="guide-avatar" aria-hidden="true"><span>✦</span></div>
            <div className="guide-heading__copy">
              <span className="guide-heading__eyebrow">CRONICAR DE CĂLĂTORIE</span>
              <h2>{chapter.personaj.nume}</h2>
              <p>{chapter.personaj.rol} · {STATE_LABEL[companionState]}</p>
            </div>
            <span className="companion-indicator" aria-hidden="true" />
            {speech.speaking ? <button className="interrupt-voice" onClick={speech.cancel}>Oprește vocea</button> : null}
          </div>
          <p className="guide-context">
            <span className="guide-context__chapter">ACUM · {chapter.titlu}</span>
            <span>{chapter.personaj.descriere}. Răspunsurile rămân însoțite de transcriere.</span>
          </p>
          <div className="guide-tabs">
            <button onClick={() => setTab("info")} aria-pressed={tab === "info"}>Povestea locului</button>
            <button onClick={() => { setTab("chat"); setMobileTab("guide"); }} aria-pressed={tab === "chat"}>Întreabă ghidul</button>
          </div>
          <div className={tab === "info" ? "story-details" : "hidden"}>
            <div className="section-select">
              <label htmlFor="section">ALEGE FRAGMENTUL</label>
              <select id="section" value={sectionIndex} onChange={(event) => { speech.cancel(); setSectionIndex(Number(event.target.value)); }}>
                {chapter.sectiuni.map((item, index) => <option value={index} key={item.titlu}>{item.titlu}</option>)}
              </select>
            </div>
            <p className="eyebrow">FRAGMENT {sectionIndex + 1} DIN {chapter.sectiuni.length}</p>
            <h2>{section.titlu}</h2>
            <p className="section-body">{section.text}</p>
            <div className="section-actions">
              <button className="listen-button" disabled={!speech.supported.tts} onClick={() => speech.speaking ? speech.cancel() : speech.speak(section.text)}>
                {speech.speaking ? "■ Oprește lectura" : "▷ Ascultă povestea"}
              </button>
              <button className="mark-read" aria-pressed={completed.has(currentFragmentKey)} onClick={() => toggle(currentFragmentKey)}>
                {completed.has(currentFragmentKey) ? "✓ Fragment parcurs" : "Marchează ca parcurs"}
              </button>
            </div>
            {speech.error ? <p className="speech-error" role="status">{speech.error}</p> : null}
            <div className="section-pagination">
              <button disabled={sectionIndex === 0} onClick={() => { speech.cancel(); setSectionIndex((index) => index - 1); }}>← Înapoi</button>
              <span>{sectionIndex + 1} / {chapter.sectiuni.length}</span>
              <button disabled={sectionIndex === chapter.sectiuni.length - 1} onClick={() => { speech.cancel(); setSectionIndex((index) => index + 1); }}>Următorul →</button>
            </div>
            <button className="ask-section" onClick={() => ask(`Spune-mi despre ${section.titlu}.`)}>Hai să vorbim despre acest loc <span>↗</span></button>
            <details className="sources">
              <summary>Surse și context istoric</summary>
              {chapter.needsReview ? <p>Text demonstrativ, în curs de verificare editorială.</p> : null}
              {chapter.surse.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.titlu} ↗</a>)}
            </details>
          </div>
          <div className={tab === "chat" ? "chat-container" : "hidden"}>
            <p className="chat-note">Cronicarul caută în sursele capitolului. Dacă serviciul conversațional nu răspunde, îți oferă un rezumat local.</p>
            <div className="speaker-output">
              <span>Redare pe robot fizic</span>
              <button type="button" disabled={robot.kind !== "physical" || robot.status !== "connected"} aria-pressed={robotSpeakerOn} onClick={() => setRobotSpeakerOn((value) => !value)}>
                {robot.kind === "physical" && robot.status === "connected" ? robotSpeakerOn ? "Voce activă" : "Trimite răspunsurile" : "Robot fizic indisponibil"}
              </button>
            </div>
            <ChatPanel key={chapter.id} chapter={chapter} onSpeak={onSpeak} onBusyChange={setThinking} transcript={transcript} stt={{ supported: speech.supported.stt, listening: speech.listening, error: speech.error, start: speech.start, stop: speech.stop }} voiceOn={voiceOn} onToggleVoice={() => { speech.cancel(); setVoiceOn((value) => !value); }} className="min-h-0 flex-1" />
          </div>
        </aside>
      </div>

      <footer className="explorer-footer">
        <span>CHRONOS / PATRIMONIU VIU</span>
        <span>Progresul se păstrează pe acest dispozitiv.</span>
        <a href="/media/CREDITS.md" target="_blank" rel="noreferrer">Credite imagini ↗</a>
      </footer>

      <nav className="mobile-experience-nav" aria-label="Navigare experiență">
        {([ ["story", "Poveste", "◉"], ["map", "Hartă", "⌖"], ["3d", "Spațiu", "◇"], ["guide", "Ghid", "✦"] ] as const).map(([id, label, icon]) => (
          <button key={id} type="button" aria-pressed={mobileTab === id} onClick={() => {
            if (id === "guide") setTab("chat");
            else setView(id);
            setMobileTab(id);
          }}>
            <span aria-hidden="true">{icon}</span><small>{label}</small>
          </button>
        ))}
      </nav>
    </main>
  );
}
