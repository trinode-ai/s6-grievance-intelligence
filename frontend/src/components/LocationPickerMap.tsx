import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

interface LocationPickerMapProps {
  currLat: number | null;
  currLng: number | null;
  probLat: number;
  probLng: number;
  isDifferentLocation: boolean;
  onSelectProblemCoords: (lat: number, lng: number) => void;
  heightClass?: string;
}

function createPinIcon(color: string, label: string) {
  return L.divIcon({
    className: 'custom-ecms-pin',
    html: `
      <div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
        <span style="background:${color};color:#fff;font-size:10px;font-weight:700;padding:2px 6px;border-radius:999px;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.28);margin-bottom:2px;">
          ${label}
        </span>
        <div style="width:18px;height:18px;border-radius:999px;background:${color};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>
      </div>
    `,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export const LocationPickerMap: React.FC<LocationPickerMapProps> = ({
  currLat,
  currLng,
  probLat,
  probLng,
  isDifferentLocation,
  onSelectProblemCoords,
  heightClass = 'h-72',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const currMarkerRef = useRef<L.Marker | null>(null);
  const probMarkerRef = useRef<L.Marker | null>(null);
  const lineRef = useRef<L.Polyline | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [probLat, probLng],
      zoom: 14,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectProblemCoords(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    });

    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Keep click handler updated with latest callback
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.off('click');
    map.on('click', (e: L.LeafletMouseEvent) => {
      onSelectProblemCoords(
        Number(e.latlng.lat.toFixed(6)),
        Number(e.latlng.lng.toFixed(6))
      );
    });
  }, [onSelectProblemCoords]);

  // Sync markers and dashed connector line when consumer location != problem location
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // 1. Current Consumer Location Marker (Blue)
    if (currLat !== null && currLng !== null) {
      const currIcon = createPinIcon('#2563EB', 'Your Current Location');
      if (!currMarkerRef.current) {
        currMarkerRef.current = L.marker([currLat, currLng], {
          icon: currIcon,
          interactive: false,
        }).addTo(map);
      } else {
        currMarkerRef.current.setLatLng([currLat, currLng]);
        currMarkerRef.current.setIcon(currIcon);
      }
    } else if (currMarkerRef.current) {
      currMarkerRef.current.remove();
      currMarkerRef.current = null;
    }

    // 2. Actual Electricity Problem Location Pin (Red/Amber, Draggable)
    const probLabel = isDifferentLocation
      ? 'Electricity Problem Pin (Drag/Click)'
      : 'Problem & Current Location (Drag/Click)';
    const probIcon = createPinIcon('#DC2626', probLabel);

    if (!probMarkerRef.current) {
      const m = L.marker([probLat, probLng], {
        icon: probIcon,
        draggable: true,
      }).addTo(map);
      m.on('dragend', () => {
        const pos = m.getLatLng();
        onSelectProblemCoords(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      });
      probMarkerRef.current = m;
    } else {
      probMarkerRef.current.setLatLng([probLat, probLng]);
      probMarkerRef.current.setIcon(probIcon);
    }

    // 3. Dashed line connecting consumer's physical location to remote problem location
    if (lineRef.current) {
      lineRef.current.remove();
      lineRef.current = null;
    }
    if (
      isDifferentLocation &&
      currLat !== null &&
      currLng !== null &&
      (Math.abs(currLat - probLat) > 0.0002 || Math.abs(currLng - probLng) > 0.0002)
    ) {
      lineRef.current = L.polyline(
        [
          [currLat, currLng],
          [probLat, probLng],
        ],
        { color: '#DC2626', dashArray: '6,6', weight: 2, opacity: 0.75 }
      ).addTo(map);
    }

    map.panTo([probLat, probLng], { animate: true });
  }, [currLat, currLng, probLat, probLng, isDifferentLocation]);

  return (
    <div className="relative rounded-xl overflow-hidden border border-slate-300 shadow-inner">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="bg-slate-900/90 text-white text-[11px] px-3 py-1.5 flex flex-wrap justify-between items-center gap-2">
        <span>
          Click anywhere on the map or drag the <strong className="text-red-300">Red Fault Pin</strong> to mark the exact electricity problem spot.
        </span>
        <span className="font-mono text-slate-300">
          Pin: {probLat.toFixed(5)}, {probLng.toFixed(5)}
        </span>
      </div>
    </div>
  );
};
