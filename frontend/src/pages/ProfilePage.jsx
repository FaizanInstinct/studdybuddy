import { EmailPanel } from "../components/Feedback";
import { apiFetch, notify } from "../api";
import { useEffect, useState } from "react";

// The list is intentionally small and friendly for the university-project UI.
// The backend persists the selected timezone so dashboard dates remain clear.
const timezones = ["UTC", "Asia/Karachi", "Asia/Dubai", "Europe/London", "Europe/Berlin", "America/New_York", "America/Los_Angeles", "Australia/Sydney"];
const reminderLeadOptions = [
  { value: 24, label: "24 hours before" },
  { value: 48, label: "48 hours before" },
  { value: 72, label: "72 hours before" },
  { value: 168, label: "7 days before" },
];
const emptyPassword = { current_password: "", new_password: "", confirmation: "" };

export default function ProfilePage({ onThemeChange, themeSaving, user, preferences, onPreferencesSaved, onUserSaved }) {
  const [name, setName] = useState(user?.name || "");
  const [profileLoading, setProfileLoading] = useState(false);
  const [password, setPassword] = useState(emptyPassword);
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [preferenceForm, setPreferenceForm] = useState({

    timezone: preferences?.timezone || user?.timezone || "UTC",
    daily_goal_hours: preferences?.daily_goal_hours ?? 4,
    weekly_goal_hours: preferences?.weekly_goal_hours ?? 28,
    monthly_goal_hours: preferences?.monthly_goal_hours ?? 120,
    email_deadline_reminders: Boolean(preferences?.email_deadline_reminders),
    reminder_lead_hours: preferences?.reminder_lead_hours || 24,
  });
  const [preferenceLoading, setPreferenceLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setName(user?.name || "");
    setPreferenceForm({

      timezone: preferences?.timezone || user?.timezone || "UTC",
      daily_goal_hours: preferences?.daily_goal_hours ?? 4,
      weekly_goal_hours: preferences?.weekly_goal_hours ?? 28,
      monthly_goal_hours: preferences?.monthly_goal_hours ?? 120,
      email_deadline_reminders: Boolean(preferences?.email_deadline_reminders),
      reminder_lead_hours: preferences?.reminder_lead_hours || 24,
    });
  }, [user, preferences?.timezone, preferences?.daily_goal_hours, preferences?.weekly_goal_hours, preferences?.monthly_goal_hours, preferences?.email_deadline_reminders, preferences?.reminder_lead_hours]);

  const request = async (url, options = {}) => {
    const response = await apiFetch(url, { credentials: "include", ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Unable to save your changes.");
    return payload;
  };

  const saveProfile = async (event) => {
    event.preventDefault();
    setProfileLoading(true); setError(""); 
    try {
      const payload = await request("/api/profile", { method: "PATCH", body: JSON.stringify({ name }) });
      onUserSaved?.(payload);
      notify("Profile details updated.");
    } catch (requestError) { setError(requestError.message || "Unable to update your profile."); } finally { setProfileLoading(false); }
  };

  const savePassword = async (event) => {
    event.preventDefault();
    if (password.new_password !== password.confirmation || password.new_password.length < 8 ||
        new TextEncoder().encode(password.new_password).length > 72) {
       setError("Use matching passwords with at least 8 characters and at most 72 UTF-8 bytes."); return;
    }
    setPasswordLoading(true); setError(""); 
    try {
      await request("/api/profile/password", { method: "POST", body: JSON.stringify(password) });
      setPassword(emptyPassword);
      notify("Password updated successfully.");
    } catch (requestError) { setError(requestError.message || "Unable to update your password."); } finally { setPasswordLoading(false); }
  };

  const savePreferences = async (event) => {
    event.preventDefault();
    setPreferenceLoading(true); setError(""); 
    try {
      const payload = await request("/api/preferences", {
        method: "PATCH",
        body: JSON.stringify({
          ...preferenceForm,
          daily_goal_hours: Number(preferenceForm.daily_goal_hours),
          weekly_goal_hours: Number(preferenceForm.weekly_goal_hours),
          monthly_goal_hours: Number(preferenceForm.monthly_goal_hours),
          reminder_lead_hours: Number(preferenceForm.reminder_lead_hours),
        }),
      });
      onPreferencesSaved?.(payload);
      notify("Study goals and reminder preferences saved.");
    } catch (requestError) { setError(requestError.message || "Unable to save your preferences."); } finally { setPreferenceLoading(false); }
  };

  return <div className="module-page">
    <section className="page-heading"><div><div className="eyebrow">Your account</div><h2>Make StudyBuddy feel like yours.</h2><p>Update your display details, password, study rhythm, and deadline reminder preferences.</p></div><span className="profile-status">{user?.status || "ACTIVE"}</span></section>
    {error && <div className="auth-feedback auth-feedback--error" role="alert">{error}<button className="feedback-retry" type="button" onClick={() => setError("")}>Dismiss</button></div>}

    <div className="profile-grid">
      <form className="panel module-form" onSubmit={saveProfile}><div className="eyebrow">Profile details</div><h3 className="panel-title">How you appear</h3><label>Full name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} required /></label><label>Email address<input value={user?.email || ""} readOnly aria-describedby="email-help" /><small id="email-help" className="field-help">Your sign-in email is managed as the account identity.</small></label><button className="primary-button" type="submit" disabled={profileLoading}>{profileLoading ? "Saving…" : "Save profile"}</button></form>
      <form className="panel module-form" onSubmit={savePreferences}><div className="eyebrow">Workspace preferences</div><h3 className="panel-title">Your study rhythm</h3><label>Theme<select value={preferences.theme} disabled={themeSaving || preferenceLoading} onChange={async event => {
        setError(""); 
        if (!await onThemeChange(event.target.value)) setError("Could not save theme. Please try again.");
      }}><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Timezone<select value={preferenceForm.timezone} onChange={(event) => setPreferenceForm((current) => ({ ...current, timezone: event.target.value }))}>{timezones.map((timezone) => <option key={timezone} value={timezone}>{timezone}</option>)}</select></label><div className="goal-input-grid"><label>Daily goal (hours)<input type="number" min="0.5" max="24" step="0.5" value={preferenceForm.daily_goal_hours} onChange={(event) => setPreferenceForm((current) => ({ ...current, daily_goal_hours: event.target.value }))} /></label><label>Weekly goal (hours)<input type="number" min="0.5" max="168" step="0.5" value={preferenceForm.weekly_goal_hours} onChange={(event) => setPreferenceForm((current) => ({ ...current, weekly_goal_hours: event.target.value }))} /></label><label>Monthly goal (hours)<input type="number" min="0.5" max="744" step="0.5" value={preferenceForm.monthly_goal_hours} onChange={(event) => setPreferenceForm((current) => ({ ...current, monthly_goal_hours: event.target.value }))} /></label></div><div className="preference-divider" /><div className="eyebrow">Deadline reminders</div><label className="preference-toggle"><input type="checkbox" checked={preferenceForm.email_deadline_reminders} onChange={(event) => setPreferenceForm((current) => ({ ...current, email_deadline_reminders: event.target.checked }))} /><span><strong>Email deadline reminders</strong><small className="field-help">Send reminders to {user?.email || "your account email"}. Deadlines use your selected timezone. Without a time, tasks are due at the end of the day. You’ll also get a final email within 12 hours of the deadline. In-app reminders work without email.</small></span></label><label>Send reminder<select value={preferenceForm.reminder_lead_hours} onChange={(event) => setPreferenceForm((current) => ({ ...current, reminder_lead_hours: event.target.value }))}>{reminderLeadOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label><button className="primary-button" type="submit" disabled={preferenceLoading || themeSaving}>{preferenceLoading ? "Saving…" : "Save goals & reminders"}</button></form>
      <form className="panel module-form" onSubmit={savePassword}><div className="eyebrow">Account security</div><h3 className="panel-title">Change password</h3><label>Current password<input type="password" value={password.current_password} onChange={(event) => setPassword((current) => ({ ...current, current_password: event.target.value }))} required /></label><label>New password<input type="password" minLength={8} value={password.new_password} onChange={(event) => setPassword((current) => ({ ...current, new_password: event.target.value }))} required /><small className="field-help">Use at least 8 characters.</small></label><label>Confirm new password<input type="password" minLength={8} value={password.confirmation} onChange={(event) => setPassword((current) => ({ ...current, confirmation: event.target.value }))} required /></label><button className="secondary-button" type="submit" disabled={passwordLoading}>{passwordLoading ? "Updating…" : "Update password"}</button></form>
    </div>
    <EmailPanel email={user?.email} />
  </div>;
}
