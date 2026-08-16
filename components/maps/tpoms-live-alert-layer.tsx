'use client';

import { CircleMarker, Popup } from 'react-leaflet';

const GIS_ALERT_LAYER_LIMIT = 120;

type Point = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  activeAlerts: number;
  status: string;
  council: string;
  ward: string;
  road: string;
};

export function TpomsLiveAlertLayer({ properties }: { properties: Point[] }) {
  const alertPoints = properties.filter(
  (item) => item.status === 'ALERT' || Number(item.activeAlerts || 0) > 0,
  ).slice(0, GIS_ALERT_LAYER_LIMIT);

  return (
  <>
  {alertPoints.map((property) => (
  <CircleMarker
  key={`alert-${property.id}`}
  center={[property.latitude, property.longitude]}
  radius={18 + Math.min(14, property.activeAlerts * 2)}
  pathOptions={{
  color: '#ef4444',
  fillColor: '#ef4444',
  fillOpacity: 0.18,
  weight: 2,
  }} > <Popup>
  <strong>Compliance Hotspot</strong>
  <div>{property.name}</div>
  <div>{property.council} - {property.ward}</div>
  <div>Open alerts: {property.activeAlerts}</div>
  </Popup>
  </CircleMarker>
  ))}
  </>
  );
}
