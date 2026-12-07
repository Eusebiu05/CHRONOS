"use client";

import { useEffect, type ElementType } from "react";

const ModelViewer = "model-viewer" as unknown as ElementType;

type ArViewerProps = { onClose(): void };

export function ArViewer({ onClose }: ArViewerProps) {
  useEffect(() => {
    void import("@google/model-viewer");
  }, []);

  return (
    <div className="relative h-full min-h-0 flex flex-col bg-ink">
      <div className="flex items-center justify-between border-b border-plaster/10 px-4 py-2">
        <p className="font-display text-[11px] tracking-[0.24em] text-ochre">
          Arhitectură sacră · studiu 3D
        </p>
        <button
          type="button"
          onClick={onClose}
          className="min-h-9 text-xs text-plaster/50 transition-colors hover:text-plaster"
        >
          Închide
        </button>
      </div>

      <div className="relative min-h-0 flex-1">
        <ModelViewer
          src="/models/biserica.glb"
          alt="Model ilustrativ 3D de biserică"
          ar
          ar-modes="webxr scene-viewer quick-look"
          ar-scale="auto"
          camera-controls
          auto-rotate
          rotation-per-second="18deg"
          shadow-intensity="0.7"
          exposure="1.05"
          style={{ width: "100%", height: "100%", backgroundColor: "#0b1116" }}
        />
      </div>

      <p className="border-t border-plaster/10 px-4 py-2 text-center text-[11px] text-plaster/40">
        Model ilustrativ, nu o reconstrucție istorică. Rotește prin tragere și
        mărește cu scroll. AR disponibil pe dispozitive compatibile.
      </p>
    </div>
  );
}
