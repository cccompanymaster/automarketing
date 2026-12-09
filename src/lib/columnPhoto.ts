import catalog from "./column-photos.json";

const overrides: Record<string, string> = catalog.overrides;
const descriptions: Record<string, string> = catalog.alt;
const rules = catalog.rules.map(([id, pattern]) => ({ id, pattern: new RegExp(pattern) }));

export function columnPhoto(slug: string) {
  const id = overrides[slug] ?? rules.find(({ pattern }) => pattern.test(slug))?.id ?? catalog.default;
  const base = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/assets/column-photos/${id}`;
  return { image: base + "-1200.webp?v=1", thumbnail: base + "-480.webp?v=1", alt: descriptions[id] };
}
