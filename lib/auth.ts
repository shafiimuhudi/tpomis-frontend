export type AuthUser = {
  
  
  emailVerified?: boolean;mustChangePassword?: boolean;id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  status: string;
};

export type LoginResponse = {
  accessToken: string;
  user: AuthUser;
};

export function saveAuth(data: LoginResponse) {
  localStorage.setItem('accessToken', data.accessToken);
  localStorage.setItem('authUser', JSON.stringify(data.user));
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
  localStorage.removeItem('accessToken');
  localStorage.removeItem('authUser');
}
