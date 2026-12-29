import { useTranslations } from "next-intl";
import { ChevronDown, Sun, Moon } from "lucide-react";
import { catalogs, localeOf, type Locale } from "./catalog";

function Flag({ locale }: { locale: Locale }) {
  return (
    <svg className="flag" width="24" height="16" viewBox="0 0 30 20" aria-hidden="true">
      {locale === "id-ID" ? (
        <>
          <path className="red" d="M0 0h30v10H0z" />
          <path className="white" d="M0 10h30v10H0z" />
        </>
      ) : locale === "zh-CN" ? (
        <>
          <path className="china" d="M0 0h30v20H0z" />
          {["5 5", "10 2", "12 4", "12 7", "10 9"].map((p, i) => (
            <path
              key={p}
              transform={`translate(${p}) scale(${i ? 1 : 3})`}
              className="gold"
              d="M0 -1L.59 .81 -.95 -.31 .95 -.31 -.59 .81Z"
            />
          ))}
        </>
      ) : (
        <g transform="scale(1 .76923)">
          <path className="white" d="M0 0h30v26H0z" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect key={i} className="stripe" width="30" height="2" y={4 * i} />
          ))}
          <path className="blue" d="M0 0h13v14H0z" />
          {Array.from({ length: 50 }, (_, i) => (
            <circle
              key={i}
              className="white"
              r=".53"
              cx={1.5 + ((i % 11) % 6) * 2 + Number(i % 11 >= 6)}
              cy={1 + Math.floor(i / 11) * 3 + Number(i % 11 >= 6) * 1.5}
            />
          ))}
        </g>
      )}
    </svg>
  );
}

export default function Preferences({
  locale,
  change,
  dark,
  toggle,
}: {
  locale: Locale;
  change: (v: Locale) => void;
  dark: boolean;
  toggle: () => void;
}) {
  const t = useTranslations();
  const action = t(dark ? "light" : "dark");
  return (
    <div className="preferences">
      <button type="button" onClick={toggle} aria-label={action} title={action}>
        {dark ? <Sun size={20} /> : <Moon size={20} />}
      </button>
      <label className="lang">
        <Flag locale={locale} />
        <span aria-hidden="true">{locale.slice(-2)}</span>
        <select
          aria-label={t("language")}
          value={locale}
          onChange={(e) => change(localeOf(e.target.value))}
        >
          {Object.keys(catalogs).map((lang) => (
            <option key={lang} value={lang} aria-label={t(lang.slice(0, 2))}>
              {lang.slice(-2)}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
      </label>
    </div>
  );
}
