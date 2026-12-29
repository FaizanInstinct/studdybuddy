import { useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import ThemeToggle from "./ThemeToggle";
import BrandLogo from "./BrandLogo";

const titles = {
  dashboard: "Study Overview",
  tasks: "Tasks",
  plans: "Study Plans",
  progress: "Progress & Analytics",
  notes: "Study Notes",
  notifications: "Notifications",
  profile: "Profile",
  admin: "Administration",
};

export default function AppShell({ activePath, onNavigate, children, user, previewMode, onLogout, theme = "light", onThemeToggle, unreadNotifications = 0, dailyGoalHours = 4 }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentDateTime, setCurrentDateTime] = useState(() => new Date());

  // Keep the header tied to the learner's current local date and time rather
  // than a fixed mockup value. The interval is cleaned up when the shell leaves
  // the page so navigation never leaves a timer running in the background.
  useEffect(() => {
    const clock = window.setInterval(() => setCurrentDateTime(new Date()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  const displayName = user?.name || "StudyBuddy learner";
  const formattedDateTime = new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(currentDateTime);

  return (
    <div className="app-shell">
      <Sidebar
        activePath={activePath}
        onNavigate={onNavigate}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        unreadNotifications={unreadNotifications}
        dailyGoalHours={dailyGoalHours}
        user={user}
      />
      <main className="main-content">
        <header className="topbar">
          <button className="mobile-menu-button" type="button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
            <span /><span /><span />
          </button>
          <div className="topbar__identity">
            <BrandLogo className="topbar-brand" />
            <div className="topbar__page-title">
              <div className="date-label" aria-live="polite" title="Current local date and time">{formattedDateTime}</div>
              <h1>{titles[activePath] || "StudyBuddy"}</h1>
            </div>
          </div>
          <div className="topbar-actions">
            <ThemeToggle theme={theme} onToggle={onThemeToggle} />
            <div className="user-chip">
              <span className="avatar">{displayName.slice(0, 2).toUpperCase()}</span>
              <span className="user-chip__name">{displayName}{previewMode ? " · Preview" : ""}</span>
            </div>
            <button className="logout-button" type="button" onClick={onLogout} aria-label="Log out of StudyBuddy"><span className="logout-button__icon" aria-hidden="true">↪</span><span>Log out</span></button>
          </div>
        </header>
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}
