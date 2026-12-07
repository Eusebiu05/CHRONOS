import bucovina from "../content/epochs/bucovina-medievala.json";

export type Section = { titlu: string; text: string };
export type Source = { titlu: string; url: string };

export type Poi = {
  id: string;
  titlu: string;
  an: number;
  lat: number;
  lon: number;
  imagine: string;
  capitolId: string;
  sectiune: string;
};

export type Chapter = {
  id: string;
  titlu: string;
  an: string;
  media: { type: "video" | "image"; src: string; poster: string };
  personaj: { nume: string; rol: string; descriere: string };
  replici: string[];
  sectiuni: Section[];
  surse: Source[];
  documentatie: string;
  needsReview: boolean;
};

export type Epoch = {
  id: string;
  titlu: string;
  perioada: string;
  puncte: Poi[];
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

export type EpochSummary = {
  id: string;
  titlu: string;
  perioada: string;
  capitole: number;
  locuri: number;
};

export function getEpochList(): EpochSummary[] {
  return Object.values(EPOCHS).map((epoch) => ({
    id: epoch.id,
    titlu: epoch.titlu,
    perioada: epoch.perioada,
    capitole: epoch.capitole.length,
    locuri: epoch.puncte.length,
  }));
}

export function getPoiForSection(
  epoch: Epoch,
  capitolId: string,
  sectiune: string,
): Poi | null {
  return (
    epoch.puncte.find((poi) => poi.capitolId === capitolId && poi.sectiune === sectiune) ?? null
  );
}
