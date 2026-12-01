import { describe, expect, it } from "vitest";
import { WORD_DATABASE, CATEGORY_NAMES, WORD_COUNT } from "./words.js";

describe("bilingual word database",()=>{
 it("contains non-empty category and word data",()=>{expect(CATEGORY_NAMES.length).toBeGreaterThan(0);expect(WORD_COUNT).toBeGreaterThan(0);expect(WORD_DATABASE.length).toBe(WORD_COUNT);});
 it("keeps all English and Hindi fields populated",()=>{for(const entry of WORD_DATABASE){expect(entry.word.trim()).not.toBe("");expect(entry.word_hi.trim()).not.toBe("");expect(entry.category.trim()).not.toBe("");expect(entry.category_hi.trim()).not.toBe("");}});
 it("has unique English/Hindi pairs within categories",()=>{const keys=WORD_DATABASE.map(entry=>entry.category+"|"+entry.word.toLocaleLowerCase());expect(new Set(keys).size).toBe(keys.length);});
 it("has a category translation for every database category",()=>{expect(new Set(WORD_DATABASE.map(entry=>entry.category)).size).toBe(CATEGORY_NAMES.length);});
 it("keeps a broad word pool suitable for repeated rematches",()=>{expect(WORD_COUNT).toBeGreaterThanOrEqual(800);expect(CATEGORY_NAMES.length).toBeGreaterThanOrEqual(30);});
 it("uses exactly one Hindi translation per English category",()=>{for(const category of CATEGORY_NAMES){const translations=new Set(WORD_DATABASE.filter(entry=>entry.category===category).map(entry=>entry.category_hi));expect(translations.size).toBe(1);}});
});
