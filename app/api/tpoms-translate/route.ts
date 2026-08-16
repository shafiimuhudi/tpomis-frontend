import { NextResponse } from 'next/server';

const FALLBACK_SW: Record<string, string> = {
  Dashboard: 'Dashibodi',
  'Search anything': 'Tafuta chochote',
  Save: 'Hifadhi',
  Cancel: 'Ghairi',
  Close: 'Funga',
  Refresh: 'Sasisha',
  Add: 'Ongeza',
  Edit: 'Hariri',
  Delete: 'Futa',
  View: 'Tazama',
  Approve: 'Idhinisha',
  Reject: 'Kataa',
  Submit: 'Wasilisha',
  Pending: 'Inasubiri',
  Approved: 'Imeidhinishwa',
  Rejected: 'Imekataliwa',
  Active: 'Hai',
  Inactive: 'Haifanyi kazi',
  Suspended: 'Imesimamishwa',
  Paid: 'Imelipwa',
  Failed: 'Imeshindwa',
  Available: 'Inapatikana',
  Occupied: 'Imekaliwa',
  Reserved: 'Imehifadhiwa',
  Loading: 'Inapakia',
  'Loading...': 'Inapakia...',
  'No records found': 'Hakuna rekodi zilizopatikana',
};

function cleanText(value: unknown) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function getBackendUrl() {
  return (
  process.env.TPOMS_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  'http://localhost:3000'
  ).replace(/\/+$/, '');
}

function localFallback(texts: string[], provider = 'next-local-fallback') {
  const translations: Record<string, string> = {};
  texts.forEach((text) => {
  translations[text] = FALLBACK_SW[text] || text;
  });
  return NextResponse.json({ provider, translations });
}

export async function POST(request: Request) {
  let texts: string[] = [];

  try {
  const body = await request.json().catch(() => ({}));
  const target = cleanText(body?.target || 'sw') || 'sw';
  const source = cleanText(body?.source || 'en') || 'en';
  const context = cleanText(body?.context || 'frontend-ui') || 'frontend-ui';
  const rawTexts: string[] = Array.isArray(body?.texts)
    ? body.texts.filter((item: unknown): item is string => typeof item === 'string')
    : [];

  const cleanedTexts: string[] = rawTexts
    .map((item: string) => cleanText(item))
    .filter((item: string) => item.length > 0);

  texts = Array.from(new Set<string>(cleanedTexts)).slice(0, 200);

  if (!texts.length) {
  return NextResponse.json({ provider: 'none', translations: {} });
  }

  const response = await fetch(`${getBackendUrl()}/translations/batch`, {
  method: 'POST',
  headers: {
  'Content-Type': 'application/json',
  ...(process.env.TRANSLATION_INTERNAL_SECRET
  ? { 'x-tpoms-translation-secret': process.env.TRANSLATION_INTERNAL_SECRET }
  : {}),
  },
  body: JSON.stringify({ source, target, context, texts }),
  cache: 'no-store',
  });

  if (!response.ok) {
  return localFallback(texts, `backend-unavailable-${response.status}`);
  }

  const payload = await response.json();
  const translated = payload?.translations;

  if (!translated || typeof translated !== 'object') {
  return localFallback(texts, 'backend-invalid-response');
  }

  return NextResponse.json({
  provider: payload?.provider || 'nestjs-translations',
  translations: translated,
  });
  } catch (error) {
  return localFallback(texts, 'backend-error-fallback');
  }
}
