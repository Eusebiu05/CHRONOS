import { notFound } from "next/navigation";
import { EpochExperience } from "@/components/EpochExperience";
import { getEpoch, getEpochList } from "@/lib/content";

// Pagina citeste params imediat; fara asta Next cere Suspense in jurul lor.
export const instant = false;

export function generateStaticParams() {
  return getEpochList().map((epoch) => ({ id: epoch.id }));
}

export default async function EpochPage({ params }: PageProps<"/epoch/[id]">) {
  const { id } = await params;
  let epoch;
  try {
    epoch = getEpoch(id);
  } catch {
    notFound();
  }
  return <EpochExperience epoch={epoch} />;
}
