export function buildGoogleMapEmbedUrl(query: string) {
  return `https://maps.google.com/maps?q=${encodeURIComponent(
  query,
  )}&output=embed`;
}