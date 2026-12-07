import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CHRONOS — Atlasul Bucovinei",
    short_name: "CHRONOS",
    description: "Explorează patrimoniul Bucovinei prin povești, hartă și obiecte 3D.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f2efe7",
    theme_color: "#17345b",
    lang: "ro",
    categories: ["education", "travel"],
    icons: [
      { src: "/icons/chronos-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/chronos-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
