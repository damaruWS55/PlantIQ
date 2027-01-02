import { cookies } from "next/headers";
import { catalogs, localeOf } from "./catalog";
import Portal from "./portal";

export const metadata = { title: catalogs["id-ID"].brand };

export default async function Page() {
  const jar = await cookies();
  const locale = localeOf(jar.get("locale")?.value);
  // Only the API authenticates the cookie. Anonymous visitors can see the form immediately.
  return <Portal initial={locale} initialDark={jar.get("theme")?.value !== "light"}
    checkSession={jar.has("__Host-plantiq") || jar.has("plantiq_local")} />;
}
