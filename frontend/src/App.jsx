import { Toasts } from "./components/Feedback";
import { apiFetch, selectWorkspace } from "./api";
import { useEffect, useState } from "react";
import AppShell from "./components/AppShell";
import AuthPage from "./pages/AuthPage";
import DashboardPage from "./pages/DashboardPage";
import AdminPage from "./pages/AdminPage";
import PlanningPage from "./pages/PlanningPage";
import NotesPage from "./pages/NotesPage";
import ProgressPage from "./pages/ProgressPage";
import NotificationsPage from "./pages/NotificationsPage";
import ProfilePage from "./pages/ProfilePage";

function PlaceholderPage({ title }) {
  return (
    <section className="empty-state">
      <div className="empty-state__icon">SB</div>
      <div className="eyebrow">StudyBuddy workspace</div>
      <h2>{title} is ready for the next component milestone.</h2>
      <p>The shared shell is connected. This feature will be backed by Flask and SQLite after the visual system is complete.</p>
    </section>
  );
}

/**
 * StudyBuddy React Application Router & Global State Shell:
 * Manages authentication checking (/api/auth/me), active route navigation,
 * theme persistence, unread notification badges, and workspace layout.
 */
export default function App() {
  const [activePath, setActivePath] = useState("dashboard");
  const [taskFilter, setTaskFilter] = useState("All");
  function navigate(path, filter = "All") {
    if (currentUser) sessionStorage.setItem("studybuddy-page-" + currentUser.id, path);
    setTaskFilter(filter);
    setActivePath(path);
  }

  const [currentUser, setCurrentUser] = useState(null);
  function signIn(user) {
    if (user && !currentUser) {
      const saved = sessionStorage.getItem("studybuddy-page-" + user.id);
      if (["tasks","plans","notes","subjects","progress","notifications","profile","dashboard"].includes(saved) ||
          (saved === "admin" && user.role === "admin")) setActivePath(saved);
    }
    selectWorkspace(user);
    setCurrentUser(user);
  }
  const [previewMode, setPreviewMode] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [preferences, setPreferences] = useState({ theme: localStorage.getItem("studybuddy-theme") || "light", timezone: "UTC", daily_goal_hours: 4 });
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    if ([window.location.hash.slice(1), window.location.search].some(value => new URLSearchParams(value).has("reset_token"))) {
      setCheckingSession(false);
      return;
    }
    apiFetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const payload = await response.json();
        signIn(payload.user || null);
      })
      .catch(() => {})
      .finally(() => setCheckingSession(false));
  }, []);

  useEffect(() => {
    if (activePath === "admin" && currentUser?.role !== "admin") setActivePath("dashboard");
  }, [activePath, currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    const checkSession = () => {
      apiFetch("/api/auth/me", { credentials: "include", cache: "no-store" }).catch(() => {});
    };
    window.addEventListener("focus", checkSession);
    Promise.all([
      apiFetch("/api/preferences", { credentials: "include", cache: "no-store" }).then((response) => response.ok ? response.json() : null),
      apiFetch("/api/notifications", { credentials: "include", cache: "no-store" }).then((response) => response.ok ? response.json() : []),
    ]).then(([nextPreferences, nextNotifications]) => {
      if (cancelled) return;
      if (nextPreferences) setPreferences(nextPreferences);
      setUnreadNotifications(Array.isArray(nextNotifications) ? nextNotifications.filter((item) => !item.read).length : 0);
    }).catch(() => {});
    return () => { cancelled = true; window.removeEventListener("focus", checkSession); };
  }, [currentUser]);
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme || "light";
    localStorage.setItem("studybuddy-theme", preferences.theme || "light");
  }, [preferences.theme]);
  const [themeSaving, setThemeSaving] = useState(false);
  const handleThemeToggle = async (requested) => {
    if (themeSaving) return;
    const nextTheme = typeof requested === "string" ? requested : (preferences.theme === "light" ? "dark" : "light");
    setThemeSaving(true);
    const previous = preferences;
    setPreferences((current) => ({ ...current, theme: nextTheme }));
    try {
      const response = await apiFetch("/api/preferences", { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ theme: nextTheme }) });
      if (!response.ok) throw new Error("Unable to save theme preference.");
      const payload = await response.json();
      setPreferences(current => ({ ...current, theme: payload.theme }));
      return true;
    } catch (requestError) {
      setPreferences(current => ({ ...current, theme: previous.theme }));
      return false;
    } finally { setThemeSaving(false); }
  };
  const handleLogout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    if (currentUser) sessionStorage.removeItem("studybuddy-page-" + currentUser.id);
    signIn(null);
    setUnreadNotifications(0);
    setPreferences({ theme: preferences.theme, timezone: "UTC", daily_goal_hours: 4 });
    setPreviewMode(false);
    setActivePath("dashboard");
  };

  if (checkingSession) {
    return <main className="auth-loading"><div className="loading-orb">SB</div><p>Preparing your StudyBuddy workspace…</p></main>;
  }

  if (!currentUser && !previewMode) {
    return <AuthPage onAuthenticated={signIn} onPreview={() => setPreviewMode(true)} />;
  }

  const safePath = activePath === "admin" && currentUser?.role !== "admin" ? "dashboard" : activePath;
  const page = safePath === "dashboard"
    ? <DashboardPage onNavigate={navigate} />
    : safePath === "admin"
      ? <AdminPage user={currentUser} />
      : safePath === "plans" || safePath === "tasks"
        ? <PlanningPage initialStatus={taskFilter} timezone={preferences.timezone} mode={safePath} onNavigate={navigate} />
        : safePath === "notes" || safePath === "subjects"
          ? <NotesPage mode={safePath} onNavigate={navigate} />
          : safePath === "progress"
            ? <ProgressPage timezone={preferences.timezone} />
            : safePath === "notifications"
              ? <NotificationsPage onCountChange={setUnreadNotifications} />
              : safePath === "profile"
                ? <ProfilePage onThemeChange={handleThemeToggle} themeSaving={themeSaving} user={currentUser} preferences={preferences} onPreferencesSaved={setPreferences} onUserSaved={setCurrentUser} />
                : <PlaceholderPage title={safePath.charAt(0).toUpperCase() + safePath.slice(1)} />;

  return <AppShell key={currentUser?.id ?? "preview"} activePath={safePath} onNavigate={navigate} user={currentUser} previewMode={previewMode} onLogout={handleLogout} theme={preferences.theme} onThemeToggle={handleThemeToggle} unreadNotifications={unreadNotifications} dailyGoalHours={preferences.daily_goal_hours}><Toasts />{page}</AppShell>;
}
