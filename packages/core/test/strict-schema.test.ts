import { describe, it, expect } from "vitest";
import { z } from "zod";
import { Itinerary } from "../src/schemas.js";

// Proves the Itinerary zod contract converts to an OpenAI-strict-compatible JSON
// Schema BEFORE any LLM step exists (PITFALLS 3). This test uses ONLY zod's
// native converter — it adds NO `openai` (or any third-party) dependency to core
// (CORE-07). The production zod->JSON-Schema conversion lives in apps/api later;
// here we only TEST that the contract is convertible.
//
// Converter call signature used (zod 4.4.x): `z.toJSONSchema(Itinerary)`.
// This version's default output is already strict-compatible: every object gets
// `additionalProperties: false`, every property is placed in `required`, and
// `.nullable()` is emitted as an `anyOf` with a `{ type: "null" }` member (NOT a
// `default` keyword). No `target`/`io` option is required to reach strict shape.

type JsonSchemaNode = Record<string, unknown>;

/** Recursively collect every node that is an object-typed JSON Schema. */
function collectObjectNodes(node: unknown, acc: JsonSchemaNode[] = []): JsonSchemaNode[] {
  if (Array.isArray(node)) {
    for (const child of node) collectObjectNodes(child, acc);
    return acc;
  }
  if (node && typeof node === "object") {
    const obj = node as JsonSchemaNode;
    if (obj["type"] === "object") acc.push(obj);
    for (const value of Object.values(obj)) collectObjectNodes(value, acc);
  }
  return acc;
}

/** True if the `"default"` keyword appears anywhere in the schema tree. */
function hasDefaultKeyword(node: unknown): boolean {
  if (Array.isArray(node)) return node.some(hasDefaultKeyword);
  if (node && typeof node === "object") {
    const obj = node as JsonSchemaNode;
    if (Object.prototype.hasOwnProperty.call(obj, "default")) return true;
    return Object.values(obj).some(hasDefaultKeyword);
  }
  return false;
}

describe("Itinerary -> OpenAI-strict JSON Schema", () => {
  const schema = z.toJSONSchema(Itinerary) as JsonSchemaNode;
  const objectNodes = collectObjectNodes(schema);

  it("produces at least the expected nested objects (root, day, item)", () => {
    // root + day + item objects at minimum.
    expect(objectNodes.length).toBeGreaterThanOrEqual(3);
  });

  it("sets additionalProperties:false on every object node", () => {
    for (const obj of objectNodes) {
      expect(obj["additionalProperties"]).toBe(false);
    }
  });

  it("lists EVERY property in `required` for every object node", () => {
    // This is the assertion that breaks the moment someone reintroduces a
    // `.optional()` into the Itinerary schema: an optional property is omitted
    // from `required`, so the property-keys set would no longer equal required.
    for (const obj of objectNodes) {
      const props = Object.keys((obj["properties"] as JsonSchemaNode) ?? {});
      const required = (obj["required"] as string[] | undefined) ?? [];
      expect([...required].sort()).toEqual([...props].sort());
    }
  });

  it("contains no `default` keyword anywhere", () => {
    expect(hasDefaultKeyword(schema)).toBe(false);
  });
});
