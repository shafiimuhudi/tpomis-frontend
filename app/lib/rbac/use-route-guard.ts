'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { getAuthUser, getToken } from '@/lib/auth';
import { canAccessPath } from './permissions';

export function useRouteGuard(path?: string) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
  const token = getToken();
  const user = getAuthUser();

  if (!token || !user) {
  router.replace('/');
  return;
  }

  const targetPath = path || pathname;

  const allowed = canAccessPath(user.role, targetPath);

  if (!allowed) {
  router.replace('/dashboard');
  }
  }, [router, pathname, path]);
}