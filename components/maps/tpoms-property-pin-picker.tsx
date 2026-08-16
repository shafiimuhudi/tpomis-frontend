'use client';

import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Circle, LayersControl, MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Crosshair, LocateFixed, MapPin, RotateCcw } from 'lucide-react';

type Props = {
  latitude: string | number | null | undefined;
  longitude: string | number | null | undefined;
  locationLabel?: string;
  onPick: (latitude: number, longitude: number, resolvedAddress?: string) => void;
  onAddressPick?: (resolvedAddress: string) => void;
  onClear: () => void;
};

const defaultCenter: [number, number] = [-6.7924, 39.2083];

type ReverseGeocodePayload = {
  display_name?: string;
  address?: Record<string, string | undefined>;
};

function cleanAddressPart(value: string | undefined) {
  return value?.trim() || '';
}

function formatReverseAddress(payload: ReverseGeocodePayload | null) {
  if (!payload) return '';

  const address = payload.address || {};
  const compactParts = [
  address.house_number && address.road
  ? `${address.house_number} ${address.road}`
  : address.road || address.neighbourhood || address.suburb,
  address.village || address.hamlet || address.city_district || address.suburb,
  address.city || address.town || address.municipality || address.county,
  address.state || address.region,
  ]
  .map(cleanAddressPart)
  .filter(Boolean);

  const uniqueParts = Array.from(new Set(compactParts));
  return uniqueParts.length ? uniqueParts.join(', ') : payload.display_name || '';
}

async function reverseGeocode(latitude: number, longitude: number) {
  const url = new URL('https://nominatim.openstreetmap.org/reverse');
  url.searchParams.set('format', 'jsonv2');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('zoom', '18');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('accept-language', 'en');

  const response = await fetch(url.toString(), {
  headers: { Accept: 'application/json' },
  });

  if (!response.ok) return '';

  const payload = (await response.json()) as ReverseGeocodePayload;
  return formatReverseAddress(payload);
}

const pinIcon = L.divIcon({
  className: '',
  html: `
  <div style="position:relative;height:34px;width:34px;display:flex;align-items:center;justify-content:center;">
  <div style="position:absolute;height:34px;width:34px;border-radius:999px;background:#12d7e6;opacity:.22;box-shadow:0 0 35px rgba(18,215,230,.55);"></div>
  <div style="height:18px;width:18px;border-radius:999px;background:#0d919c;border:4px solid white;box-shadow:0 12px 35px rgba(0,0,0,.55);"></div>
  </div>
  `,
  iconSize: [34, 34],
  iconAnchor: [17, 17],
});

function toNumber(value: string | number | null | undefined) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function ClickHandler({ onPick }: { onPick: (latitude: number, longitude: number) => void }) {
  useMapEvents({
  click(event) {
  onPick(event.latlng.lat, event.latlng.lng);
  },
  });

  return null;
}

function MapAutoFocus({ position }: { position: [number, number] | null }) {
  const map = useMap();

  useEffect(() => {
  const timer = window.setTimeout(() => {
  map.invalidateSize();

  if (position) {
  map.setView(position, 18, { animate: true });
  return;
  }

  map.setView(defaultCenter, 12, { animate: false });
  }, 80);

  return () => window.clearTimeout(timer);
  }, [map, position]);

  return null;
}

