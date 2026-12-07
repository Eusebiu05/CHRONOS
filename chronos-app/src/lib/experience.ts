import type { Chapter, Poi, Section } from "./content";
import type { ModelAsset } from "./modelCatalog";

export type ExperienceContext = {
  epochTitle: string;
  period: string;
  chapter: Chapter;
  section: Section;
  place: Poi | null;
  model: ModelAsset | null;
};

export type ArAvailability = "not-checked" | "checking" | "available" | "unavailable";

export type AnswerContext = {
  epochTitle: string;
  period: string;
  chapterTitle: string;
  sectionTitle: string;
  placeTitle: string | null;
  modelTitle: string | null;
  modelDescription: string | null;
  modelCredit: string | null;
};

export function toAnswerContext(context: ExperienceContext): AnswerContext {
  return {
    epochTitle: context.epochTitle,
    period: context.period,
    chapterTitle: context.chapter.titlu,
    sectionTitle: context.section.titlu,
    placeTitle: context.place?.titlu ?? null,
    modelTitle: context.model?.title ?? null,
    modelDescription: context.model?.description ?? null,
    modelCredit: context.model?.credit ?? null,
  };
}

export function answerContextLabel(context: ExperienceContext): string {
  return [
    context.chapter.titlu,
    context.place?.titlu,
    context.model?.title,
  ].filter(Boolean).join(" · ");
}
