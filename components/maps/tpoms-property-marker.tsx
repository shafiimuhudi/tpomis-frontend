'use client';

import L from 'leaflet';

export function tpomsPropertyMarkerIcon(status: string) {
  const isAlert = status === 'ALERT';
  const color =
  status === 'ALERT' ? '#ef4444' : status === 'OCCUPIED' ? '#0d919c' : '#59c86b';

  return L.divIcon({
  className: '',
  html: `
  <div style="position:relative;height:28px;width:28px;display:flex;align-items:center;justify-content:center;">
  ${
  isAlert
  ? `<div style="position:absolute;height:28px;width:28px;border-radius:999px;background:${color};opacity:.35;animation:tpomsPulse 1.4s infinite;"></div>`
  : ''
  }
  <div style="
  position:relative;
  height:17px;
  width:17px;
  border-radius:999px;
  background:${color};
  border:3px solid white;
  box-shadow:0 10px 30px rgba(0,0,0,.45);
  "></div>
  <style>
  @keyframes tpomsPulse {
  0% { transform:scale(.8); opacity:.6; }
  70% { transform:scale(1.7); opacity:0; }
  100% { transform:scale(.8); opacity:0; }
  }
  </style>
  </div>
  `,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  });
}
