'use client';

import { Polyline, Popup } from 'react-leaflet';

type Point = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  status: string;
  activeAlerts: number;
};

export function TpomsInspectionRouteLayer({ properties }: { properties: Point[] }) {
  const routePoints = properties
  .filter((item) => item.status === 'ALERT' || Number(item.activeAlerts || 0) > 0)
  .slice(0, 8)
  .map((item) => [item.latitude, item.longitude] as [number, number]);

  if (routePoints.length < 2) return null;

  return (
  <Polyline
  positions={routePoints}
  pathOptions={{
  color: '#12d7e6',
  weight: 3,
  opacity: 0.8,
  dashArray: '10 10',
  }} > <Popup>
  <strong>Suggested Inspection Route</strong>
  <div>{routePoints.length} high-risk points connected.</div>
  </Popup>
  </Polyline>
  );
}
