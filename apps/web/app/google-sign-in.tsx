"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";

type Identity = {
  initialize: (options: {
    client_id: string;
    nonce: string;
    callback: (reply: { credential: string }) => void;
  }) => void;
  renderButton: (host: HTMLElement, options: Record<string, string | number>) => void;
};

declare global {
  interface Window {
    google?: { accounts?: { id?: Identity } };
  }
}

let script: Promise<Identity> | undefined;
function loadIdentity() {
  if (!script) {
    script = new Promise<Identity>((resolve, reject) => {
      const tag = document.createElement("script");
      tag.src = "https://accounts.google.com/gsi/client";
      tag.async = true;
      function fail() {
        script = undefined;
        tag.remove();
        reject(new Error("GIS unavailable"));
      }
      tag.onerror = fail;
      tag.onload = () => {
        const id = window.google?.accounts?.id;
        if (id) resolve(id);
        else fail();
      };
      document.head.appendChild(tag);
    });
  }
  return script;
}

type Challenge = { enabled: false } | { enabled: true; clientId: string; nonce: string };

export default function GoogleSignIn({
  dark,
  onCredential,
}: {
  dark: boolean;
  onCredential: (token: string) => Promise<void>;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState("loading");
  const [version, retry] = useState(0);

  useEffect(() => {
    let active = true;
    const target = host.current!;
    const abort = new AbortController();
    const timer = window.setTimeout(() => {
      if (active) {
        active = false;
        abort.abort();
        setStatus("googleUnavailable");
      }
    }, 15000);

    async function mount() {
      const response = await fetch("/api/google/challenge", {
        method: "POST",
        headers: { "X-PlantIQ": "1" },
        cache: "no-store",
        signal: abort.signal,
      });
      if (!active) return;
      if (response.status === 429) {
        setStatus("limited");
        return;
      }
      if (!response.ok) throw new Error("Challenge unavailable");
      const config: Challenge = await response.json();
      if (!active) return;
      if (!config.enabled) {
        setStatus("googleDisabled");
        return;
      }
      const id = await loadIdentity();
      if (!active) return;
      id.initialize({
        client_id: config.clientId,
        nonce: config.nonce,
        callback: async ({ credential }) => {
          if (!active) return;
          setStatus("loading");
          await onCredential(credential);
          if (active) retry((v) => v + 1);
        },
      });
      id.renderButton(target, {
        theme: dark ? "filled_black" : "outline",
        size: "large",
        type: "standard",
        text: "signin_with",
        width: Math.min(400, Math.floor(target.clientWidth)),
        locale,
      });
      setStatus("ready");
    }
    mount()
      .catch(() => {
        if (active) setStatus("googleUnavailable");
      })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      abort.abort();
      clearTimeout(timer);
      target.replaceChildren();
    };
  }, [locale, version, onCredential, dark]);

  return (
    <div className="google-choice">
      <div ref={host} className="flex w-full justify-center" />
      {status === "loading" && <p role="status">{t("loading")}</p>}
      {status === "googleDisabled" && (
        <details>
          <summary>
            {t("googleSetup")} <ChevronDown size={15} />
          </summary>
          <ol>
            <li>
              <a
                href="https://console.cloud.google.com/auth/clients"
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("googleConsole")}
              </a>{" "}
              {t("googleWeb")}
            </li>
            <li>
              {t("googleOrigin")} <code>{window.location.origin}</code>
            </li>
            <li>
              {t("googleCommand")} <code>pwsh -NoProfile -File .\\scripts\\local.ps1 google</code>
            </li>
            <li>{t("googleReload")}</li>
          </ol>
        </details>
      )}
      {(status === "googleUnavailable" || status === "limited") && (
        <p role="status">
          {t(status)}{" "}
          <button
            type="button"
            onClick={() => {
              setStatus("loading");
              retry((v) => v + 1);
            }}
          >
            {t("retry")}
          </button>
        </p>
      )}
    </div>
  );
}
