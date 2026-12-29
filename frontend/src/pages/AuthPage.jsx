import { useState } from "react";
import BrandLogo from "../components/BrandLogo";

const blankForm = { name: "", email: "", password: "", confirmation: "" };

export default function AuthPage({ onAuthenticated, onPreview }) {
  const resetToken = new URLSearchParams(window.location.hash.slice(1)).get("reset_token") || new URLSearchParams(window.location.search).get("reset_token") || "";
  const [mode, setMode] = useState(resetToken ? "reset" : "login");
  const [form, setForm] = useState(blankForm);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const updateField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const selectMode = (nextMode) => {
    setMode(nextMode);
    setMessage("");
    setError("");
    setForm(blankForm);
  };
  const returnToLogin = () => {
    window.history.replaceState({}, document.title, window.location.pathname);
    selectMode("login");
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");

    if (mode !== "forgot" && new TextEncoder().encode(form.password).length > 72) {
      setError("Passwords must fit within 72 UTF-8 bytes."); setBusy(false); return;
    }
    if (mode === "reset" && form.password !== form.confirmation) {
      setError("The passwords do not match."); setBusy(false); return;
    }
    if (mode === "register" && !form.name.trim()) {
      setError("Please enter your full name.");
      setBusy(false);
      return;
    }
    if ((mode === "login" || mode === "register" || mode === "forgot") && !form.email.trim()) {
      setError("Email address is required.");
      setBusy(false);
      return;
    }
    if ((mode === "login" || mode === "register") && !form.password) {
      setError("Password is required.");
      setBusy(false);
      return;
    }
    if (mode === "reset" && (!form.password || !form.confirmation)) {
      setError("Enter and confirm your new password.");
      setBusy(false);
      return;
    }

    const requestByMode = {
      login: { url: "/api/auth/login", body: { email: form.email, password: form.password } },
      register: { url: "/api/auth/register", body: { name: form.name, email: form.email, password: form.password } },
      forgot: { url: "/api/auth/password-reset/request", body: { email: form.email } },
      reset: { url: "/api/auth/password-reset/confirm", body: { token: resetToken, new_password: form.password, confirmation: form.confirmation } },
    };

    try {
      const requestDetails = requestByMode[mode];
      const response = await fetch(requestDetails.url, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestDetails.body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "We could not complete that request.");

      if (mode === "register") {
        setMessage(payload.message || "Registration received. An administrator must approve your account before sign-in.");
        setMode("login");
        setForm({ ...blankForm, email: form.email });
      } else if (mode === "login") {
        onAuthenticated(payload.user);
      } else if (mode === "forgot") {
        setMessage(payload.message || "If an account matches that email address, a reset link has been sent.");
      } else {
        window.history.replaceState({}, document.title, window.location.pathname);
        setMode("login");
        setForm(blankForm);
        setMessage(payload.message || "Your password has been reset. You can now sign in.");
      }
    } catch (requestError) {
      setError(requestError.message || "Unable to connect to StudyBuddy right now.");
    } finally {
      setBusy(false);
    }
  };

  const isPasswordRecovery = mode === "forgot" || mode === "reset";
  const heading = mode === "login" ? "Welcome back" : mode === "register" ? "Start your study rhythm" : mode === "forgot" ? "Reset your password" : "Choose a new password";
  const subheading = mode === "login"
    ? "Sign in to continue your study plan."
    : mode === "register"
      ? "Create an account and wait for administrator approval."
      : mode === "forgot"
        ? "Enter your account email and we will send a secure reset link."
        : "Set a new password for your StudyBuddy account.";

  return (
    <main className="auth-page">
      <section className="auth-intro">
        <BrandLogo />
        <div className="auth-intro__copy">
          <div className="eyebrow">Your learning workspace</div>
          <h1>Make progress feel visible.</h1>
          <p>Organize your plans, focus your time, and build a study rhythm you can trust.</p>
          <div className="auth-quote">“Small focused sessions become big academic progress.”</div>
        </div>
        <div className="auth-intro__footer">StudyBuddy academic planner</div>
      </section>

      <section className="auth-card-wrap">
        <div className="auth-card">
          <div className="auth-card__heading">
            <div className="eyebrow">{isPasswordRecovery ? "Account recovery" : "StudyBuddy account"}</div>
            <h2>{heading}</h2>
            <p>{subheading}</p>
          </div>

          {!isPasswordRecovery && (
            <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
              <button className={mode === "login" ? "auth-tab auth-tab--active" : "auth-tab"} type="button" onClick={() => selectMode("login")} role="tab" aria-selected={mode === "login"}>Sign in</button>
              <button className={mode === "register" ? "auth-tab auth-tab--active" : "auth-tab"} type="button" onClick={() => selectMode("register")} role="tab" aria-selected={mode === "register"}>Create account</button>
            </div>
          )}

          {message && <div className="auth-feedback auth-feedback--success" role="status">{message}</div>}
          {error && <div className="auth-feedback auth-feedback--error" role="alert">{error}</div>}

          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === "register" && <label>Full name<input maxLength={120} value={form.name} onChange={(event) => updateField("name", event.target.value)} placeholder="Your name" autoComplete="name" /></label>}
            {mode !== "reset" && <label>Email address<input maxLength={120} value={form.email} onChange={(event) => updateField("email", event.target.value)} placeholder="you@example.com" type="email" autoComplete="email" /></label>}
            {mode !== "forgot" && <label>{mode === "reset" ? "New password" : "Password"}<input value={form.password} onChange={(event) => updateField("password", event.target.value)} placeholder="At least 8 characters" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={8} /></label>}
            {mode === "reset" && <label>Confirm new password<input value={form.confirmation} onChange={(event) => updateField("confirmation", event.target.value)} placeholder="Repeat your new password" type="password" autoComplete="new-password" minLength={8} /></label>}
            <button className="primary-button auth-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Save new password"}</button>
          </form>

          {mode === "login" && <button className="auth-text-button" type="button" onClick={() => selectMode("forgot")}>Forgot your password?</button>}
          {isPasswordRecovery && <button className="auth-text-button" type="button" onClick={returnToLogin}>Return to sign in</button>}

          {!isPasswordRecovery && <>
            <div className="auth-divider"><span>or</span></div>
            <button className="secondary-button secondary-button--full" type="button" onClick={onPreview}>Continue to preview dashboard</button>
            <p className="auth-note">Email/password accounts remain pending until an administrator approves them from the Administration dashboard.</p>
          </>}
        </div>
      </section>
    </main>
  );
}
