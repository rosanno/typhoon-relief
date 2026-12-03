import { useEffect } from 'react';
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Center } from '../lib/types';
import { fillState } from '../lib/util';

function Fit({ centers }: { centers: Center[] }) {
  const map = useMap();
  useEffect(() => {
    if (!centers.length) return;
    const b = L.latLngBounds(centers.map((c) => [c.lat, c.lng] as [number, number]));
    map.fitBounds(b, { padding: [40, 40], maxZoom: 15 });
    // Only refit when the set of centers changes, not on every occupancy update.
  }, [centers.length]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

export default function CenterMap({ centers, height = 'h-80' }: { centers: Center[]; height?: string }) {
  return (
    <MapContainer center={[12.9, 123.6]} zoom={12} className={`${height} w-full rounded-xl border border-slate-200`}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Fit centers={centers} />
      {centers.map((c) => {
        const f = fillState(c);
        return (
          <CircleMarker
            key={c.id}
            center={[c.lat, c.lng]}
            radius={14}
            pathOptions={{ color: '#ffffff', weight: 3, fillColor: f.color, fillOpacity: 0.95 }}
          >
            <Popup>
              <div className="space-y-1 text-sm">
                <div className="font-semibold">{c.name}</div>
                <div>
                  {f.label}: {c.occupancy} / {c.capacity} people
                </div>
                {c.status === 'open' && <div>{Math.max(0, c.capacity - c.occupancy)} spaces left</div>}
                <div className="text-slate-500">{c.address ?? c.barangay}</div>
              </div>
            </Popup>
          </CircleMarker>
        );
      })}
    </MapContainer>
  );
}
