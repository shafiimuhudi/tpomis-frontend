'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { canAccessPath, getRoleLandingPath } from './permissions';
import { getAuthUser, getToken } from '@/lib/auth';

export function useRouteGuard(path: string) {
  const router = useRouter();

  useEffect(() => {
  const token = getToken();
  const user = getAuthUser();

  if (!token || !user) {
  router.push('/');
  return;
  }

  if (!canAccessPath(user.role, path)) {
  router.push(getRoleLandingPath(user.role));
  }
  }, [path, router]);
}
