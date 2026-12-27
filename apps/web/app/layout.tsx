import { cookies } from "next/headers";
import { localeOf } from "./catalog";
import "./style.css";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = localeOf((await cookies()).get("locale")?.value);
  return (
    <html lang={locale}>
      <body>{children}</body>
    </html>
  );
}
