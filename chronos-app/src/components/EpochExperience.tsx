/* eslint-disable @next/next/no-img-element -- Local museum photography uses native image sizing. */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BucovinaMap } from "./BucovinaMap";
import { ArViewer } from "./ArViewer";
import { ChatPanel } from "./ChatPanel";
import { ChronosMask } from "./ChronosMask";
import { getPoiForSection, type Epoch, type SectionImage } from "@/lib/content";
import { createBridgeRobot } from "@/lib/robot/bridge";
import { createMockRobot } from "@/lib/robot/mock";
import { useSpeech } from "@/lib/voice/useSpeech";
import { splitInTwo } from "@/lib/text";

type Scene = SectionImage & { an?: number };

// intrebari pe care juriul le poate pune dupa povestire
const JURY_QUESTIONS = [
  "De ce nu a căzut cetatea?",
  "Cine a fost Mehmed al II-lea?",
  "Cât a ținut asediul?",
  "Ce a făcut Ștefan după înfrângere?",
  "Ce s-a întâmplat cu oastea otomană?",
  "De ce e importantă Cetatea de Scaun?",
];

export function EpochExperience({ epoch }: { epoch: Epoch }) {
  const [chapterId, setChapterId] = useState(epoch.capitole[0].id);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [view, setView] = useState<"story" | "map" | "3d">("story");
  const [voiceOn] = useState(true);
  const [scene, setScene] = useState<Scene | null>(null);
  const [liveImage, setLiveImage] = useState<SectionImage | null>(null);
  const [reveal, setReveal] = useState(1);
  const [storyLog, setStoryLog] = useState<{ titlu: string; text: string }[]>(
    () => {
      const first = epoch.capitole[0]?.sectiuni[0];
      return first ? [{ titlu: first.titlu, text: first.text }] : [];
    },
  );
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const revealTimer = useRef(0);
  const [announcement, setAnnouncement] = useState<{
    text: string;
    seq: number;
  } | null>(null);
  const endResolver = useRef<(() => void) | null>(null);
  const autoRef = useRef(false);
  const beatRef = useRef(0);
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
  const sectionImage = section.imagini?.[0];
  // imaginea urmeaza ce explica Chronos: locul din ultimul raspuns, apoi fragmentul
  const stageImage =
    liveImage?.src ??
    scene?.src ??
    sectionImage?.src ??
    poi?.imagine ??
    chapter.media.src;
  const stageTitle =
    liveImage?.titlu ??
    scene?.titlu ??
    sectionImage?.titlu ??
    poi?.titlu ??
    chapter.titlu;
  const stageYear = section.imagineNota ?? section.imagineAn ?? scene?.an ?? poi?.an ?? chapter.an;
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

  // Inima: reimprospateaza beat-ul cat timp povestea ruleaza, ca watchdog-ul
  // de pe C5 sa nu opreasca robotul in timpul unei secțiuni lungi.
  useEffect(() => {
    if (!robotOnline) return;
    const id = setInterval(() => {
      if (autoRef.current) robot.send("beat", { index: beatRef.current });
    }, 4000);
    return () => clearInterval(id);
  }, [robotOnline, robot]);

  // Vocea fiecarei secvente se pregateste din timp, ca pornirea sa fie instant.
  useEffect(() => {
    let cancelled = false;
    const texts = chapter.sectiuni.map((item) => item.text);
    void (async () => {
      for (const text of texts) {
        if (cancelled) return;
        try {
          await fetch("/api/voice", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ text }),
          });
        } catch {
          return;
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chapter]);
  const onSpeak = useCallback(
    (text: string) => {
      // ESP32-C5 nu are difuzor: vocea rămâne pe laptop, robotul doar se mișcă.
      if (voiceOn) speak(text);
    },
    [voiceOn, speak],
  );

  const speakSection = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        endResolver.current = resolve;
        speech.speak(text);
      }),
    [speech],
  );

  // textul din chat se scrie in ritmul vocii
  const startReveal = useCallback(
    (start: number, span: number) => {
      if (revealTimer.current) window.clearInterval(revealTimer.current);
      setReveal(start);
      revealTimer.current = window.setInterval(() => {
        // mic avans: vocea e putin inaintea textului, ca sa nu ramana in urma
        const progress = Math.min(1, speech.progressRef.current * 1.08);
        setReveal(start + progress * span);
      }, 120);
    },
    [speech],
  );

  const stopReveal = useCallback(() => {
    if (revealTimer.current) {
      window.clearInterval(revealTimer.current);
      revealTimer.current = 0;
    }
    setReveal(1);
  }, []);

  // Povestea curge singura: fiecare fragment isi schimba imaginea in fundal.
  const playFrom = useCallback(
    async (startIndex: number) => {
      autoRef.current = true;
      for (let i = startIndex; i < chapter.sectiuni.length; i += 1) {
        if (!autoRef.current) break;
        const current = chapter.sectiuni[i];
        setSectionIndex(i);
        beatRef.current = i;
        if (robotOnline) robot.send("beat", { index: i });
        setScene(null);
        // fiecare fragment ramane in chat, nu se sterge cand incepe urmatorul
        setStoryLog((prev) =>
          prev.some((item) => item.titlu === current.titlu)
            ? prev
            : [...prev, { titlu: current.titlu, text: current.text }],
        );
        const imagini = current.imagini ?? [];
        // doua imagini: prima jumatate de paragraf, apoi a doua
        const parts: [string, string] =
          imagini.length > 1 ? splitInTwo(current.text) : [current.text, ""];
        let consumed = 0;
        for (let p = 0; p < parts.length; p += 1) {
          const part = parts[p];
          if (!part) continue;
          setLiveImage(imagini[p] ?? imagini[0] ?? null);
          startReveal(
            consumed / current.text.length,
            part.length / current.text.length,
          );
          await speakSection(part);
          consumed += part.length + 1;
          if (!autoRef.current) break;
        }
        stopReveal();
      }
      setLiveImage(null);
      stopReveal();
      autoRef.current = false;
      beatRef.current = 255;
      if (robotOnline) robot.send("beat", { index: 255 });
      // gata povestea: il pofteste la intrebari, ca sa nu ramana mut
      setAnnouncement({
        text: "Aici se termină povestea asediului. Dacă mai ai întrebări despre cetate, despre oștire sau despre Ștefan, întreabă-mă.",
        seq: Date.now(),
      });
      setSuggestions(JURY_QUESTIONS);
      void speech.speak(
        "Aici se termină povestea asediului. Dacă mai ai întrebări, întreabă-mă.",
      );
    },
    [chapter, robot, robotOnline, speech, speakSection, startReveal, stopReveal],
  );

  const playSection = useCallback(async () => {
    if (autoRef.current || speech.speaking) {
      autoRef.current = false;
      speech.cancel();
      stopReveal();
      return;
    }
    await playFrom(sectionIndex);
  }, [playFrom, sectionIndex, speech, stopReveal]);
  function chooseChapter(id: string, index = 0) {
    speech.cancel();
    speech.stop();
    beatRef.current = 255;
    if (robotOnline) robot.send("beat", { index: 255 });
    setChapterId(id);
    setSectionIndex(index);
    setScene(null);
    setLiveImage(null);
    setTranscript(null);
  }
  function ask(text: string, targetChapterId?: string) {
    if (targetChapterId && targetChapterId !== chapterId)
      chooseChapter(targetChapterId);
    setView("story");
    setTranscript((p) => ({ text, seq: (p?.seq ?? 0) + 1 }));
  }
  function startStory() {
    // porneste povestea de la capat
    speech.cancel();
    speech.stop();
    autoRef.current = false;
    setSectionIndex(0);
    setScene(null);
    setLiveImage(null);
    setReveal(1);
    setSuggestions([]);
    setView("story");
    void playFrom(0);
  }
  return (
    <main className="explorer">
      <header className="explorer-header">
        <button
          type="button"
          className="brand"
          onClick={startStory}
          aria-label="Pornește povestea de la început"
        >
          <span className="brand-mark">C</span> CHRONOS
        </button>
        <span className="explorer-breadcrumb">
          Asediul Sucevei <span>·</span> 1476
        </span>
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
                key={stageImage}
                className="art-image"
                src={stageImage}
                alt={stageTitle}
              />
              <div className="story-shade" />
              <div className="story-caption">
                <h1>{stageTitle}</h1>
                <p>{stageYear}</p>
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
              onScene={setScene}
              announcement={announcement}
              onSurprise={startStory}
              stories={storyLog}
              reveal={reveal}
              revealFor={section.titlu}
              suggestions={suggestions}
              onSuggestUsed={() => setSuggestions([])}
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
