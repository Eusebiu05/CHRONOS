import type { Metadata, Viewport } from "next";
import { Spectral } from "next/font/google";
import "./globals.css";

const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "600"],
});

export const metadata: Metadata = {
  title: "CHRONOS — Mașina Timpului",
  description:
    "Explorează patrimoniul Bucovinei prin povești, hărți interactive, obiecte 3D și un ghid digital.",
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ro" className={`${spectral.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
