import type { Metadata, Viewport } from "next";
import { Alegreya_Sans, Spectral } from "next/font/google";
import "./globals.css";

const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "600"],
});

const alegreya = Alegreya_Sans({
  variable: "--font-alegreya",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "500", "700"],
});

export const metadata: Metadata = {
  title: "CHRONOS — Mașina Timpului",
  description:
    "Companion robotic pentru patrimoniul cultural din Bucovina: conversație, scenă și control.",
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ro" className={`${spectral.variable} ${alegreya.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
