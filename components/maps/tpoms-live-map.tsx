'use client';

import { useEffect } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  LayersControl,
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from 'react-leaflet';

import { TpomsIllegalOccupancyLayer } from './tpoms-illegal-occupancy-layer';
import { TpomsInspectionRouteLayer } from './tpoms-inspection-route-layer';
import { TpomsLiveAlertLayer } from './tpoms-live-alert-layer';
import { TpomsMapPopup, type TpomsMapProperty } from './tpoms-map-popup';
import { tpomsPropertyMarkerIcon } from './tpoms-property-marker';
import type { GisLayerState } from './tpoms-map-filters';

type Props = {
  properties: TpomsMapProperty[];
  selected: TpomsMapProperty | null;
  layers: GisLayerState;
  onSelect: (property: TpomsMapProperty) => void;
};

const defaultCenter: [number, number] = [-6.7924, 39.2083];

const GIS_LEAFLET_MARKER_LIMIT = 800;
const GIS_LEAFLET_HEAT_LIMIT = 300;

export default function TpomsLiveMap({
  properties,
  selected,
  layers,
  onSelect,
}: Props) {
  const renderProperties = properties.slice(0, GIS_LEAFLET_MARKER_LIMIT);
  return (
  <div className="relative h-[760px] w-full bg-[var(--tp-card-surface)]">
  <MapContainer
  center={defaultCenter}
  zoom={12}
  scrollWheelZoom
  className="h-full w-full" > <LayersControl position="topright">
  <LayersControl.BaseLayer checked name="Street Map">
  <TileLayer
  attribution="&copy; OpenStreetMap contributors"
  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
  />
  </LayersControl.BaseLayer>

  <LayersControl.BaseLayer name="Satellite Imagery">
  <TileLayer
  attribution="Tiles &copy; Esri"
  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
  />
  </LayersControl.BaseLayer>

  <LayersControl.BaseLayer name="Dark Map">
  <TileLayer
  attribution="&copy; Carto"
  url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
  />
  </LayersControl.BaseLayer>

  <LayersControl.BaseLayer name="Terrain">
  <TileLayer
  attribution="&copy; OpenTopoMap"
  url="https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png"
  />
  </LayersControl.BaseLayer>
  </LayersControl>

  {layers.heatmap && <HeatLayer properties={renderProperties} />}
  {layers.complianceAlerts && <TpomsLiveAlertLayer properties={renderProperties} />}
  {layers.illegalOccupancy && <TpomsIllegalOccupancyLayer properties={renderProperties} />}
  {layers.inspectionRoutes && <TpomsInspectionRouteLayer properties={renderProperties} />}
  <FitBounds properties={renderProperties} />

  {layers.properties &&
  renderProperties.map((property) => (
  <Marker
  key={property.id}
  position={[property.latitude, property.longitude]}
  icon={tpomsPropertyMarkerIcon(property.status)}
  eventHandlers={{
  click: () => onSelect(property),
  }} > <Popup className="tpoms-map-popup" closeButton={false} autoClose closeOnClick>
  <TpomsMapPopup property={property} />
  </Popup>
  </Marker>
  ))}
  </MapContainer>

  <div className="pointer-events-none absolute bottom-5 left-5 z-[500] rounded-[18px] bg-[var(--tp-card-surface)] p-4 text-xs text-white shadow-xl backdrop-blur-xl">
  <div className="mb-2 font-black">Layer Legend</div>
  <LegendDot color="#59c86b" label="Available" />
  <LegendDot color="#0d919c" label="Occupied" />
  <LegendDot color="#ef4444" label="Compliance Alert" />
  <LegendLine label="Suggested inspection route" />
  </div>

  {selected && (
  <div className="pointer-events-none absolute right-5 bottom-5 z-[500] rounded-[18px] bg-[var(--tp-card-surface)] p-4 text-xs text-white shadow-xl backdrop-blur-xl">
  <div className="font-black text-[#12d7e6]">Selected</div>
  <div className="mt-1 max-w-[260px] truncate text-sm font-black">{selected.name}</div>
  <div className="mt-1 text-white/60">{selected.council} - {selected.ward}</div>
  </div>
  )}

  <style jsx global>{`
  .tpoms-map-popup .leaflet-popup-content-wrapper {
  background: transparent;
  padding: 0;
  border-radius: 18px;
  box-shadow: none;
  }

  .tpoms-map-popup .leaflet-popup-content {
  margin: 0;
  }

  .tpoms-map-popup .leaflet-popup-tip {
  background: #151515;
  }

  .leaflet-control-layers {
  border: 1px solid rgba(255, 255, 255, 0.08) !important;
  border-radius: 14px !important;
  background: rgba(17, 17, 17, 0.9) !important;
  color: white !important;
  backdrop-filter: blur(16px);
  }

  .leaflet-control-layers label {
  color: #d7dddb !important;
  font-size: 12px !important;
  font-weight: 700 !important;
  }
  `}</style>
  </div>
  );
}

function FitBounds({ properties }: { properties: TpomsMapProperty[] }) {
  const map = useMap();

  useEffect(() => {
  if (!properties.length) return;

  const bounds = L.latLngBounds(
  properties.map((property) => [property.latitude, property.longitude]),
  );

  map.fitBounds(bounds, { padding: [40, 40] });
  }, [properties, map]);

  return null;
}

function HeatLayer({ properties }: { properties: TpomsMapProperty[] }) {
  const map = useMap();

  useEffect(() => {
  if (!properties.length) return;

  let cancelled = false;
  let heatLayer: any = null;

  const points = properties
      .slice(0, GIS_LEAFLET_HEAT_LIMIT)
      .filter((property) => Number.isFinite(property.latitude) && Number.isFinite(property.longitude))
  .map((property) => [
  property.latitude,
  property.longitude,
  Math.max(0.3, property.activeAlerts || property.activeOccupancies || 1),
  ]);

  if (!points.length) return;

  async function addHeatLayer() {
  try {
  // leaflet.heat is an optional runtime plugin. Loading it lazily prevents
  // the GIS page from crashing when the plugin is not available or when
  // Turbopack delays the plugin side-effect registration.
  await import('leaflet.heat');

  if (cancelled || typeof (L as any).heatLayer !== 'function') return;

  heatLayer = (L as any).heatLayer(points, {
  radius: 28,
  blur: 22,
  maxZoom: 17,
  });

  heatLayer.addTo(map);
  } catch {
  // Keep the GIS map usable even when heatmap rendering is unavailable.
  }
  }

  addHeatLayer();

  return () => {
  cancelled = true;
  if (heatLayer) {
  map.removeLayer(heatLayer);
  }
  };
  }, [properties, map]);

  return null;
}

function LegendDot({ color, label }: { color: string; label: string }) {
  return (
  <div className="mt-1 flex items-center gap-2">
  <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
  <span>{label}</span>
  </div>
  );
}

function LegendLine({ label }: { label: string }) {
  return (
  <div className="mt-1 flex items-center gap-2">
  <span className="h-[2px] w-5 border-t-2 border-dashed border-[#12d7e6]" />
  <span>{label}</span>
  </div>
  );
}
