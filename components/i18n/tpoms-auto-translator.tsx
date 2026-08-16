'use client';

import { useEffect, useMemo, useRef } from 'react';

import { translateStaticText, type Language } from '@/lib/i18n';

type Props = {
  language: Language;
  rootRef: { current: HTMLElement | null };
};

type TranslationCache = Record<string, string>;

const CACHE_KEY = 'tpoms:auto-translation-cache:v1:sw';
const BATCH_SIZE = 60;
const MAX_TEXT_LENGTH = 180;
const SCAN_DEBOUNCE_MS = 180;

const UI_KEYWORDS = [
  'dashboard',
  'property',
  'properties',
  'landlord',
  'tenant',
  'occupancy',
  'payment',
  'payments',
  'tax',
  'levy',
  'withholding',
  'rental',
  'request',
  'requests',
  'available',
  'house',
  'houses',
  'unit',
  'units',
  'region',
  'council',
  'ward',
  'street',
  'road',
  'mtaa',
  'gis',
  'location',
  'locations',
  'notification',
  'notifications',
  'report',
  'reports',
  'analytics',
  'compliance',
  'alert',
  'alerts',
  'inspection',
  'inspections',
  'audit',
  'logs',
  'user',
  'users',
  'role',
  'roles',
  'status',
  'search',
  'select',
  'filter',
  'refresh',
  'submit',
  'save',
  'cancel',
  'close',
  'approve',
  'approved',
  'reject',
  'rejected',
  'pending',
  'active',
  'inactive',
  'suspended',
  'paid',
  'failed',
  'confirmed',
  'mobile',
  'money',
  'callback',
  'simulate',
  'create',
  'add',
  'edit',
  'delete',
  'view',
  'details',
  'name',
  'email',
  'phone',
  'password',
  'reference',
  'cycle',
  'amount',
  'total',
  'date',
  'created',
  'updated',
  'verification',
  'registry',
  'officer',
  'national',
  'government',
  'platform',
  'loading',
  'no records',
  'not found',
  'next',
  'previous',
  'export',
];

const ALWAYS_TRANSLATE = new Set([
  'Dashboard',
  'Search anything',
  'Save',
  'Cancel',
  'Close',
  'Refresh',
  'Add',
  'Edit',
  'Delete',
  'View',
  'Approve',
  'Reject',
  'Submit',
  'Pending',
  'Approved',
  'Rejected',
  'Active',
  'Inactive',
  'Suspended',
  'Paid',
  'Failed',
  'Available',
  'Occupied',
  'Reserved',
  'Loading...',
  'No records found',
]);

function normalizeText(value: string) {
  return value.replace(/\s+/g, ' ').trim();
}

function hasLetters(value: string) {
  return /[A-Za-z]/.test(value);
}

