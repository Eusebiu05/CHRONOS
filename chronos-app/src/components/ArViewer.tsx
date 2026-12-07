"use client";

import { useEffect, useMemo, useRef, useState, type ElementType } from "react";
import type { Section } from "@/lib/content";

const ModelViewer = "model-viewer" as unknown as ElementType;

type ViewerElement = HTMLElement & {
  canActivateAR?: boolean;
  loaded?: boolean;
  activateAR?: () => void;
};

type ModelAsset = {
  id: string;
  title: string;
  src: string;
  credit: string;
  description: string;
};

const MODEL_CATALOG: ModelAsset[] = [
  {
    id: "voronet-study",
    title: "Studiu de mănăstire cu textură Voroneț",
    src: "/models/manastire.glb",
    credit: "Model generat local de echipa CHRONOS; pereți și acoperiș, textură Voroneț.",
    description: "Un studiu vizual realizat de echipă. Nu este o reconstrucție documentată a unei mănăstiri anume.",
  },
  {
    id: "church-study",
    title: "Studiu generic de biserică",
    src: "/models/biserica.glb",
    credit: "CreativeTrio, Poly Pizza · CC0 1.0.",
    description: "Model generic de biserică, folosit ca obiect demonstrativ; nu reprezintă un monument local identificat.",
  },
];

type ArViewerProps = {
  chapterId: string;
  chapterTitle: string;
  sections: Section[];
  onClose(): void;
  onSpeak(text: string): void;
  canNarrate: boolean;
  onStopNarration(): void;
};

