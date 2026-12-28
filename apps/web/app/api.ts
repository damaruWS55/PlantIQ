import { catalogs } from "./catalog";
class ApiError extends Error {}
export function message(e: unknown) {
  return e instanceof ApiError ? e.message : "offline";
}

export async function api<T>(path: string, body?: object, csrf?: string): Promise<T> {
  const response = await fetch("/api/" + path, {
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
