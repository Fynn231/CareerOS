import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const appDir = join(process.cwd(), "app");

function pageFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return pageFiles(full);
    return name === "page.tsx" ? [full] : [];
  });
}

const titlePattern = /export const metadata: Metadata = \{ title: "([^"]+)" \};/;

describe("page titles", () => {
  const pages = pageFiles(appDir).filter((file) => relative(appDir, file) !== "page.tsx");

  it("gives every route except the home page its own title", () => {
    const missing = pages.filter((file) => !titlePattern.test(readFileSync(file, "utf8")));
    expect(missing.map((file) => relative(appDir, file))).toEqual([]);
  });

  it("does not reuse a title across routes", () => {
    const titles = pages.map((file) => readFileSync(file, "utf8").match(titlePattern)?.[1]);
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("appends the product name through the root layout template", () => {
    const layout = readFileSync(join(appDir, "layout.tsx"), "utf8");
    expect(layout).toContain('template: "%s | CareerOS"');
  });
});
