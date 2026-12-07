import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Spectral } from "next/font/google";
import { PwaStatus } from "@/components/PwaStatus";
import "./globals.css";

const spectral = Spectral({
  variable: "--font-spectral",
  subsets: ["latin", "latin-ext"],
  weight: ["300", "400", "600"],
});

export const metadata: Metadata = {
  title: "CHRONOS — Mașina Timpului",
  applicationName: "CHRONOS",
  description:
    "Explorează patrimoniul Bucovinei prin povești, hărți interactive, obiecte 3D și un ghid digital.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "CHRONOS" },
  icons: {
    icon: [{ url: "/icons/chronos.svg", type: "image/svg+xml" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  interactiveWidget: "resizes-content",
  themeColor: "#17345b",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro" className={`${spectral.variable} h-full antialiased`}>
      <body className="min-h-full">
        <PwaStatus />
        {children}
      </body>
    </html>
  );
}
