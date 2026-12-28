import { expect, test } from "vitest";
import { PRICING } from "./pricing";
import { storeProducts } from "./store";
import { beforeOrder, readingGuide } from "./storeAnswer";

test("every store page has a unique preparation note and one corresponding guide", () => {
  const products = storeProducts(PRICING);
  const notes = products.map(p => beforeOrder[p.id]);
  const slugs = products.map(p => readingGuide[p.id]?.[0]);
  expect(notes.every(Boolean)).toBe(true);
  expect(slugs.every(Boolean)).toBe(true);
  expect(new Set(notes).size).toBe(products.length);
  expect(new Set(slugs).size).toBe(products.length);
});
