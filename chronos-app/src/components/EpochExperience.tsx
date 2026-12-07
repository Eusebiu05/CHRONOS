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

export function EpochExperience({ epoch }: { epoch: Epoch }) {
  const [chapterId, setChapterId] = useState(epoch.capitole[0].id);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [view, setView] = useState<"story" | "map" | "3d">("story");
  const [voiceOn] = useState(true);
  const [scene, setScene] = useState<Scene | null>(null);
  const [liveImage, setLiveImage] = useState<SectionImage | null>(null);
  const [announcement, setAnnouncement] = useState<{
    text: string;
    seq: number;
  } | null>(null);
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
  const playFrom = useCallback(
    async (startIndex: number) => {
      if (robotOnline) {
        void sayThroughRobot(chapter.sectiuni.map((s) => s.text).join(" "));
        const actions = chapter.sectiuni.flatMap((s) => s.actiuni ?? []);
        actions.forEach((action, index) => {
          setTimeout(() => robot.send(action.name, action.args), 1500 + index * 900);
        });
        return;
      }
      autoRef.current = true;
      for (let i = startIndex; i < chapter.sectiuni.length; i += 1) {
        if (!autoRef.current) break;
        const current = chapter.sectiuni[i];
        setSectionIndex(i);
        setScene(null);
        const imagini = current.imagini ?? [];
        // doua imagini: prima jumatate de paragraf, apoi a doua
        const [first, second] =
          imagini.length > 1 ? splitInTwo(current.text) : [current.text, ""];
        setLiveImage(imagini[0] ?? null);
        await speakSection(first);
        if (!autoRef.current) break;
        if (second) {
          setLiveImage(imagini[1] ?? imagini[0] ?? null);
          await speakSection(second);
        }
      }
      setLiveImage(null);
      autoRef.current = false;
      // gata povestea: il pofteste la intrebari, ca sa nu ramana mut
      setAnnouncement({
        text: "Aici se termină povestea asediului. Dacă mai ai întrebări despre cetate, despre oștire sau despre Ștefan, întreabă-mă.",
        seq: Date.now(),
      });
      void speech.speak(
        "Aici se termină povestea asediului. Dacă mai ai întrebări, întreabă-mă.",
      );
    },
    [chapter, robot, robotOnline, sayThroughRobot, speech, speakSection],
  );

  const playSection = useCallback(async () => {
    if (autoRef.current || speech.speaking) {
      autoRef.current = false;
      speech.cancel();
      return;
    }
    await playFrom(sectionIndex);
  }, [playFrom, sectionIndex, speech]);
  function chooseChapter(id: string, index = 0) {
    speech.cancel();
    speech.stop();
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
  function randomMoment() {
    // alege un fragment si porneste povestea de acolo
    speech.cancel();
    speech.stop();
    autoRef.current = false;
    const next = Math.floor(Math.random() * chapter.sectiuni.length);
    setChapterId(chapterId);
    setSectionIndex(next);
    setScene(null);
    setLiveImage(null);
    setView("story");
    void playFrom(next);
  }
  return (
    <main className="explorer">
      <header className="explorer-header">
        <span className="brand">
          <span className="brand-mark">C</span> CHRONOS
        </span>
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
              onSurprise={randomMoment}
              story={{ titlu: section.titlu, text: section.text }}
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
