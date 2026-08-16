export type ClientAuditContext = {
  timezone?: string;
  language?: string;
  languages?: string[];
  screen?: string;
  viewport?: string;
  platform?: string;
  mobile?: boolean;
  hardwareConcurrency?: number;
  deviceMemory?: number;
  capturedAt: string;
};

export type GpsAuditLocation = {
  source: 'GPS';
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  altitude?: number | null;
  altitudeAccuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  capturedAt: string;
};

export function getClientAuditContext(): ClientAuditContext {
  if (typeof window === 'undefined') {
  return { capturedAt: new Date().toISOString() };
  }

  const nav = window.navigator as Navigator & {
  deviceMemory?: number;
  userAgentData?: {
  platform?: string;
  mobile?: boolean;
  };
  };

  return {
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined,
  language: nav.language,
  languages: Array.from(nav.languages || []),
  screen: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
  viewport: `${window.innerWidth || 0}x${window.innerHeight || 0}`,
  platform: nav.userAgentData?.platform || nav.platform,
  mobile: Boolean(nav.userAgentData?.mobile),
  hardwareConcurrency: nav.hardwareConcurrency,
  deviceMemory: nav.deviceMemory,
  capturedAt: new Date().toISOString(),
  };
}

export function requestGpsAuditLocation(): Promise<GpsAuditLocation> {
  return new Promise((resolve, reject) => {
  if (typeof window === 'undefined' || !navigator.geolocation) {
  reject(new Error('GPS location is not available in this browser.'));
  return;
  }

  navigator.geolocation.getCurrentPosition(
  (position) => {
  const coords = position.coords;

  resolve({
  source: 'GPS',
  latitude: coords.latitude,
  longitude: coords.longitude,
  accuracy: coords.accuracy ?? null,
  altitude: coords.altitude ?? null,
  altitudeAccuracy: coords.altitudeAccuracy ?? null,
  heading: coords.heading ?? null,
  speed: coords.speed ?? null,
  capturedAt: new Date(position.timestamp || Date.now()).toISOString(),
  });
  },
  (error) => {
  reject(new Error(error.message || 'GPS permission was denied or unavailable.'));
  },
  {
  enableHighAccuracy: true,
  timeout: 12000,
  maximumAge: 30000,
  },
  );
  });
}
