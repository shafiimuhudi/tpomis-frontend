const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

export type ApiError = {
  message: string | string[];
  error?: string;
  statusCode?: number;
};

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token =
  typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

  const headers: HeadersInit = {
  'Content-Type': 'application/json',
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
