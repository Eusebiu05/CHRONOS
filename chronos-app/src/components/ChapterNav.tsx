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
    <nav aria-label="Capitole" className="border-b border-plaster/10">
      <ol className="thin-scroll flex gap-6 overflow-x-auto px-5 py-3">
        {chapters.map((chapter) => {
          const active = chapter.id === activeId;
          return (
            <li key={chapter.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect(chapter.id)}
                aria-current={active ? "true" : undefined}
                className={cn(
                  "group min-h-11 border-b text-left transition-colors",
                  active
                    ? "border-ochre text-plaster"
                    : "border-transparent text-plaster/50 hover:border-plaster/25 hover:text-plaster",
                )}
              >
                <span className="block font-display text-[11px] tracking-[0.16em] text-ochre/80">
                  {chapter.an}
                </span>
                <span className="block pb-1 text-sm">{chapter.titlu}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
