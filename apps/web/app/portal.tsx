"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import GoogleSignIn from "./google-sign-in";
import { NextIntlClientProvider, useFormatter, useTranslations } from "next-intl";
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  MapPin,
} from "lucide-react";
import { catalogs, type Locale } from "./catalog";
import Landscape from "./landscape";
import Recovery from "./recovery";
import Preferences from "./preferences";
import { api, message } from "./api";
import Required from "./required";
import FieldWorkspace from "./field-workspace";

type Tab =
  | "workspace"
  | "audit"
  | "members"
  | "weatherSummary"
  | "weatherData"
  | "weatherExport"
  | "sites"
  | "siteWrite"
  | "siteExport";
type Tenant = { id: string; name: string; role: string; permissions: Tab[]; region?: Region };
type Session = { email: string; csrf: string; tenants: Tenant[] };
async function signIn(path: string, values: object) {
  const result = await api<Session | {ok: true}>(path, values);
  // Keep login working during a rolling release with the earlier API.
  return "tenants" in result ? result : api<Session>("session");
}
type Region = { name: string; latitude: number; longitude: number };
type Member = { email: string; role: string };
type EventRow = { time: string; role: string; action: string; allowed: boolean };
type Data = Member[] | EventRow[];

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

function Login({
  dark,
  onLogin,
  problem,
  setProblem,
}: {
  dark: boolean;
  onLogin: (session: Session) => void;
  problem: string;
  setProblem: (p: string) => void;
}) {
  const t = useTranslations();
  const [recovery, setRecovery] = useState(false);
  const [done, setDone] = useState(false);
  const [email, setEmail] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const googleLogin = useCallback(
    async (credential: string) => {
      setBusy(true);
      setProblem("");
      try {
        onLogin(await signIn("google/login", { credential }));
      } catch (e) {
        setProblem(message(e));
      } finally {
        setBusy(false);
      }
    },
    [onLogin, setProblem],
  );
  async function retryConnection() {
    setBusy(true);
    try {
      onLogin(await api<Session>("session"));
      setProblem("");
    } catch (e) {
      const reason = message(e);
      setProblem(reason === "session" ? "" : reason);
    } finally {
      setBusy(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setShow(false);
    setDone(false);
    setBusy(true);
    setProblem("");
    try {
      onLogin(await signIn("login", values));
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
        {recovery ? (
          <Recovery
            initial={email}
            back={(success) => {
              setRecovery(false);
              setDone(success);
            }}
          />
        ) : (
          <form onSubmit={submit}>
            <h1>{t("signIn")}</h1>
            <p>{t("intro")}</p>
            {problem === "offline" ? (
              <p className="error login-offline" role="alert">
                {t("offline")}
                <button type="button" disabled={busy} onClick={retryConnection}>
                  {t("retry")}
                </button>
              </p>
            ) : (
              <>
                <GoogleSignIn dark={dark} onCredential={googleLogin} />
                <div className="divider">{t("localLogin")}</div>
              </>
            )}
            {done && (
              <p role="status" className="success">
                {t("resetDone")}
              </p>
            )}
            <label htmlFor="email"><Required>{t("email")}</Required></label>
            <div className="field">
              <Mail size={19} />
              <input
                id="email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="username"
                required
                maxLength={254}
                placeholder={t("placeholder")}
              />
            </div>
            <div className="password-line">
              <label htmlFor="password"><Required>{t("password")}</Required></label>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setProblem("");
                  setShow(false);
                  setRecovery(true);
                }}
              >
                {t("forgot")}
              </button>
            </div>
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
            {problem && problem !== "offline" && (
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
        )}
      </section>
    </main>
  );
}

function GmailAccess({ tenant, csrf, added }: {
  tenant: Tenant;
  csrf: string;
  added: (member: Member) => void;
}) {
  const t = useTranslations();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [saved, setSaved] = useState("");
  const email = address.trim().toLowerCase();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setSaved("");
    if (!/^[a-z0-9]+([.][a-z0-9]+)*@gmail[.]com$/.test(email)) {
      setFailure("memberGmailOnly");
      return;
    }
    if (!window.confirm(t("memberConfirm", { email, organization: tenant.name }))) return;
    setBusy(true);
    setFailure("");
    try {
      const member = await api<Member>("tenants/" + tenant.id + "/members", { email }, csrf);
      added(member);
      setSaved(email);
      setAddress("");
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="member-invite" onSubmit={submit}>
      <label htmlFor="gmail"><Required>{t("memberGmail")}</Required></label>
      <p id="member-help">{t("memberHint", { organization: tenant.name })}</p>
      <div>
        <input type="email" id="gmail" autoComplete="off" autoCapitalize="none"
          required maxLength={254} value={address} disabled={busy}
          aria-describedby="member-help" onChange={(event) => {
            setAddress(event.target.value);
            setFailure("");
            setSaved("");
          }} />
        <button className="field-primary" disabled={busy || !email}>
          {t(busy ? "grSaving" : "memberAdd")}
        </button>
      </div>
      {failure && <p role="alert" className="error">{t(failure)}</p>}
      {saved && <p role="status">{t("memberSaved", { email: saved, organization: tenant.name })}</p>}
    </form>
  );
}

function Content({
  tenant,
  tab,
  expired,
  csrf,
}: {
  tenant: Tenant;
  tab: "members" | "audit";
  expired: () => void;
  csrf: string;
}) {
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
  const audit = tab === "audit";
  return (
    <div className="records">
      {!audit && tenant.role === "admin" && (
        <GmailAccess tenant={tenant} csrf={csrf} added={(member) =>
          setData([member, ...(data as Member[])])} />
      )}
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

function RegionSummary({ tenant, data }: { tenant: Tenant; data: Region }) {
  const t = useTranslations();
  const fmt = useFormatter();
  return (
    <details className="field-reference">
      <summary>
        {t("location")} <ChevronDown size={16} />
      </summary>
      <div className="field-reference-body">
        <p>
          {data.name} · {t(tenant.role)}
        </p>
        <p>{t("regionNote")}</p>
        <dl>
          {(["latitude", "longitude"] as const).map((key) => (
            <div key={key}>
              <dt>{t(key)}</dt>
              <dd>{fmt.number(data[key], { minimumFractionDigits: 2 })}</dd>
            </div>
          ))}
        </dl>
        <h3>{t("format")}</h3>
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
      </div>
    </details>
  );
}

function ScopedWorkspace({
  csrf,
  header,
  tenant,
  expired,
  account,
  signOut,
  scopeControls,
}: {
  tenant: Tenant;
  csrf: string;
  expired: () => void;
  account: string;
  signOut: () => void;
  scopeControls: React.ReactNode;
  header: React.ReactNode;
}) {
  const [region, setRegion] = useState<Region | undefined>(tenant.region);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(tenant.region ? "ready" : "loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (tenant.region && attempt === 0) return;
    let active = true;
    api<Region>("tenants/" + tenant.id + "/workspace")
      .then((value) => {
        if (active) {
          setRegion(value);
          setStatus("ready");
        }
      })
      .catch((reason) => {
        if (!active) return;
        if (message(reason) === "session" || message(reason) === "denied") expired();
        else setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [tenant.id, tenant.region, expired, attempt]);

  return (
    <FieldWorkspace
      csrf={csrf}
      header={header}
      organization={tenant.name}
      tenantId={tenant.id}
      permissions={tenant.permissions}
      allowed={tenant.permissions.filter((p) => p === "audit" || p === "members")}
      status={status}
      retry={() => {
        setStatus("loading");
        setAttempt((value) => value + 1);
      }}
      adminContent={(page) => <Content key={page} tenant={tenant} tab={page} expired={expired} csrf={csrf} />}
      scopeControls={scopeControls}
      signOut={signOut}
      account={account}
      regionSummary={region && <RegionSummary tenant={tenant} data={region} />}
    />
  );
}

function Shell({
  preferences,
  account,
  signOut,
  expired,
}: {
  account: Session;
  preferences: React.ReactNode;
  signOut: () => void;
  expired: () => void;
}) {
  const t = useTranslations();
  const [id, setId] = useState(account.tenants[0]?.id);
  const [switched, setSwitched] = useState(false);
  const active = account.tenants.find((tenant) => tenant.id === id);
  const header = (
    <>
      <Brand />
      <span className="demo">{t("demo")}</span>
      {preferences}
    </>
  );
  return (
    <main className="shell field-workspace">
      {active ? (
        <ScopedWorkspace
          csrf={account.csrf}
          header={header}
          key={account.email + ":" + active.id}
          tenant={switched ? { ...active, region: undefined } : active}
          expired={expired}
          account={account.email}
          signOut={signOut}
          scopeControls={
            <label>
              {t("choose")}
              <select value={id} onChange={(e) => { setSwitched(true); setId(e.target.value); }}>
                {account.tenants.map((tenant) => (
                  <option key={tenant.id} value={tenant.id}>
                    {tenant.name}
                  </option>
                ))}
              </select>
            </label>
          }
        />
      ) : (
        <div>
          <header>{header}</header>
          <div className="field-empty">
            <p>{t("empty")}</p>
            <button type="button" className="field-action" onClick={signOut}>
              {t("logout")}
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function Screen({ dark, preferences, checkSession }: { dark: boolean; preferences: React.ReactNode; checkSession: boolean }) {
  const t = useTranslations();
  const [account, setAccount] = useState<Session | null | undefined>(checkSession ? undefined : null);
  const [problem, setProblem] = useState("");
  const [expired] = useState(() => () => {
    setAccount(null);
    setProblem("session");
  });
  useEffect(() => {
    if (!checkSession) return;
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
  }, [checkSession]);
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
  if (!account)
    return (
      <>
        {preferences}
        <Login dark={dark} problem={problem} setProblem={setProblem} onLogin={setAccount} />
      </>
    );
  return (
    <>
      {problem && (
        <p role="alert" className="error">
          {t(problem)}
        </p>
      )}
      <Shell preferences={preferences} account={account} signOut={signOut} expired={expired} />
    </>
  );
}

export default function Portal({
  initial,
  initialDark,
  checkSession,
}: {
  initial: Locale;
  initialDark: boolean;
  checkSession: boolean;
}) {
  const [dark, setDark] = useState(initialDark);
  function toggle() {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    document.cookie = "theme=" + theme + "; Path=/; Max-Age=31536000; SameSite=Lax";
    setDark(!dark);
  }
  const [locale, setLocale] = useState(initial);
  function switchLocale(value: Locale) {
    document.documentElement.lang = value;
    document.cookie = "locale=" + value + "; Path=/; Max-Age=31536000; SameSite=Lax";
    setLocale(value);
  }
  return (
    <NextIntlClientProvider locale={locale} messages={catalogs[locale]} timeZone="Asia/Jakarta">
      <Screen
        checkSession={checkSession}
        dark={dark}
        preferences={
          <Preferences locale={locale} change={switchLocale} dark={dark} toggle={toggle} />
        }
      />
    </NextIntlClientProvider>
  );
}
