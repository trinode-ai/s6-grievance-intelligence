import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

export interface GisMarker {
  ticket_id: string;
  lat: number;
  lng: number;
  problem_address: string;
  problem_area: string;
  division: string;
  is_different_from_consumer_loc: boolean;
  category: string;
  consumer_category: string;
  priority: string;
  status: string;
  risk_category: string;
  is_safety_critical: boolean;
  is_overdue: boolean;
  assigned_office_name: string;
  marker_color: 'red' | 'orange' | 'yellow' | 'green';
  registered_at: string;
  remaining_hours: number;
}

export interface GisCluster {
  cluster_id: string;
  center_lat: number;
  center_lng: number;
  radius_meters: number;
  complaint_count: number;
  dominant_category: string;
  area: string;
  division: string;
  has_safety_hazard: boolean;
  ticket_ids: string[];
}

interface ProviderGisMapProps {
  markers: GisMarker[];
  clusters: GisCluster[];
  onSelectTicket: (ticketId: string) => void;
  focusCoords?: { lat: number; lng: number } | null;
}

const COLOR_HEX: Record<GisMarker['marker_color'], string> = {
  red: '#DC2626',
  orange: '#EA580C',
  yellow: '#EAB308',
  green: '#16A34A',
};

export const ProviderGisMap: React.FC<ProviderGisMapProps> = ({
  markers,
  clusters,
  onSelectTicket,
  focusCoords,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20.2961, 85.8245],
      zoom: 11,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    // 1. Draw Spatial Recurring Problem Clusters
    clusters.forEach((cls) => {
      const circleColor = cls.has_safety_hazard ? '#DC2626' : '#EA580C';
      const circle = L.circle([cls.center_lat, cls.center_lng], {
        radius: cls.radius_meters,
        color: circleColor,
        weight: 2,
        dashArray: '6,4',
        fillColor: circleColor,
        fillOpacity: 0.14,
      });
      circle.bindTooltip(
        `<strong>${cls.cluster_id} · ${cls.area}</strong><br/>${cls.complaint_count} active faults (${cls.dominant_category})`,
        { sticky: true }
      );
      circle.addTo(group);
    });

    // 2. Draw Actual Complaint Problem Markers
    const bounds: [number, number][] = [];
    markers.forEach((m) => {
      bounds.push([m.lat, m.lng]);
      const hex = COLOR_HEX[m.marker_color] || '#EAB308';
      const pulseRing = m.is_safety_critical
        ? `box-shadow: 0 0 0 6px rgba(220,38,38,0.32), 0 2px 6px rgba(0,0,0,0.4);`
        : `box-shadow: 0 2px 6px rgba(0,0,0,0.35);`;

      const icon = L.divIcon({
        className: 'provider-fault-marker',
        html: `
          <div style="width:20px;height:20px;border-radius:999px;background:${hex};border:3px solid #fff;transform:translate(-10px,-10px);${pulseRing}"></div>
        `,
        iconSize: [0, 0],
      });

      const marker = L.marker([m.lat, m.lng], { icon });
      const popupEl = document.createElement('div');
      popupEl.style.minWidth = '220px';
      popupEl.innerHTML = `
        <div style="font-size:12px;line-height:1.4;">
          <div style="font-weight:800;color:#0f172a;margin-bottom:2px;">
            ${m.ticket_id} ${m.is_safety_critical ? '<span style="color:#dc2626;">· SAFETY CRITICAL</span>' : ''}
          </div>
          <div style="font-weight:600;color:#1e40af;margin-bottom:4px;">${m.category}</div>
          <div style="color:#334155;margin-bottom:4px;"><strong>Actual Fault Spot:</strong> ${m.problem_address}</div>
          ${
            m.is_different_from_consumer_loc
              ? '<div style="font-size:10px;color:#b45309;background:#fef3c7;padding:2px 6px;border-radius:4px;margin-bottom:4px;">Reported remotely (Fault spot ≠ Consumer GPS)</div>'
              : ''
          }
          <div style="color:#475569;font-size:11px;margin-bottom:6px;">
            Status: <strong>${m.status}</strong> · Risk: <strong>${m.risk_category}</strong><br/>
            Office: ${m.assigned_office_name || m.division}
          </div>
          <button id="open-${m.ticket_id}" style="width:100%;background:#0f172a;color:#fbbf24;border:none;padding:6px 10px;border-radius:6px;font-weight:700;font-size:11px;cursor:pointer;">
            Inspect &amp; Manage Complaint
          </button>
        </div>
      `;

      marker.bindPopup(popupEl);
      marker.on('popupopen', () => {
        const btn = popupEl.querySelector(`#open-${m.ticket_id}`);
        if (btn) {
          btn.addEventListener('click', () => onSelectTicket(m.ticket_id));
        }
      });
      marker.addTo(group);
    });

    if (focusCoords) {
      map.setView([focusCoords.lat, focusCoords.lng], 14, { animate: true });
    } else if (bounds.length > 0) {
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
    }
  }, [markers, clusters, focusCoords]);

  return (
    <div className="rounded-xl overflow-hidden border border-slate-200 shadow-sm">
      <div ref={containerRef} className="w-full h-[500px]" />
    </div>
  );
};
