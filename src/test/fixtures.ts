import { readFileSync } from "node:fs";
import path from "node:path";
import { ProjectConfigurationManager, type LoadedProject } from "../engine/config/ProjectConfigurationManager";
import { StaticInventoryProvider } from "../platform/adapters";

export const publicDir = path.resolve(__dirname, "../../public");

export function readPublicJson<T = unknown>(relative: string): T {
  return JSON.parse(readFileSync(path.join(publicDir, relative), "utf8")) as T;
}

/** A `fetch` that serves files from `public/`, with optional per-path overrides (string body or status code). */
export function publicFetch(overrides: Record<string, unknown | number> = {}): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const raw = String(input).replace(/^\//, "");
    const url = raw.split("?")[0] ?? raw;
    if (url in overrides) {
      const override = overrides[url];
      if (typeof override === "number") return new Response("", { status: override });
      return new Response(typeof override === "string" ? override : JSON.stringify(override), { status: 200 });
    }
    try {
      return new Response(readFileSync(path.join(publicDir, url)), { status: 200 });
    } catch {
      return new Response("", { status: 404 });
    }
  }) as typeof fetch;
}

export async function loadProject(projectId = "verde", overrides: Record<string, unknown | number> = {}): Promise<LoadedProject> {
  const original = globalThis.fetch;
  globalThis.fetch = publicFetch(overrides);
  try {
    return await new ProjectConfigurationManager("/", (url) => new StaticInventoryProvider(url)).load(projectId);
  } finally {
    globalThis.fetch = original;
  }
}