export function ArViewer({ chapterId, chapterTitle, sections, onClose, onSpeak, canNarrate, onStopNarration }: ArViewerProps) {
  const defaultModelId = chapterId === "manastirile-pictate" ? "voronet-study" : "";
  const [modelId, setModelId] = useState(defaultModelId);
  const [loaded, setLoaded] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [arSupported, setArSupported] = useState(false);
  const [arMessage, setArMessage] = useState("");
  const [zoom, setZoom] = useState(45);
  const [selectedSection, setSelectedSection] = useState(0);
  const viewerRef = useRef<ViewerElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const asset = useMemo(() => MODEL_CATALOG.find((model) => model.id === modelId) ?? null, [modelId]);
  const associated = chapterId === "manastirile-pictate" && modelId === "voronet-study";

  useEffect(() => {
    if (!asset) return;
    let active = true;
    let node: ViewerElement | null = null;
    const loadedHandler = () => {
      if (!active || !node) return;
      setLoaded(true);
      setLoadingProgress(1);
      setLoadError(false);
      setArSupported(Boolean(node.canActivateAR));
    };
    const errorHandler = () => { if (active) { setLoadError(true); setLoaded(false); setArSupported(false); } };
    const progressHandler = (event: Event) => {
      const progress = (event as CustomEvent<{ totalProgress?: number }>).detail?.totalProgress;
      if (active && typeof progress === "number") setLoadingProgress(progress);
    };
    const arHandler = (event: Event) => {
      const status = (event as CustomEvent<{ status?: string }>).detail?.status;
      if (status === "failed") setArMessage("Nu s-a putut porni plasarea AR. Rămâi în vizualizarea 3D.");
      if (status === "session-started" || status === "object-placed") setArMessage("Sesiunea AR este activă.");
    };
    void import("@google/model-viewer").then(() => {
      if (!active) return;
      node = viewerRef.current;
      if (!node) return;
      node.addEventListener("load", loadedHandler);
      node.addEventListener("error", errorHandler);
      node.addEventListener("progress", progressHandler);
      node.addEventListener("ar-status", arHandler);
      if (node.loaded) loadedHandler();
    }).catch(() => { if (active) setLoadError(true); });
    return () => {
      active = false;
      if (node) {
        node.removeEventListener("load", loadedHandler);
        node.removeEventListener("error", errorHandler);
        node.removeEventListener("progress", progressHandler);
        node.removeEventListener("ar-status", arHandler);
      }
    };
  }, [asset]);

  async function toggleFullscreen() {
    const frame = frameRef.current;
    if (!frame) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frame.requestFullscreen();
    } catch { setArMessage("Ecranul complet nu este disponibil în acest browser."); }
  }

  function resetView() {
    const viewer = viewerRef.current;
    viewer?.removeAttribute("camera-orbit");
    viewer?.removeAttribute("camera-target");
    setZoom(45);
    viewer?.setAttribute("field-of-view", "45deg");
  }

  function changeZoom(value: number) {
    setZoom(value);
    viewerRef.current?.setAttribute("field-of-view", `${value}deg`);
  }

  const section = sections[selectedSection];

  return (
    <div ref={frameRef} className="spatial-viewer">
      <section className="spatial-stage" aria-label="Model tridimensional">
        <div className="spatial-stage__frame">
          {asset && !loaded && !loadError ? (
            <div className="spatial-loading" role="status">
              <span>{loadingProgress > 0 ? `Se încarcă modelul · ${Math.round(loadingProgress * 100)}%` : "Pregătește vizualizarea 3D…"}</span>
              <span className="spatial-loading__track"><span style={{ width: `${Math.round(loadingProgress * 100)}%` }} /></span>
            </div>
          ) : null}
          {asset && loadError ? (
            <div className="spatial-error" role="alert">
              <h3>Modelul nu s-a încărcat</h3>
              <p>Poți reveni la poveste și folosi fotografiile locale. Verifică dacă acest fișier este disponibil offline.</p>
              <button type="button" onClick={() => { setLoadError(false); setLoaded(false); setLoadingProgress(0); }}>Încearcă din nou</button>
            </div>
          ) : asset ? (
            <ModelViewer
              ref={viewerRef}
              key={asset.id}
              src={asset.src}
              alt={asset.description}
              loading="lazy"
              reveal="auto"
              ar
              ar-modes="webxr scene-viewer quick-look"
              ar-scale="auto"
              camera-controls
              touch-action="pan-y"
              interaction-prompt="none"
              shadow-intensity="0.7"
              exposure="1.05"
              field-of-view={`${zoom}deg`}
              style={{ width: "100%", height: "100%", background: "#101b2c" }}
            />
          ) : (
            <div className="spatial-empty" role="status">
              <span aria-hidden="true">◇</span>
              <h3>Alege un model pentru această privire.</h3>
              <p>Catalogul include studiile locale existente, prezentate separat de monumentele documentate.</p>
            </div>
          )}
        </div>

        <header className="spatial-viewer__header">
          <div className="spatial-viewer__heading">
            <p className="spatial-viewer__eyebrow">PRIVIRE ÎN SPAȚIU · {chapterTitle}</p>
            <h2>{asset?.title ?? "Catalog de modele"}</h2>
          </div>
          <div className="spatial-viewer__selection">
            <label htmlFor="model-catalog">MODEL</label>
            <select id="model-catalog" value={modelId} onChange={(event) => {
              setModelId(event.target.value);
              setLoaded(false);
              setLoadingProgress(0);
              setLoadError(false);
              setArSupported(false);
              setArMessage("");
            }}>
              <option value="">Alege un model demonstrativ</option>
              {MODEL_CATALOG.map((model) => <option value={model.id} key={model.id}>{model.title}</option>)}
            </select>
            {asset ? <span className={associated ? "spatial-viewer__association is-related" : "spatial-viewer__association"}>
              {associated ? `Studiu vizual pentru „${chapterTitle}”` : "Fără asociere documentară cu acest capitol"}
            </span> : null}
          </div>
          <button type="button" className="spatial-viewer__close" onClick={onClose}>Înapoi la poveste</button>
        </header>

        {asset ? (
          <>
            <p className="spatial-stage__caption">{asset.description}</p>
            <div className="spatial-stage__toolbar" aria-label="Controale de perspectivă">
              <div className="spatial-controls">
                <label htmlFor="model-zoom">CÂMP VIZUAL <span>{zoom}°</span></label>
                <input id="model-zoom" type="range" min={20} max={75} value={zoom} disabled={!loaded} onChange={(event) => changeZoom(Number(event.target.value))} />
                <button type="button" onClick={resetView} disabled={!loaded}>Resetează</button>
                <button type="button" onClick={() => void toggleFullscreen()} disabled={!loaded}>Ecran complet</button>
                <button type="button" className="spatial-ar" disabled={!loaded || !arSupported} onClick={() => { setArMessage(""); viewerRef.current?.activateAR?.(); }}>
                  AR
                </button>
              </div>
              <span className="spatial-ar__support" role="status" aria-live="polite">
                {loaded ? arSupported ? "AR este raportat ca disponibil pe acest dispozitiv." : "AR nu este disponibil aici · modelul 3D rămâne activ." : "Compatibilitatea AR se verifică după încărcarea modelului."}
              </span>
            </div>
          </>
        ) : null}
      </section>

      <details className="spatial-details">
        <summary><span>ÎNSEMNĂRI</span><strong>{section?.titlu ?? chapterTitle}</strong><span>Context, credite și lectură</span></summary>
        <div className="spatial-details__content">
          {asset ? (
            <section className="spatial-details__model" aria-label="Despre modelul 3D">
              <p className="spatial-viewer__eyebrow">DESPRE MODEL</p>
              <p>{asset.description}</p>
              <p>{asset.credit}</p>
              <p>Nu sunt documentate hotspoturi pentru acest fișier. Rotește modelul prin tragere și apropie cu gestul de zoom.</p>
              {arMessage ? <p role="status">{arMessage}</p> : null}
            </section>
          ) : null}
          <section className="spatial-details__chapter" aria-label="Contextul locului">
            <p className="spatial-viewer__eyebrow">DIN ÎNSEMNĂRILE CAPITOLULUI</p>
          <label className="sr-only" htmlFor="spatial-section">Alege un fragment</label>
          <select id="spatial-section" value={selectedSection} onChange={(event) => setSelectedSection(Number(event.target.value))}>
            {sections.map((item, index) => <option key={item.titlu} value={index}>{item.titlu}</option>)}
          </select>
          <div className="spatial-narration__actions">
            <button type="button" disabled={!section || !canNarrate} onClick={() => section && onSpeak(section.text)}>Ascultă fragmentul</button>
            <button type="button" onClick={onStopNarration}>Oprește</button>
          </div>
          <p>{section?.text}</p>
          <span>Textul afișat este și subtitrarea narării. Perspectiva 3D este liberă, nu legată de puncte istorice.</span>
          </section>
        </div>
      </details>
    </div>
  );
}
