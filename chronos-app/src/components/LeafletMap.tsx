"use client";

import L from "leaflet";
import { useMemo } from "react";
import { MapContainer, Marker, TileLayer, Tooltip } from "react-leaflet";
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
    iconSize: [44, 50],
    iconAnchor: [22, 48],
    tooltipAnchor: [22, -20],
  });

type LeafletMapProps = {
  puncte: Poi[];
  selectedId: string | null;
  onSelect(id: string): void;
  onTileError(): void;
};

export function LeafletMap({ puncte, selectedId, onSelect, onTileError }: LeafletMapProps) {
  const view = useMemo(() => {
    if (puncte.length === 0) return { center: [47.68, 25.9] as [number, number], zoom: 8 };
    const lats = puncte.map((poi) => poi.lat);
    const lons = puncte.map((poi) => poi.lon);
    const center: [number, number] = [
      lats.reduce((sum, value) => sum + value, 0) / lats.length,
      lons.reduce((sum, value) => sum + value, 0) / lons.length,
    ];
    const span = Math.max(Math.max(...lats) - Math.min(...lats), Math.max(...lons) - Math.min(...lons));
    const zoom = span > 3 ? 7 : span > 1.5 ? 8 : span > 0.6 ? 9 : 10;
    return { center, zoom };
  }, [puncte]);

  return (
    <MapContainer center={view.center} zoom={view.zoom} scrollWheelZoom className="h-full w-full">
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
        attribution='Tiles &copy; <a href="https://www.esri.com/">Esri</a>'
        eventHandlers={{ tileerror: onTileError }}
      />
      <TileLayer
        url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
        eventHandlers={{ tileerror: onTileError }}
      />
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
