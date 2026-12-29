import { apiFetch } from "../api";
import { useCallback, useEffect, useMemo, useState } from "react";

const emptyDashboard = {
  stats: { active_plans: 0, total_plans: 0, completed_tasks: 0, total_tasks: 0, open_tasks: 0, study_hours: 0, current_streak: 0, weekly_percent: 0, monthly_percent: 0 },
  weekly: [],
  goal: { hours: 0, goal_hours: 4, percent: 0 },
  weekly_goal: { hours: 0, goal_hours: 28, percent: 0 },
  monthly_goal: { hours: 0, goal_hours: 120, percent: 0 },
  deadlines: [], overdue: [], overdue_count: 0,
  has_data: false,
};

function formatHours(value) {
  return `${Number(Number(value || 0).toFixed(2))}h`;
}

export default function DashboardPage({ onNavigate }) {
  const [dashboard, setDashboard] = useState(emptyDashboard);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = useCallback(async (quiet = false) => {
    if (quiet !== true) setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/api/dashboard", { credentials: "include", cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to load your live dashboard.");
      setDashboard({
        ...emptyDashboard,
        ...payload,
        stats: { ...emptyDashboard.stats, ...(payload.stats || {}) },
        goal: { ...emptyDashboard.goal, ...(payload.goal || {}) },
        weekly_goal: { ...emptyDashboard.weekly_goal, ...(payload.weekly_goal || {}) },
        monthly_goal: { ...emptyDashboard.monthly_goal, ...(payload.monthly_goal || {}) },
      });
    } catch (requestError) {
      setError(requestError.message || "Unable to load your live dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(() => { if (!document.hidden) loadDashboard(true); }, 60000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const weekly = dashboard.weekly?.length ? dashboard.weekly : emptyDashboard.weekly;
  const weeklyMax = Math.max(...weekly.map((item) => Number(item.hours || 0)), 0);
  const stats = useMemo(() => [
    { label: "Active study plans", value: dashboard.stats.active_plans, detail: `${dashboard.stats.total_plans} plan${dashboard.stats.total_plans === 1 ? "" : "s"} in your workspace`, tone: "blue" },
    { label: "Tasks completed", value: dashboard.stats.completed_tasks, detail: `${dashboard.stats.open_tasks} open task${dashboard.stats.open_tasks === 1 ? "" : "s"} remaining`, tone: "purple" },
    { label: "Study time", value: formatHours(dashboard.stats.study_hours), detail: `${formatHours(weekly.reduce((sum, item) => sum + Number(item.hours || 0), 0))} logged this week`, tone: "orange" },
    { label: "Current streak", value: `${dashboard.stats.current_streak} day${dashboard.stats.current_streak === 1 ? "" : "s"}`, detail: dashboard.stats.current_streak ? "Keep the rhythm going" : "Log a session to begin", tone: "green" },
  ], [dashboard.stats, weekly]);

  const goalText = goal => goal.hours >= goal.goal_hours ? "Goal reached" :
    formatHours(goal.goal_hours - goal.hours) + " remaining";
  const goalPercent = Number(dashboard.goal.percent || 0);
  const goalStyle = { background: `conic-gradient(var(--primary) 0 ${goalPercent}%, #dce9ff ${goalPercent}% 100%)` };
  const weeklyGoalPercent = Number(dashboard.weekly_goal.percent || 0);
  const monthlyGoalPercent = Number(dashboard.monthly_goal.percent || 0);

  return (
    <div className="dashboard-page">
      <section className="page-heading">
        <div>
          <div className="eyebrow">Your learning workspace</div>
          <h2>Make progress feel visible.</h2>
          <p>Plan focused sessions, keep your tasks moving, and build a study rhythm you can trust.</p>
        </div>
        <div className="heading-actions"><button className="secondary-button" type="button" onClick={loadDashboard} disabled={loading}>{loading ? "Refreshing…" : "Refresh dashboard"}</button><button className="primary-button" type="button" onClick={() => onNavigate("plans")}>Create study plan</button></div>
      </section>

      {error && <div className="auth-feedback auth-feedback--error" role="alert">{error}<button className="feedback-retry" type="button" onClick={loadDashboard}>Retry</button></div>}

      {loading ? <div className="inline-loading dashboard-loading">Loading your live study data…</div> : <>
        <section className="stats-grid" aria-label="Study statistics">
          {stats.map((stat) => <article className={`stat-card stat-card--${stat.tone}`} key={stat.label}><div className="stat-card__topline"><span>{stat.label}</span><span className="stat-card__dot" /></div><strong>{stat.value}</strong><small>{stat.detail}</small></article>)}
        </section>

        <section className="dashboard-grid dashboard-grid--wide">
          <article className="panel progress-panel">
            <div className="panel-header"><div><div className="eyebrow">Weekly momentum</div><h3 className="panel-title">Study time this week</h3></div><button className="text-button" type="button" onClick={() => onNavigate("progress")}>View progress</button></div>
            {dashboard.has_data ? <div className="bar-chart" aria-label="Weekly study time chart">{weekly.map((item) => { const hours = Number(item.hours || 0); const height = weeklyMax > 0 ? (hours / weeklyMax) * 100 : 0; return <div className="bar-chart__column" key={item.date}><div className="bar-track"><div className="bar-chart__bar" title={`${formatHours(hours)} on ${item.day}`} style={{ height: `${height}%` }} /></div><span>{item.day}</span></div>; })}</div> : <div className="dashboard-empty-state"><strong>No study sessions logged yet.</strong><span>Log a focused session in Progress to build your weekly momentum.</span><button className="text-button" type="button" onClick={() => onNavigate("progress")}>Log study time</button></div>}
          </article>

          <article className="panel goal-panel">
            <div className="panel-header"><div><div className="eyebrow">Today’s focus</div><h3 className="panel-title">Daily study goal</h3></div><span className="goal-percent">{goalPercent.toFixed(0)}%</span></div>
            <div className="goal-ring" style={goalStyle}><div><strong>{Number(Number(dashboard.goal.hours || 0).toFixed(2))}</strong><span>of {Number(dashboard.goal.goal_hours || 0).toFixed(1)} hours</span></div></div>
            <p className="panel-subtitle">{goalText(dashboard.goal)}</p>
            <button className="secondary-button secondary-button--full" type="button" onClick={() => onNavigate("tasks", "Due today")}>Open today’s tasks</button>
          </article>
        </section>

        <section className="goal-frequency-grid" aria-label="Goal frequency progress">
          <article className="panel goal-frequency-card">
            <div className="panel-header"><div><div className="eyebrow">Weekly rhythm</div><h3 className="panel-title">Weekly study goal</h3></div><span className="goal-percent">{weeklyGoalPercent.toFixed(0)}%</span></div>
            <div className="goal-frequency-card__metric"><strong>{formatHours(dashboard.weekly_goal.hours)}</strong><span>of {formatHours(dashboard.weekly_goal.goal_hours)} this week</span></div>
            <div className="goal-frequency-card__track" role="progressbar" aria-label="Weekly study goal progress" aria-valuenow={weeklyGoalPercent} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${weeklyGoalPercent}%` }} /></div>
            <p className="panel-subtitle">{goalText(dashboard.weekly_goal)}</p>
          </article>
          <article className="panel goal-frequency-card">
            <div className="panel-header"><div><div className="eyebrow">Monthly momentum</div><h3 className="panel-title">Monthly study goal</h3></div><span className="goal-percent">{monthlyGoalPercent.toFixed(0)}%</span></div>
            <div className="goal-frequency-card__metric"><strong>{formatHours(dashboard.monthly_goal.hours)}</strong><span>of {formatHours(dashboard.monthly_goal.goal_hours)} this month</span></div>
            <div className="goal-frequency-card__track goal-frequency-card__track--purple" role="progressbar" aria-label="Monthly study goal progress" aria-valuenow={monthlyGoalPercent} aria-valuemin="0" aria-valuemax="100"><span style={{ width: `${monthlyGoalPercent}%` }} /></div>
            <p className="panel-subtitle">{goalText(dashboard.monthly_goal)}</p>
          </article>
        </section>

        <section className="dashboard-grid dashboard-grid--wide">
          <article className="panel">
            <div className="panel-header"><div><div className="eyebrow">Stay ahead</div><h3 className="panel-title">Upcoming deadlines</h3></div><button className="text-button" type="button" onClick={() => onNavigate("tasks")}>See all tasks</button></div>
            <small className="field-help">Times shown in {dashboard.timezone || "UTC"}</small>
            {dashboard.overdue_count > 0 && <section className="late-box">
              <button type="button" className="text-button late-label" onClick={() => onNavigate("tasks", "Overdue")}>Overdue · {dashboard.overdue_count} · View all</button>
              {dashboard.overdue.map(item => <div key={item.id}><strong>{item.title}</strong><span>{item.date_label}</span></div>)}
            </section>}
            {dashboard.deadlines.length ? <div className="deadline-list">{dashboard.deadlines.map((deadline) => <div className="deadline-item" key={deadline.id}><div className="deadline-item__marker" /><div className="deadline-item__content"><strong>{deadline.title}</strong><span>{deadline.subject} · {deadline.date_label}</span></div><span className={`priority priority--${deadline.priority.toLowerCase()}`}>{deadline.priority.charAt(0) + deadline.priority.slice(1).toLowerCase()}</span></div>)}</div> : <div className="dashboard-empty-state dashboard-empty-state--compact"><strong>No upcoming deadlines.</strong><span>Add due dates to tasks and they will appear here.</span><button className="text-button" type="button" onClick={() => onNavigate("tasks")}>Open tasks</button></div>}
          </article>

          <article className="panel quote-panel"><div className="quote-mark">“</div><p>Small focused sessions become big academic progress.</p><span>— Your StudyBuddy rhythm</span><button className="secondary-button secondary-button--full" type="button" onClick={() => onNavigate("plans")}>Plan the next session</button></article>
        </section>
      </>}
    </div>
  );
}
