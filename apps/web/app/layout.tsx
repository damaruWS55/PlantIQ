import { cookies } from "next/headers";
import { localeOf } from "./catalog";
import "./style.css";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const jar = await cookies();
  const locale = localeOf(jar.get("locale")?.value);
  return (
    <html lang={locale} data-theme={jar.get("theme")?.value === "light" ? "light" : "dark"}>
      <body>{children}</body>
    </html>
  );
}
