"use client";

import { useEffect } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { Poi } from "@/lib/content";
import "leaflet/dist/leaflet.css";

const monasteryIcon = (active: boolean) =>
  L.divIcon({
    className: "",
    html: `<span class="chronos-pin ${active ? "chronos-pin--active" : ""}">
        <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="#f0e7d6" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
          <path d="M12 2.5v3.5M10.2 4.2h3.6"/>
          <path d="M4.5 21v-8.2L12 8l7.5 4.8V21"/>
          <path d="M8.4 21v-4.4a3.6 3.6 0 0 1 7.2 0V21"/>
          <path d="M3 21h18"/>
        </svg>
      </span>`,
    iconSize: [34, 42],
    iconAnchor: [17, 40],
    tooltipAnchor: [18, -18],
  });

type LeafletMapProps = {
  puncte: Poi[];
  selectedId: string | null;
  onSelect(id: string): void;
};

function FitBounds({ puncte }: { puncte: Poi[] }) {
  const map = useMap();

  useEffect(() => {
    if (puncte.length === 0) return;

    // The map mounts inside a dynamic container; wait a frame so it has a size.
    const timer = setTimeout(() => {
      map.invalidateSize();
      if (puncte.length === 1) {
        map.setView([puncte[0].lat, puncte[0].lon], 11);
        return;
      }
      const lats = puncte.map((poi) => poi.lat);
      const lons = puncte.map((poi) => poi.lon);
      map.fitBounds(
        [
          [Math.min(...lats), Math.min(...lons)],
          [Math.max(...lats), Math.max(...lons)],
        ],
        { padding: [64, 64], maxZoom: 11 },
      );
    }, 150);

    return () => clearTimeout(timer);
  }, [map, puncte]);

  return null;
}

export function LeafletMap({ puncte, selectedId, onSelect }: LeafletMapProps) {
  return (
    <MapContainer
      center={[47.66, 25.9]}
      zoom={9}
      scrollWheelZoom
      className="h-full w-full"
      attributionControl={false}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <FitBounds puncte={puncte} />
      {puncte.map((poi) => (
        <Marker
          key={poi.id}
          position={[poi.lat, poi.lon]}
          icon={monasteryIcon(poi.id === selectedId)}
          zIndexOffset={poi.id === selectedId ? 1000 : 0}
          eventHandlers={{ click: () => onSelect(poi.id) }}
        >
          <Tooltip permanent direction="right" offset={[10, -6]}>
            {poi.titlu}
          </Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
