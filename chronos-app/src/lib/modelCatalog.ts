export type ModelAsset = {
  id: string;
  title: string;
  src: string;
  credit: string;
  description: string;
};

export const MODEL_CATALOG: ModelAsset[] = [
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

export function getDefaultModelId(chapterId: string): string {
  return chapterId === "manastirile-pictate" ? "voronet-study" : "";
}