function looksLikeDataValue(value: string) {
  const text = normalizeText(value);
  if (!text) return true;
  if (text.length > MAX_TEXT_LENGTH) return true;
  if (/^[-+]?\d+(?:[.,]\d+)?$/.test(text)) return true;
  if (/\b(TZS|USD|EUR)\b/i.test(text)) return true;
  if (/^[A-Z0-9]{6,}$/.test(text) && !ALWAYS_TRANSLATE.has(text)) return true;
  if (/@/.test(text)) return true;
  if (/https?:\/\//i.test(text)) return true;
  if (/\+?255\d{8,}/.test(text)) return true;
  if (/\b\d{4}-\d{2}-\d{2}\b/.test(text)) return true;
  if (/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/.test(text)) return true;
  if (/^[a-f0-9-]{10,}$/i.test(text)) return true;
  if (/^TPOMS[@#: -]/i.test(text)) return true;
  if (/^[A-Z]{2,}(?:\s+[A-Z]{2,}){1,4}$/.test(text) && !ALWAYS_TRANSLATE.has(text)) return true;

  const digitCount = (text.match(/\d/g) || []).length;
  if (digitCount > 0 && digitCount / text.length > 0.35) return true;

  return false;
}

function hasUiKeyword(value: string) {
  const text = normalizeText(value).toLowerCase();
  return UI_KEYWORDS.some((keyword) => text.includes(keyword));
}

function isUiElement(element: HTMLElement | null) {
  if (!element) return false;
  const tag = element.tagName.toLowerCase();
  if (['button', 'label', 'th', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'legend', 'summary'].includes(tag)) return true;
  if (element.getAttribute('role') === 'button' || element.getAttribute('role') === 'tab') return true;
  if (element.closest('button,label,th,h1,h2,h3,h4,h5,h6,[role="button"],[role="tab"]')) return true;
  const className = typeof element.className === 'string' ? element.className : '';
  return /font-black|uppercase|tracking|placeholder|badge|title|label/i.test(className);
}

function shouldSkipElement(element: HTMLElement | null) {
  if (!element) return true;
  if (
  element.closest(
  '[data-i18n-skip="true"], [data-tpoms-auto-translator="true"], script, style, code, pre, textarea, input, select, option, svg, canvas, [contenteditable="true"]',
  )
  ) {
  return true;
  }
  return false;
}

function shouldTranslate(value: string, element: HTMLElement | null) {
  const normalized = normalizeText(value);
  if (!normalized || !hasLetters(normalized)) return false;
  if (translateStaticText('sw', normalized) !== normalized) return true;
  if (ALWAYS_TRANSLATE.has(normalized)) return true;
  if (looksLikeDataValue(normalized)) return false;
  if (isUiElement(element)) return true;
  return hasUiKeyword(normalized);
}

function readCache(): TranslationCache {
  if (typeof window === 'undefined') return {};
  try {
  const raw = window.localStorage.getItem(CACHE_KEY);
  const parsed = raw ? JSON.parse(raw) : {};
  return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
  return {};
  }
}

function writeCache(cache: TranslationCache) {
  if (typeof window === 'undefined') return;
  try {
  window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
  // Browser storage can be full/blocked. UI must continue working.
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

async function requestTranslations(texts: string[]) {
  if (!texts.length) return {} as TranslationCache;

  const response = await fetch('/api/tpoms-translate', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ source: 'en', target: 'sw', texts }),
  });

  if (!response.ok) return {} as TranslationCache;
  const payload = await response.json();
  const translated = payload?.translations;
  if (!translated || typeof translated !== 'object') return {} as TranslationCache;
  return translated as TranslationCache;
}

export function TpomsAutoTranslator({ language, rootRef }: Props) {
  const textOriginals = useRef<WeakMap<Text, string>>(new WeakMap());
  const attrOriginals = useRef<WeakMap<HTMLElement, Record<string, string>>>(new WeakMap());
  const cacheRef = useRef<TranslationCache>({});
  const pendingRef = useRef(false);
  const mountedRef = useRef(false);

  const enabled = useMemo(() => language === 'sw', [language]);

  useEffect(() => {
  mountedRef.current = true;
  cacheRef.current = readCache();
  return () => {
  mountedRef.current = false;
  };
  }, []);

  useEffect(() => {
  const root = rootRef.current;
  if (!root) return;

  let debounceTimer = 0;
  let disposed = false;

  const restoreEnglish = () => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
  acceptNode(node) {
  if (shouldSkipElement(node.parentElement)) return NodeFilter.FILTER_REJECT;
  return NodeFilter.FILTER_ACCEPT;
  },
  });

  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  for (const node of nodes) {
  const original = textOriginals.current.get(node);
  if (original && node.nodeValue !== original) node.nodeValue = original;
  }

  root.querySelectorAll<HTMLElement>('[placeholder], [title], [aria-label]').forEach((element) => {
  if (shouldSkipElement(element)) return;
  const originals = attrOriginals.current.get(element);
  if (!originals) return;
  Object.entries(originals).forEach(([attr, original]) => {
  if (element.getAttribute(attr) !== original) element.setAttribute(attr, original);
  });
  });
  };

  const applyKnownTranslations = (value: string) => {
  const normalized = normalizeText(value);
  if (!normalized) return value;

  const staticTranslated = translateStaticText('sw', normalized);
  if (staticTranslated !== normalized) return value.replace(normalized, staticTranslated);

  const cached = cacheRef.current[normalized];
  if (cached && cached !== normalized) return value.replace(normalized, cached);

  return value;
  };

  const scanAndTranslate = async () => {
  if (disposed || pendingRef.current) return;
  pendingRef.current = true;

  try {
  if (!enabled) {
  restoreEnglish();
  return;
  }

  const missing = new Set<string>();
  const textNodes: Text[] = [];

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
  acceptNode(node) {
  const element = node.parentElement;
  if (shouldSkipElement(element)) return NodeFilter.FILTER_REJECT;
  const value = node.nodeValue || '';
  const normalized = normalizeText(value);
  if (!shouldTranslate(normalized, element)) return NodeFilter.FILTER_REJECT;
  return NodeFilter.FILTER_ACCEPT;
  },
  });

  while (walker.nextNode()) textNodes.push(walker.currentNode as Text);

  for (const node of textNodes) {
  const value = node.nodeValue || '';
  const original = textOriginals.current.get(node) || value;
  textOriginals.current.set(node, original);

  const next = applyKnownTranslations(original);
  if (next !== value) node.nodeValue = next;

  const normalized = normalizeText(original);
  if (next === original && !cacheRef.current[normalized] && translateStaticText('sw', normalized) === normalized) {
  missing.add(normalized);
  }
  }

  const attrElements = Array.from(root.querySelectorAll<HTMLElement>('[placeholder], [title], [aria-label]'));
  for (const element of attrElements) {
  if (shouldSkipElement(element)) continue;
  const originals = attrOriginals.current.get(element) || {};
  for (const attr of ['placeholder', 'title', 'aria-label']) {
  const value = element.getAttribute(attr);
  if (!value) continue;
  const original = originals[attr] || value;
  if (!shouldTranslate(original, element)) continue;
  originals[attr] = original;

  const next = applyKnownTranslations(original);
  if (next !== value) element.setAttribute(attr, next);

  const normalized = normalizeText(original);
  if (next === original && !cacheRef.current[normalized] && translateStaticText('sw', normalized) === normalized) {
  missing.add(normalized);
  }
  }
  attrOriginals.current.set(element, originals);
  }

  const missingTexts = Array.from(missing).slice(0, 180);
  if (!missingTexts.length) return;

  for (const batch of chunk(missingTexts, BATCH_SIZE)) {
  if (!mountedRef.current || disposed) return;
  const translations = await requestTranslations(batch);
  let changed = false;

  for (const [source, translated] of Object.entries(translations)) {
  const normalizedSource = normalizeText(source);
  const normalizedTranslated = normalizeText(String(translated || ''));
  if (!normalizedSource || !normalizedTranslated || normalizedSource === normalizedTranslated) continue;
  cacheRef.current[normalizedSource] = normalizedTranslated;
  changed = true;
  }

  if (changed) writeCache(cacheRef.current);
  }

  if (!disposed) {
  window.setTimeout(() => {
  pendingRef.current = false;
  scanAndTranslate();
  }, 50);
  return;
  }
  } catch {
  // Auto translation must never break page rendering.
  } finally {
  pendingRef.current = false;
  }
  };

  const schedule = () => {
  window.clearTimeout(debounceTimer);
  debounceTimer = window.setTimeout(scanAndTranslate, SCAN_DEBOUNCE_MS);
  };

  schedule();

  const observer = new MutationObserver(schedule);
  observer.observe(root, {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ['placeholder', 'title', 'aria-label'],
  });

  return () => {
  disposed = true;
  window.clearTimeout(debounceTimer);
  observer.disconnect();
  };
  }, [enabled, rootRef]);

  return null;
}
