import { useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Mail, LockKeyhole, KeyRound } from "lucide-react";
import { api, message } from "./api";
import Required from "./required";

export default function Recovery({
  initial,
  back,
}: {
  initial: string;
  back: (done: boolean) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [email, setEmail] = useState(initial);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [delivery, setDelivery] = useState(0);

  async function send() {
    setBusy(true);
    setError("");
    try {
      await api("password/request", { email, locale });
      setSent(true);
      setDelivery((v) => v + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sent) return send();
    const fields = new FormData(event.currentTarget);
    const password = fields.get("password");
    if (password !== fields.get("confirm")) return setError("passwordMismatch");
    setBusy(true);
    setError("");
    try {
      await api("password/reset", { email, code: fields.get("code"), password });
      back(true);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="recovery">
      <h1>{t("recover")}</h1>
      <p role="status" key={delivery}>
        {t(sent ? "codeSent" : "recoverIntro")}
      </p>
      <label htmlFor="address"><Required>{t("email")}</Required></label>
      <div className="field">
        <Mail size={18} />
        <input
          id="address"
          type="email"
          required
          autoComplete="username"
          placeholder={t("placeholder")}
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          readOnly={sent || busy}
        />
      </div>
      {sent && (
        <>
          <div className="password-line">
            <label htmlFor="code"><Required>{t("otp")}</Required></label>
            <button type="button" onClick={send} disabled={busy}>
              {t("resend")}
            </button>
          </div>
          <div className="field">
            <KeyRound size={18} />
            <input
              key={delivery}
              id="code"
              name="code"
              required
              inputMode="numeric"
              pattern="[0-9]{8}"
              maxLength={8}
              autoComplete="one-time-code"
            />
          </div>
          {(["password", "confirm"] as const).map((name) => (
            <div key={name}>
              <label htmlFor={name}>
                <Required>{t(name === "password" ? "newPassword" : "repeatPassword")}</Required>
              </label>
              <div className="field">
                <LockKeyhole size={18} />
                <input
                  type="password"
                  id={name}
                  name={name}
                  required
                  minLength={12}
                  maxLength={256}
                  autoComplete="new-password"
                  placeholder={t("passwordLength")}
                />
              </div>
            </div>
          ))}
        </>
      )}
      {error && (
        <p role="alert" className="error">
          {t(error)}
        </p>
      )}
      <button className="submit" disabled={busy}>
        {t(busy ? "loading" : sent ? "savePassword" : "sendCode")}
      </button>
      <button type="button" className="back" disabled={busy} onClick={() => back(false)}>
        <ArrowLeft size={16} />
        {t("back")}
      </button>
    </form>
  );
}
