import bucovina from "../content/epochs/bucovina-medievala.json";

export type Chapter = {
  id: string;
  titlu: string;
  an: string;
  media: { type: "video" | "image"; src: string; poster: string };
  personaj: { nume: string; rol: string; descriere: string };
  replici: string[];
  documentatie: string;
  needsReview: boolean;
};

export type Epoch = {
  id: string;
  titlu: string;
  perioada: string;
  capitole: Chapter[];
};

const EPOCHS: Record<string, Epoch> = { [bucovina.id]: bucovina as Epoch };

export function getEpoch(id: string): Epoch {
  const epoch = EPOCHS[id];
  if (!epoch) throw new Error(`unknown epoch: ${id}`);
  return epoch;
}

export function getChapters(epoch: Epoch): Chapter[] {
  return epoch.capitole;
}
