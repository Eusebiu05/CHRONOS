import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="offline-page">
      <p className="eyebrow">CHRONOS · MOD OFFLINE</p>
      <h1>Legătura s-a întrerupt.</h1>
      <p>Paginile deschise anterior și povestea lor pot fi păstrate pe acest dispozitiv. Harta de fundal și resursele care nu au fost încărcate înainte pot lipsi.</p>
      <Link href="/">Înapoi la atlas <span aria-hidden="true">↗</span></Link>
    </main>
  );
}
