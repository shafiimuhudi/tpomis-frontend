'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type UseIdleLogoutOptions = {
  enabled?: boolean;
  role?: string | null;
  onLogout: () => void;
  warningSeconds?: number;
};

const LAST_ACTIVITY_KEY = 'tpoms:lastActivityAt';
const DEFAULT_WARNING_SECONDS = 60;

function normalizeRole(role?: string | null) {
  return String(role || '')
  .trim()
  .toUpperCase()
  .replace(/[\s-]+/g, '_');
}

function timeoutForRoleMs(role?: string | null) {
  const normalized = normalizeRole(role);

  const sensitiveRoles = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'NATIONAL_ADMIN',
  'REGIONAL_OFFICER',
  'DISTRICT_OFFICER',
  'REGISTRY_OFFICER',
  'DATA_ENTRY_CLERK',
  'TASK_FORCE_OFFICER',
  'AUDITOR',
  'GOVT',
  ]);

  if (sensitiveRoles.has(normalized)) return 15 * 60 * 1000;
  if (normalized === 'LANDLORD' || normalized === 'TENANT') return 30 * 60 * 1000;

  return 20 * 60 * 1000;
}

function safeNow() {
  return Date.now();
}

function readLastActivity() {
  if (typeof window === 'undefined') return safeNow();

  const raw = window.localStorage.getItem(LAST_ACTIVITY_KEY);
  const parsed = raw ? Number(raw) : NaN;

  if (!Number.isFinite(parsed) || parsed <= 0) return safeNow();
  return parsed;
}

function writeLastActivity(value = safeNow()) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LAST_ACTIVITY_KEY, String(value));
}

export function useIdleLogout({
  enabled = true,
  role,
  onLogout,
  warningSeconds = DEFAULT_WARNING_SECONDS,
}: UseIdleLogoutOptions) {
  const [showWarning, setShowWarning] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(warningSeconds);
  const warningSinceRef = useRef<number | null>(null);
  const onLogoutRef = useRef(onLogout);

  useEffect(() => {
  onLogoutRef.current = onLogout;
  }, [onLogout]);

  const refreshActivity = useCallback(() => {
  if (!enabled) return;

  writeLastActivity();
  warningSinceRef.current = null;
  setShowWarning(false);
  setRemainingSeconds(warningSeconds);
  }, [enabled, warningSeconds]);

  const logoutNow = useCallback(() => {
  warningSinceRef.current = null;
  setShowWarning(false);
  setRemainingSeconds(warningSeconds);
  onLogoutRef.current();
  }, [warningSeconds]);

  useEffect(() => {
  if (!enabled || typeof window === 'undefined') return;

  if (!window.localStorage.getItem(LAST_ACTIVITY_KEY)) writeLastActivity();

  let lastActivityWrite = 0;

  const activityEvents: Array<keyof WindowEventMap> = [
  'mousemove',
  'mousedown',
  'keydown',
  'scroll',
  'touchstart',
  'click',
  ];

  const handleActivity = () => {
  const now = safeNow();

  // Throttle storage writes so normal mouse movement does not create unnecessary work.
  if (now - lastActivityWrite < 1500) return;

  lastActivityWrite = now;
  writeLastActivity(now);

  if (showWarning) {
  warningSinceRef.current = null;
  setShowWarning(false);
  setRemainingSeconds(warningSeconds);
  }
  };

  activityEvents.forEach((eventName) => {
  window.addEventListener(eventName, handleActivity, { passive: true });
  });

  const interval = window.setInterval(() => {
  const timeoutMs = timeoutForRoleMs(role);
  const now = safeNow();
  const lastActivity = readLastActivity();
  const inactiveFor = now - lastActivity;

  if (inactiveFor < timeoutMs) {
  warningSinceRef.current = null;
  if (showWarning) setShowWarning(false);
  return;
  }

  if (!warningSinceRef.current) {
  warningSinceRef.current = now;
  setShowWarning(true);
  setRemainingSeconds(warningSeconds);
  return;
  }

  const warningElapsedSeconds = Math.floor((now - warningSinceRef.current) / 1000);
  const secondsLeft = Math.max(warningSeconds - warningElapsedSeconds, 0);
  setRemainingSeconds(secondsLeft);

  if (secondsLeft <= 0) logoutNow();
  }, 1000);

  return () => {
  window.clearInterval(interval);
  activityEvents.forEach((eventName) => {
  window.removeEventListener(eventName, handleActivity);
  });
  };
  }, [enabled, logoutNow, role, showWarning, warningSeconds]);

  return {
  showIdleWarning: showWarning,
  idleRemainingSeconds: remainingSeconds,
  stayLoggedIn: refreshActivity,
  logoutNow,
  timeoutMinutes: Math.round(timeoutForRoleMs(role) / 60000),
  };
}
