import { catalogs } from "./catalog";
class ApiError extends Error {}
export function message(e: unknown) {
  return e instanceof ApiError ? e.message : "offline";
}

export async function downloadZip(path: string, filename: string) {
  const response = await fetch("/api/" + path, { cache: "no-store" });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(Object.hasOwn(catalogs["en-US"], data.code) ? data.code : "fieldLoadError");
  }
  if (!response.headers.get("content-type")?.includes("application/zip"))
    throw new ApiError("fieldLoadError");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await response.blob());
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export async function api<T>(path: string, body?: object, csrf?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/" + path, {
    signal,
    cache: "no-store",
    method: body ? "POST" : "GET",
    headers: body
      ? { "Content-Type": "application/json", "X-PlantIQ": "1", "X-CSRF-Token": csrf ?? "" }
      : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  if (!response.ok)
    throw new ApiError(Object.hasOwn(catalogs["en-US"], data.code) ? data.code : "offline");
  return data;
}
