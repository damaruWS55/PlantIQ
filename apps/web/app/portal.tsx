"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import GoogleSignIn from "./google-sign-in";
import { NextIntlClientProvider, useFormatter, useTranslations } from "next-intl";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { catalogs, localeOf, type Locale } from "./catalog";
import Landscape from "./landscape";

type Tab = "workspace" | "audit" | "members";
type Tenant = { id: string; name: string; role: string; permissions: Tab[] };
type Session = { email: string; csrf: string; tenants: Tenant[] };
type Region = { name: string; latitude: number; longitude: number };
type Member = { email: string; role: string };
type EventRow = { time: string; role: string; action: string; allowed: boolean };
type Data = Region | Member[] | EventRow[];

class ApiError extends Error {}
function message(e: unknown) {
  return e instanceof ApiError ? e.message : "offline";
}

async function api<T>(path: string, body?: object, csrf?: string): Promise<T> {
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

function Brand() {
  const t = useTranslations();
  return (
    <div className="brand flex items-center gap-2.5">
      <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 7Q20 5 19 25Q2 25 2 7M38 2Q38 21 22 21Q21 4 38 2M37 22Q35 39 15 38Q17 23 37 22"
        />
      </svg>
      {t("brand")}
    </div>
  );
}

function Language({ locale, change }: { locale: Locale; change: (v: Locale) => void }) {
  const t = useTranslations();
  return (
    <label className="lang flex items-center">
      <Globe2 size={17} />
      <select
        aria-label={t("language")}
        value={locale}
        onChange={(e) => change(localeOf(e.target.value))}
      >
        {Object.keys(catalogs).map((lang) => (
          <option key={lang} value={lang}>
            {t(lang.slice(0, 2))}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </label>
  );
}

function Login({
  onLogin,
  problem,
  setProblem,
}: {
  onLogin: (session: Session) => void;
  problem: string;
  setProblem: (p: string) => void;
}) {
  const t = useTranslations();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const googleLogin = useCallback(
    async (credential: string) => {
      setBusy(true);
      setProblem("");
      try {
        await api("google/login", { credential });
        onLogin(await api<Session>("session"));
      } catch (e) {
        setProblem(message(e));
      } finally {
        setBusy(false);
      }
    },
    [onLogin, setProblem],
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setShow(false);
    setBusy(true);
    setProblem("");
    try {
      await api("login", values);
      onLogin(await api<Session>("session"));
    } catch (e) {
      setProblem(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-grid">
      <section className="art">
        <Landscape />
        <Brand />
        <h2>{t("hero")}</h2>
        <span className="region flex items-center gap-2">
          <MapPin size={17} />
          {t("region")}
        </span>
      </section>
      <section className="login-panel">
        <form onSubmit={submit}>
          <h1>{t("signIn")}</h1>
          <p>{t("intro")}</p>
          <GoogleSignIn onCredential={googleLogin} />
          <div className="divider">{t("localLogin")}</div>
          <label htmlFor="email">{t("email")}</label>
          <div className="field">
            <Mail size={19} />
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              maxLength={254}
              placeholder={t("placeholder")}
            />
          </div>
          <label htmlFor="password">{t("password")}</label>
          <div className="field">
            <LockKeyhole size={19} />
            <input
              id="password"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              maxLength={256}
              placeholder={t("enter")}
            />
            <button
              type="button"
              aria-label={t(show ? "hide" : "show")}
              onClick={() => setShow(!show)}
            >
              {show ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {problem && (
            <p className="error" role="alert">
              {t(problem)}
            </p>
          )}
          <button className="submit" disabled={busy}>
            {t(busy ? "loading" : "login")}
            <ArrowRight size={19} />
          </button>
          <details>
            <summary>
              <KeyRound size={16} />
              {t("help")}
              <ChevronDown size={15} />
            </summary>
            <p>{t("contact")}</p>
          </details>
        </form>
      </section>
    </main>
  );
}

function Content({ tenant, tab, expired }: { tenant: Tenant; tab: Tab; expired: () => void }) {
  const t = useTranslations();
  const fmt = useFormatter();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api<Data>("tenants/" + tenant.id + "/" + tab)
      .then((value) => {
        if (active) setData(value);
      })
      .catch((e) => {
        if (!active) return;
        if (message(e) === "session" || message(e) === "denied") expired();
        else setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [tenant.id, tab, expired]);

  if (error)
    return (
      <p role="alert" className="error">
        {t(error)}
      </p>
    );
  if (!data) return <p role="status">{t("loading")}</p>;
  if (!Array.isArray(data))
    return (
      <div className="overview">
        <article>
          <h2>{t("location")}</h2>
          <h3>
            <MapPin />
            {data.name}
          </h3>
          <p>{t("regionNote")}</p>
          <dl>
            {(["latitude", "longitude"] as const).map((key) => (
              <div key={key}>
                <dt>{t(key)}</dt>
                <dd>{fmt.number(data[key], { minimumFractionDigits: 2 })}</dd>
              </div>
            ))}
          </dl>
        </article>
        <article>
          <h2>{t("access")}</h2>
          <h3>{t(tenant.role)}</h3>
          <ul>
            {tenant.permissions.map((permission) => (
              <li key={permission}>
                <Check size={16} />
                {t(permission)}
              </li>
            ))}
          </ul>
        </article>
        <details>
          <summary>
            {t("format")} <ChevronDown size={16} />
          </summary>
          <dl>
            {[
              ["date", fmt.dateTime(new Date("2026-12-27T00:00Z"), { dateStyle: "long" })],
              ["number", fmt.number(1234.56)],
              ["currency", fmt.number(123456, { style: "currency", currency: "IDR" })],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{t(key)}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </details>
      </div>
    );
  const audit = tab === "audit";
  return (
    <div className="records">
      {audit && <p>{t("latest")}</p>}
      <div className="overflow-x-auto">
        <table aria-label={t(tab)}>
          <thead>
            <tr>
              {(audit ? ["time", "role", "action", "result"] : ["email", "role"]).map((key) => (
                <th key={key}>{t(key)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, i) => (
              <tr key={i}>
                {"email" in row ? (
                  <>
                    <td>{row.email}</td>
                    <td>{t(row.role)}</td>
                  </>
                ) : (
                  <>
                    <td>
                      {fmt.dateTime(new Date(row.time), {
                        dateStyle: "medium",
                        timeStyle: "medium",
                      })}
                    </td>
                    <td>{t(row.role)}</td>
                    <td>{t(row.action === "access" ? "eventAccess" : row.action)}</td>
                    <td>{t(row.allowed ? "allowed" : "blocked")}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Shell({
  account,
  signOut,
  expired,
}: {
  account: Session;
  signOut: () => void;
  expired: () => void;
}) {
  const t = useTranslations();
  const [id, setId] = useState(account.tenants[0]?.id);
  const [tab, setTab] = useState<Tab>("workspace");
  const [version, refresh] = useState(0);
  const active = account.tenants.find((tenant) => tenant.id === id);
  return (
    <main className="shell">
      <header>
        <Brand />
      </header>
      <section className="workspace">
        <div className="identity flex flex-wrap items-center justify-between gap-4">
          <div>
            <p>{t("demo")}</p>
            <h1>{t(tab)}</h1>
          </div>
          {active && (
            <label>
              {t("choose")}
              <select
                value={id}
                onChange={(e) => {
                  setId(e.target.value);
                  setTab("workspace");
                }}
              >
                {account.tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {!active ? (
          <p>{t("empty")}</p>
        ) : (
          <>
            <nav>
              {active.permissions.map((p) => (
                <button
                  key={p}
                  aria-current={p === tab ? "page" : undefined}
                  onClick={() => setTab(p)}
                >
                  {t(p)}
                </button>
              ))}
              <button aria-label={t("reload")} onClick={() => refresh((v) => v + 1)}>
                <RefreshCw size={16} />
              </button>
            </nav>
            <Content key={id + tab + version} tenant={active} tab={tab} expired={expired} />
          </>
        )}
        <footer className="flex flex-wrap justify-between gap-4">
          <span>{account.email}</span>
          <button onClick={signOut}>
            <LogOut size={16} />
            {t("logout")}
          </button>
        </footer>
      </section>
    </main>
  );
}

function Screen() {
  const t = useTranslations();
  const [account, setAccount] = useState<Session | null>();
  const [problem, setProblem] = useState("");
  const [expired] = useState(() => () => {
    setAccount(null);
    setProblem("session");
  });
  useEffect(() => {
    let active = true;
    api<Session>("session")
      .then((value) => {
        if (active) setAccount(value);
      })
      .catch((e) => {
        if (!active) return;
        setAccount(null);
        if (message(e) !== "session") setProblem(message(e));
      });
    return () => {
      active = false;
    };
  }, []);
  async function signOut() {
    try {
      await api("logout", {}, account?.csrf);
      setAccount(null);
      setProblem("");
    } catch (e) {
      if (message(e) === "session") expired();
      else setProblem(message(e));
    }
  }
  if (account === undefined)
    return (
      <main className="loading" role="status">
        {t("loading")}
      </main>
    );
  if (!account) return <Login problem={problem} setProblem={setProblem} onLogin={setAccount} />;
  return (
    <>
      {problem && (
        <p role="alert" className="error">
          {t(problem)}
        </p>
      )}
      <Shell account={account} signOut={signOut} expired={expired} />
    </>
  );
}

export default function Portal({ initial }: { initial: Locale }) {
  const [locale, setLocale] = useState(initial);
  function switchLocale(value: Locale) {
    document.documentElement.lang = value;
    document.cookie = "locale=" + value + "; Path=/; Max-Age=31536000; SameSite=Lax";
    setLocale(value);
  }
  return (
    <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="Asia/Jakarta">
      <Language locale={locale} change={switchLocale} />
      <Screen />
    </NextIntlClientProvider>
  );
}
