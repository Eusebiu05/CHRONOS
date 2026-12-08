import Link from "next/link";
import { RobotAIControl } from "@/components/RobotAIControl";

export default function RobotAIPage() {
  return (
    <main className="gallery-wall min-h-dvh px-5 py-6 sm:px-10">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-center justify-between">
          <Link href="/robot" className="text-xs text-plaster/45 hover:text-plaster">Inapoi la robot</Link>
          <p className="font-display text-base tracking-[0.4em] text-plaster">CHRONOS</p>
          <span className="text-[11px] text-plaster/30">AI control</span>
        </div>
        <RobotAIControl />
      </div>
    </main>
  );
}
