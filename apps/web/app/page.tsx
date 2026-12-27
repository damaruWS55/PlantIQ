import { cookies } from "next/headers";
import { catalogs, localeOf } from "./catalog";
import Portal from "./portal";

export const metadata = { title: catalogs["id-ID"].brand };

export default async function Page() {
  const locale = localeOf((await cookies()).get("locale")?.value);
  return <Portal initial={locale} />;
}
