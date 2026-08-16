const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export type ApiError = {
  message: string | string[];
  error?: string;
  statusCode?: number;
};

function clientContextHeaders(): HeadersInit {
  if (typeof window === 'undefined') return {};

  const nav = window.navigator as Navigator & {
  deviceMemory?: number;
  userAgentData?: {
  platform?: string;
  mobile?: boolean;
  brands?: Array<{ brand: string; version: string }>;
  };
  };

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const screenValue = `${window.screen?.width || 0}x${window.screen?.height || 0}`;
  const viewportValue = `${window.innerWidth || 0}x${window.innerHeight || 0}`;

  return {
  'X-TPOMS-Timezone': timezone,
  'X-TPOMS-Language': nav.language || '',
  'X-TPOMS-Screen': screenValue,
  'X-TPOMS-Viewport': viewportValue,
  'X-TPOMS-Platform': nav.userAgentData?.platform || nav.platform || '',
  'X-TPOMS-Mobile': String(Boolean(nav.userAgentData?.mobile)),
  'X-TPOMS-Hardware-Concurrency': String(nav.hardwareConcurrency || ''),
  'X-TPOMS-Device-Memory': String(nav.deviceMemory || ''),
  };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
  typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const headers: HeadersInit = {
  'Content-Type': 'application/json',
  ...clientContextHeaders(),
  ...(options.headers || {}),
  };

  if (token) {
  headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
  ...options,
  headers,
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
  const apiError = data as ApiError;
  const message = Array.isArray(apiError?.message)
  ? apiError.message.join(', ')
  : apiError?.message || 'Request failed';

  throw new Error(message);
  }

  return data as T;
}