export default function TpomsPropertyPinPicker({
  latitude,
  longitude,
  locationLabel,
  onPick,
  onAddressPick,
  onClear,
}: Props) {
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState('');
  const [geoAccuracy, setGeoAccuracy] = useState<number | null>(null);
  const [addressLookup, setAddressLookup] = useState(false);
  const [addressNote, setAddressNote] = useState('');
  const lat = toNumber(latitude);
  const lng = toNumber(longitude);
  const position = lat !== null && lng !== null ? ([lat, lng] as [number, number]) : null;
  const center = position || defaultCenter;

  const coordinateLabel = useMemo(() => {
  if (!position) return 'No exact pin selected';
  return `${position[0].toFixed(6)}, ${position[1].toFixed(6)}`;
  }, [position]);

  async function resolveAndApplyAddress(latitude: number, longitude: number) {
  setAddressLookup(true);
  setAddressNote('Looking up address...');

  try {
  const resolvedAddress = await reverseGeocode(latitude, longitude);

  if (resolvedAddress) {
  setAddressNote(resolvedAddress);
  onAddressPick?.(resolvedAddress);
  return resolvedAddress;
  }

  setAddressNote('Address not found on map provider. Coordinates are saved.');
  return '';
  } catch {
  setAddressNote('Address lookup unavailable. Coordinates are saved.');
  return '';
  } finally {
  setAddressLookup(false);
  }
  }

  function handleMapPick(latitude: number, longitude: number) {
  setGeoAccuracy(null);
  onPick(latitude, longitude);
  void resolveAndApplyAddress(latitude, longitude).then((resolvedAddress) => {
  if (resolvedAddress) onPick(latitude, longitude, resolvedAddress);
  });
  }

  function useCurrentLocation() {
  setGeoError('');
  setAddressNote('');

  if (!navigator.geolocation) {
  setGeoError('Browser location is not available.');
  return;
  }

  setLocating(true);
  navigator.geolocation.getCurrentPosition(
  (result) => {
  const latitude = result.coords.latitude;
  const longitude = result.coords.longitude;

  setLocating(false);
  setGeoAccuracy(Number.isFinite(result.coords.accuracy) ? result.coords.accuracy : null);
  onPick(latitude, longitude);
  void resolveAndApplyAddress(latitude, longitude).then((resolvedAddress) => {
  if (resolvedAddress) onPick(latitude, longitude, resolvedAddress);
  });
  },
  () => {
  setLocating(false);
  setGeoAccuracy(null);
  setAddressLookup(false);
  setAddressNote('');
  setGeoError('Unable to read device location. Allow location permission and retry.');
  },
  { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
  );
  }

  return (
  <div className="overflow-hidden rounded-[24px] bg-[var(--tp-card-row)] ring-1 ring-white/[0.06]">
  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[var(--tp-card-row)] px-4 py-3">
  <div className="flex min-w-0 items-center gap-3">
  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0d919c]/15 text-[#12d7e6] ring-1 ring-[#12d7e6]/15">
  <MapPin size={17} />
  </div>
  <div className="min-w-0">
  <p className="truncate text-xs font-black uppercase tracking-[0.18em] text-white">
  {locationLabel || 'Property location'}
  </p>
  <p className="mt-1 text-xs font-semibold text-[#9ca3af]">{coordinateLabel}</p>
  </div>
  </div>

  <div className="flex flex-wrap items-center gap-2">
  <button
  type="button"
  onClick={useCurrentLocation}
  disabled={locating || addressLookup}
  className="inline-flex h-9 items-center gap-2 rounded-[13px] bg-[#0d919c]/15 px-3 text-[11px] font-black uppercase tracking-[0.08em] text-[#12d7e6] ring-1 ring-[#12d7e6]/15 transition hover:bg-[#0d919c]/25 disabled:opacity-50" > <LocateFixed size={14} />
  {locating ? 'Locating...' : addressLookup ? 'Reading address...' : 'Use current location'}
  </button>
  <button
  type="button"
  onClick={() => { setGeoAccuracy(null); setAddressNote(''); onClear(); }}
  className="inline-flex h-9 items-center gap-2 rounded-[13px] bg-white/[0.05] px-3 text-[11px] font-black uppercase tracking-[0.08em] text-[#cbd5e1] ring-1 ring-white/[0.08] transition hover:bg-white/[0.08]" > <RotateCcw size={14} />
  Clear
  </button>
  </div>
  </div>

  <div className="relative h-[320px]">
  <MapContainer center={center} zoom={position ? 17 : 12} scrollWheelZoom className="h-full w-full">
  <LayersControl position="topright">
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
  </LayersControl>
  <MapAutoFocus position={position} />
  <ClickHandler onPick={handleMapPick} />
  {position && geoAccuracy ? (
  <Circle
  center={position}
  radius={Math.min(Math.max(geoAccuracy, 20), 250)}
  pathOptions={{ color: '#12d7e6', fillColor: '#12d7e6', fillOpacity: 0.08, weight: 1 }}
  />
  ) : null}
  {position && <Marker position={position} icon={pinIcon} />}
  </MapContainer>

  <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/70 px-3 py-2 text-[10px] font-black uppercase tracking-[0.14em] text-white shadow-xl ring-1 ring-white/[0.08] backdrop-blur">
  <Crosshair size={13} className="text-[#12d7e6]" />
  Click map to set exact point
  </div>
  </div>

  <div className="border-t border-white/[0.06] px-4 py-3 text-xs text-[#9ca3af]">
  Exact latitude and longitude are saved with the property and used by GIS map, inspections and public listing intelligence.
  {geoAccuracy ? <span className="ml-2 font-bold text-[#12d7e6]">GPS accuracy ±{Math.round(geoAccuracy)}m.</span> : null}
  {addressNote ? <span className="ml-2 font-bold text-[#bdeff4]">Address: {addressNote}</span> : null}
  {geoError ? <span className="ml-2 font-bold text-red-300">{geoError}</span> : null}
  </div>
  </div>
  );
}
