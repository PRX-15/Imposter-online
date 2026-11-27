import { describe, expect, it } from "vitest";
import { WORD_DATABASE, CATEGORY_NAMES, WORD_COUNT } from "./words.js";

describe("bilingual word database",()=>{
 it("contains non-empty category and word data",()=>{expect(CATEGORY_NAMES.length).toBeGreaterThan(0);expect(WORD_COUNT).toBeGreaterThan(0);expect(WORD_DATABASE.length).toBe(WORD_COUNT);});
 it("keeps all English and Hindi fields populated",()=>{for(const entry of WORD_DATABASE){expect(entry.word.trim()).not.toBe("");expect(entry.word_hi.trim()).not.toBe("");expect(entry.category.trim()).not.toBe("");expect(entry.category_hi.trim()).not.toBe("");}});
 it("has unique English/Hindi pairs within categories",()=>{const keys=WORD_DATABASE.map(entry=>entry.category+"|"+entry.word.toLocaleLowerCase());expect(new Set(keys).size).toBe(keys.length);});
 it("has a category translation for every database category",()=>{expect(new Set(WORD_DATABASE.map(entry=>entry.category)).size).toBe(CATEGORY_NAMES.length);});
});
