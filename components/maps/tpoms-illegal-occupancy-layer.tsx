'use client';

import { Circle, Popup } from 'react-leaflet';

const GIS_ILLEGAL_LAYER_LIMIT = 120;

type Point = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  activeAlerts: number;
  activeOccupancies: number;
  occupied: number;
  units: number;
  council: string;
  ward: string;
};

export function TpomsIllegalOccupancyLayer({ properties }: { properties: Point[] }) {
  const suspicious = properties.filter((item) => {
  const occupied = Number(item.occupied || 0);
  const units = Number(item.units || 0);
  const alerts = Number(item.activeAlerts || 0);

  return alerts > 0 || occupied > units || (occupied > 0 && units === 0);
  }).slice(0, GIS_ILLEGAL_LAYER_LIMIT);

  return (
  <>
  {suspicious.map((property) => (
  <Circle
  key={`illegal-${property.id}`}
  center={[property.latitude, property.longitude]}
  radius={180}
  pathOptions={{
  color: '#f97316',
  fillColor: '#f97316',
  fillOpacity: 0.08,
  weight: 1,
  dashArray: '6 8',
  }} > <Popup>
  <strong>Possible Occupancy Anomaly</strong>
  <div>{property.name}</div>
  <div>{property.council} - {property.ward}</div>
  <div>Units: {property.units}</div>
  <div>Occupied: {property.occupied}</div>
  </Popup>
  </Circle>
  ))}
  </>
  );
}
