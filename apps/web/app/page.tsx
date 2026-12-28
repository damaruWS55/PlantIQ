import { cookies } from "next/headers";
import { catalogs, localeOf } from "./catalog";
import Portal from "./portal";

export const metadata = { title: catalogs["id-ID"].brand };

export default async function Page() {
  const jar = await cookies();
  const locale = localeOf(jar.get("locale")?.value);
  return <Portal initial={locale} initialDark={jar.get("theme")?.value !== "light"} />;
}
