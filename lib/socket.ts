import { io, type Socket } from 'socket.io-client';
import { getAuthUser, getToken } from '@/lib/auth';

let socket: Socket | null = null;

export function getNotificationsSocket() {
  if (typeof window === 'undefined') return null;

  const token = getToken();
  const user = getAuthUser();

  if (!token || !user) return null;

  if (!socket) {
  const apiBase =
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  'http://localhost:3000';

  socket = io(`${apiBase}/notifications`, {
  transports: ['websocket'],
  auth: { token },
  query: {
  role: user.role,
  userId: user.id || '',
  email: user.email || '',
  },
  reconnection: true,
  reconnectionAttempts: 10,
  reconnectionDelay: 1000,
  });
  }

  return socket;
}

export function disconnectNotificationsSocket() {
  if (socket) {
  socket.disconnect();
  socket = null;
  }
}
