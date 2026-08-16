export type AuthUser = {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  status: string;
  mustChangePassword?: boolean;
  emailVerified?: boolean;
};

export type LoginResponse = {
  accessToken: string;
  user: AuthUser;
};

export function setAuth(accessToken: string, user: AuthUser) {
  if (typeof window === 'undefined') return;

  localStorage.setItem('accessToken', accessToken);
  localStorage.setItem('authUser', JSON.stringify(user));
}

export function saveAuth(data: LoginResponse) {
  setAuth(data.accessToken, data.user);
}

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

export function getAuthUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;

  const raw = localStorage.getItem('authUser');

  if (!raw) return null;

  try {
  return JSON.parse(raw) as AuthUser;
  } catch {
  return null;
  }
}

export function clearAuth() {
  if (typeof window === 'undefined') return;

  localStorage.removeItem('accessToken');
  localStorage.removeItem('authUser');
}
