"use client";

import type { Chapter } from "@/lib/content";
import { cn } from "@/lib/cn";

type ChapterNavProps = {
  chapters: Chapter[];
  activeId: string;
  onSelect(id: string): void;
};

export function ChapterNav({ chapters, activeId, onSelect }: ChapterNavProps) {
  return (
    <nav aria-label="Capitole" className="border-b border-ochre/20">
      <ol className="thin-scroll flex gap-1 overflow-x-auto px-3 py-2">
        {chapters.map((chapter) => {
          const active = chapter.id === activeId;
          return (
            <li key={chapter.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect(chapter.id)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "min-h-11 rounded-sm px-3 py-1 text-left transition-colors",
                  active
                    ? "bg-ochre/15 text-plaster"
                    : "text-plaster/55 hover:bg-plaster/5 hover:text-plaster",
                )}
              >
                <span className="block font-display text-xs text-ochre">{chapter.an}</span>
                <span className="block text-sm">{chapter.titlu}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
