import bucovina from "../content/epochs/bucovina-medievala.json";
import habsburgica from "../content/epochs/bucovina-habsburgica.json";
import asediul from "../content/epochs/asediul-sucevei.json";
import type { CommandName } from "./robot/protocol";

export type SectionAction = { name: CommandName; args: Record<string, unknown> };
export type SectionImage = { src: string; titlu: string };
export type Section = {
  titlu: string;
  text: string;
  actiuni?: SectionAction[];
  /** Imaginile care se alterneaza cat timp fragmentul este rostit. */
  imagini?: SectionImage[];
  imagineAn?: number;
  imagineTitlu?: string;
  /** Text scurt in locul anului, cand imaginea nu e din anul povestii. */
  imagineNota?: string;
};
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

const buildEpoch = (source: RawEpoch): Epoch => ({
  ...source,
  capitole: source.capitole.map(withDocumentation),
});

const EPOCHS: Record<string, Epoch> = Object.fromEntries(
  [bucovina, habsburgica, asediul].map((source) => {
    const epoch = buildEpoch(source as RawEpoch);
    return [epoch.id, epoch];
  }),
);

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
