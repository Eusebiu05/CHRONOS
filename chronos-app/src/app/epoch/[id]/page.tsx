import { notFound } from "next/navigation";
import { EpochExperience } from "@/components/EpochExperience";
import { getEpoch, getEpochList } from "@/lib/content";

export function generateStaticParams() {
  return getEpochList().map((epoch) => ({ id: epoch.id }));
}

export default async function EpochPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let epoch;
  try {
    epoch = getEpoch(id);
  } catch {
    notFound();
  }
  return <EpochExperience epoch={epoch} />;
}
