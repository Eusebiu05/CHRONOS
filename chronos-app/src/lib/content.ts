import bucovina from "../content/epochs/bucovina-medievala.json";

export type Section = { titlu: string; text: string };

export type Chapter = {
  id: string;
  titlu: string;
  an: string;
  media: { type: "video" | "image"; src: string; poster: string };
  personaj: { nume: string; rol: string; descriere: string };
  replici: string[];
  sectiuni: Section[];
  documentatie: string;
  needsReview: boolean;
};

export type Epoch = {
  id: string;
  titlu: string;
  perioada: string;
  capitole: Chapter[];
};

type RawChapter = Omit<Chapter, "documentatie">;
type RawEpoch = Omit<Epoch, "capitole"> & { capitole: RawChapter[] };

const withDocumentation = (chapter: RawChapter): Chapter => ({
  ...chapter,
  documentatie: chapter.sectiuni.map((section) => section.text).join(" "),
});

const raw = bucovina as RawEpoch;

const EPOCHS: Record<string, Epoch> = {
  [raw.id]: { ...raw, capitole: raw.capitole.map(withDocumentation) },
};

export function getEpoch(id: string): Epoch {
  const epoch = EPOCHS[id];
  if (!epoch) throw new Error(`unknown epoch: ${id}`);
  return epoch;
}

export function getChapters(epoch: Epoch): Chapter[] {
  return epoch.capitole;
}
