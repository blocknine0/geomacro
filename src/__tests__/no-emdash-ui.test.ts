import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name) && !/\.test\./.test(entry.name)) out.push(full);
  }
  return out;
}

describe("UI copy hygiene", () => {
  it("contains zero em-dashes across src/routes and src/components", () => {
    const files = [...walk("src/routes"), ...walk("src/components")];
    const offenders = files.filter((f) => fs.readFileSync(f, "utf8").includes("\u2014"));
    expect(offenders).toEqual([]);
  });
});
