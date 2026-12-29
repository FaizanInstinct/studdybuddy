import BrandLogo from "./BrandLogo";

const navigation = [
  { label: "Dashboard", path: "dashboard", icon: "⌂" },
  { label: "Tasks", path: "tasks", icon: "✓" },
  { label: "Study Plans", path: "plans", icon: "▣" },
  { label: "Progress", path: "progress", icon: "◔" },
  { label: "Notes", path: "notes", icon: "▤" },
  { label: "Notifications", path: "notifications", icon: "♧" },
  { label: "Profile", path: "profile", icon: "◉" },
  { label: "Administration", path: "admin", icon: "⚙" },
];

export default function Sidebar({ activePath, onNavigate, isOpen, onClose, unreadNotifications = 0, dailyGoalHours = 4, user }) {
  const visibleNavigation = user?.role === "admin" ? navigation : navigation.filter((item) => item.path !== "admin");
  return (
    <>
      {isOpen && <button className="sidebar-backdrop" type="button" onClick={onClose} aria-label="Close navigation" />}
      <aside className={`sidebar ${isOpen ? "sidebar--open" : ""}`}>
        <div className="sidebar-brand">
          <BrandLogo />
        </div>
        <nav className="sidebar-nav" aria-label="Primary navigation">
          {visibleNavigation.map((item) => (
            <button
              className={`nav-item ${activePath === item.path ? "nav-item--active" : ""}`}
              type="button"
              key={item.path}
              onClick={() => {
                onNavigate(item.path);
                onClose?.();
              }}
            >
              <span className="nav-item__icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>{item.path === "notifications" && unreadNotifications > 0 && <span className="nav-item__badge">{unreadNotifications > 9 ? "9+" : unreadNotifications}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-goal">
          <div className="eyebrow">Daily study goal</div>
          <h3>{Number(dailyGoalHours || 0).toFixed(1)}h daily focus goal.</h3>
          <p>Small, focused blocks add up to progress you can trust.</p>
          <div className="goal-track"><span style={{ width: "58%" }} /></div>
        </div>
        <div className="sidebar-user">
          <div className="avatar avatar--small">SB</div>
          <div>
            <strong>{user?.name || "StudyBuddy learner"}</strong>
            <span>{unreadNotifications ? `${unreadNotifications} unread update${unreadNotifications === 1 ? "" : "s"}` : "Ready to focus"}</span>
          </div>
        </div>
      </aside>
    </>
  );
}
