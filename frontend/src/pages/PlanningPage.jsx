import DeleteDialog from "../components/DeleteDialog";
import { apiFetch } from "../api";
import { useCallback, useEffect, useState } from "react";

const emptyPlan = { title: "", description: "", subject: "", start_date: "", end_date: "", status: "ACTIVE" };
const emptyTask = { title: "", subject: "", priority: "MEDIUM", due_date: "", due_time: "", completed: false, plan_id: "" };

function formatDateRange(plan) {
  if (plan.start_date && plan.end_date) return `${plan.start_date} → ${plan.end_date}`;
  if (plan.start_date) return `Starts ${plan.start_date}`;
  if (plan.end_date) return `Ends ${plan.end_date}`;
  return "No dates set";
}

function SectionTabs({ mode, onNavigate }) {
  return <div className="module-tabs" role="tablist" aria-label="Planning sections"><button role="tab" aria-selected={mode === "plans"} className={mode === "plans" ? "module-tab module-tab--active" : "module-tab"} type="button" onClick={() => onNavigate("plans")}>Study plans</button><button role="tab" aria-selected={mode === "tasks"} className={mode === "tasks" ? "module-tab module-tab--active" : "module-tab"} type="button" onClick={() => onNavigate("tasks")}>Tasks</button></div>;
}

function PlanForm({ initialPlan, onSaved, onCancel }) {
  const [form, setForm] = useState(initialPlan || emptyPlan);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retryAvailable, setRetryAvailable] = useState(false);
  const editing = Boolean(initialPlan?.id);
  useEffect(() => { setForm(initialPlan ? { ...emptyPlan, ...initialPlan } : emptyPlan); setError(""); setRetryAvailable(false); }, [initialPlan]);
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const savePlan = async () => {
    if (!form.title.trim()) { setError("Give your study plan a title."); setRetryAvailable(false); return; }
    if (form.start_date && form.end_date && form.start_date > form.end_date) { setError("End date must be on or after the start date."); setRetryAvailable(false); return; }
    setSaving(true); setError(""); setRetryAvailable(false);
    try {
      const response = await apiFetch(editing ? `/api/plans/${initialPlan.id}` : "/api/plans", { method: editing ? "PATCH" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to save study plan.");
      onSaved(payload);
      if (!editing) setForm(emptyPlan);
    } catch (requestError) { setError(requestError.message || "Unable to save study plan."); setRetryAvailable(true); } finally { setSaving(false); }
  };
  const submit = (event) => { event.preventDefault(); savePlan(); };
  return <form className="module-form" onSubmit={submit}><div className="eyebrow">{editing ? "Edit study plan" : "New study plan"}</div><h3 className="panel-title">{editing ? "Refine the milestone." : "Shape your next academic milestone."}</h3>{error && <div className="auth-feedback auth-feedback--error" role="alert">{error}{retryAvailable && <button className="feedback-retry" type="button" onClick={savePlan}>Retry</button>}</div>}<label>Plan title<input required maxLength={200} value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="e.g. Prepare for final exams" /></label><label>Description<textarea value={form.description} onChange={(event) => update("description", event.target.value)} placeholder="What will this plan help you accomplish?" rows="3" /></label><div className="form-row"><label>Subject<input list="planning-subjects" maxLength={100} value={form.subject} onChange={(event) => update("subject", event.target.value)} placeholder="Computer Science" /></label><label>Start date<input aria-label="Start date" type="date" value={form.start_date} onChange={(event) => update("start_date", event.target.value)} /></label></div><label>End date<input aria-label="End date" type="date" min={form.start_date || undefined} value={form.end_date} onChange={(event) => update("end_date", event.target.value)} /></label><div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving plan…" : editing ? "Save plan" : "Create study plan"}</button>{editing && <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Cancel</button>}</div></form>;
}

function TaskForm({ timezone, initialTask, plans, onSaved, onCancel }) {
  const [form, setForm] = useState(initialTask || emptyTask);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [retryAvailable, setRetryAvailable] = useState(false);
  const editing = Boolean(initialTask?.id);
  useEffect(() => { setForm(initialTask || emptyTask); setError(""); setRetryAvailable(false); }, [initialTask]);
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const saveTask = async () => {
    if (!form.title.trim()) { setError("Give your task a title."); setRetryAvailable(false); return; }
    setSaving(true); setError(""); setRetryAvailable(false);
    try {
      const response = await apiFetch(editing ? `/api/tasks/${initialTask.id}` : "/api/tasks", { method: editing ? "PATCH" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({title:form.title, subject:form.subject, priority:form.priority, due_date:form.due_date, due_time:form.due_time || "", plan_id:form.plan_id}) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to save task.");
      onSaved(payload);
      if (!editing) setForm(emptyTask);
    } catch (requestError) { setError(requestError.message || "Unable to save task."); setRetryAvailable(true); } finally { setSaving(false); }
  };
  const submit = (event) => { event.preventDefault(); saveTask(); };
  return <form className="module-form" onSubmit={submit}><div className="eyebrow">{editing ? "Edit task" : "New task"}</div><h3 className="panel-title">{editing ? "Keep the next action current." : "Turn intention into the next clear action."}</h3>{error && <div className="auth-feedback auth-feedback--error" role="alert">{error}{retryAvailable && <button className="feedback-retry" type="button" onClick={saveTask}>Retry</button>}</div>}<label>Task title<input required maxLength={200} value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="e.g. Review chapter three" /></label><div className="form-row"><label>Subject<input list="planning-subjects" maxLength={100} value={form.subject} onChange={(event) => update("subject", event.target.value)} placeholder="Physics" /></label><label>Due date<input type="date" value={form.due_date} onChange={(event) => setForm({...form, due_date:event.target.value, due_time:event.target.value ? form.due_time : ""})} /></label></div>
    <label>Deadline time (optional)<input type="time" disabled={!form.due_date} value={form.due_time || ""} onChange={e => update("due_time", e.target.value)} />
    <small className="field-help">{timezone} · Leave blank for end of day.</small></label><label>Study plan<select value={form.plan_id || ""} onChange={(event) => update("plan_id", event.target.value)}><option value="">No study plan</option>{plans.map((plan) => <option key={plan.id} value={plan.id}>{plan.title}</option>)}</select></label><label>Priority<select value={form.priority} onChange={(event) => update("priority", event.target.value)}><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></select></label><div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving task…" : editing ? "Save task" : "Add task"}</button>{editing && <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Cancel</button>}</div></form>;
}

export default function PlanningPage({ initialStatus = "All", timezone = "UTC", mode = "plans", onNavigate }) {
  const [subjects, setSubjects] = useState([]);
  const [plans, setPlans] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [pending, setPending] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [retryAction, setRetryAction] = useState(null);
  const [editingPlan, setEditingPlan] = useState(null);
  const [editingTask, setEditingTask] = useState(null);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [plansResponse, tasksResponse] = await Promise.all([apiFetch("/api/plans", { credentials: "include", cache: "no-store" }), apiFetch("/api/tasks", { credentials: "include", cache: "no-store" })]);
      const plansPayload = await plansResponse.json().catch(() => []);
      const tasksPayload = await tasksResponse.json().catch(() => []);
      if (!plansResponse.ok || !tasksResponse.ok) throw new Error(plansPayload.error || tasksPayload.error || "Unable to load your planning workspace.");
      setPlans(Array.isArray(plansPayload) ? plansPayload : []); setTasks(Array.isArray(tasksPayload) ? tasksPayload : []);
    } catch (requestError) { setError(requestError.message || "Unable to load your planning workspace."); } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    load();
    apiFetch("/api/subjects").then(response => response.ok ? response.json() : [])
      .then(setSubjects).catch(() => setSubjects([]));
  }, [load]);

  const deletePlan = async (id, removeTasks) => { setActionError(""); setRetryAction(null); try { const response = await apiFetch(`/api/plans/${id}?tasks=${removeTasks ? "delete" : "keep"}`, { method: "DELETE", credentials: "include" }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || "Unable to delete study plan."); setPlans((current) => current.filter((plan) => plan.id !== id)); setTasks((current) => removeTasks ? current.filter(task => task.plan_id !== id) :
      current.map(task => task.plan_id === id ? { ...task, plan_id: null, plan_title: "" } : task));
      if (editingPlan?.id === id) setEditingPlan(null);
      if (editingTask?.plan_id === id) setEditingTask(null); } catch (requestError) { setActionError(requestError.message || "Unable to delete study plan."); setRetryAction(null); } };
  const deleteTask = async (id) => { setActionError(""); setRetryAction(null); try { const response = await apiFetch(`/api/tasks/${id}`, { method: "DELETE", credentials: "include" }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || "Unable to delete task."); setTasks((current) => current.filter((task) => task.id !== id)); if (editingTask?.id === id) setEditingTask(null); } catch (requestError) { setActionError(requestError.message || "Unable to delete task."); setRetryAction(null); } };
  const toggleTask = async (task) => { setActionError(""); setRetryAction(null); try { const response = await apiFetch(`/api/tasks/${task.id}`, { method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ completed: !task.completed }) }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || "Unable to update task."); setTasks((current) => current.map((item) => item.id === task.id ? payload : item)); } catch (requestError) { setActionError(requestError.message || "Unable to update task."); setRetryAction(() => () => toggleTask(task)); } };
  const savePlan = (plan) => { setTasks(current => current.map(task => task.plan_id === plan.id ? {...task, plan_title:plan.title} : task)); setPlans((current) => current.some((item) => item.id === plan.id) ? current.map((item) => item.id === plan.id ? plan : item) : [plan, ...current]); setEditingPlan(null); };
  const saveTask = (task) => { setTasks((current) => current.some((item) => item.id === task.id) ? current.map((item) => item.id === task.id ? task : item) : [task, ...current]); setEditingTask(null); };

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(initialStatus);
  useEffect(() => setStatus(initialStatus), [initialStatus]);
  const [priority, setPriority] = useState("");
  const [sort, setSort] = useState("Newest");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: timezone || "UTC" }).format(now);
  const deadline = task => task.deadline_at ? Date.parse(task.deadline_at) : Infinity;
  const category = task => task.completed ? "Completed" : deadline(task) <= now ? "Overdue"
    : task.due_date === today ? "Due today" : task.due_date ? "Upcoming" : "No deadline";
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  const visibleTasks = tasks.filter(task => {
    const text = [task.title, task.subject, task.plan_title].join(" ").toLowerCase();
    return text.includes(search.trim().toLowerCase()) && (!priority || task.priority === priority) &&
      (status === "All" || status === category(task) || (status === "Open" && !task.completed));
  }).sort((a,b) => {
    if (sort === "Priority") return rank[a.priority] - rank[b.priority];
    if (sort === "Deadline") return deadline(a) - deadline(b) || b.id - a.id;
    if (sort === "Title") return a.title.localeCompare(b.title);
    return b.id - a.id;
  });
  const filters = <div className="workspace-filters">
    <input type="search" placeholder="Search tasks, subjects or plans" aria-label="Search tasks" value={search} onChange={e => setSearch(e.target.value)} />
    <select aria-label="Task status" value={status} onChange={e => setStatus(e.target.value)}>
      {["All", "Open", "Due today", "Overdue", "Upcoming", "No deadline", "Completed"].map(s => <option key={s}>{s}</option>)}
    </select>
    <select aria-label="Task priority" value={priority} onChange={e => setPriority(e.target.value)}>
      <option value="">All priorities</option><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option>
    </select>
    <select aria-label="Sort tasks" value={sort} onChange={e => setSort(e.target.value)}>
      {["Newest", "Deadline", "Priority", "Title"].map(s => <option key={s} value={s}>Sort by {s.toLowerCase()}</option>)}
    </select>
  </div>;

  const planContent = <><section className="page-heading"><div><div className="eyebrow">Study planning</div><h2>Give your semester a steady shape.</h2><p>Create focused plans for the milestones that matter, then keep the next action close at hand.</p></div><button className="secondary-button" type="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh workspace"}</button></section><div className="planning-grid"><PlanForm initialPlan={editingPlan} onSaved={savePlan} onCancel={() => setEditingPlan(null)} /><section className="panel collection-panel"><div className="panel-header"><div><div className="eyebrow">Your roadmap</div><h3 className="panel-title">Study plans</h3></div><span className="collection-count">{plans.length}</span></div>{loading ? <div className="inline-loading">Loading study plans…</div> : plans.length === 0 ? <div className="inline-empty"><strong>Your roadmap is ready for its first milestone.</strong><span>Create a plan to turn a large goal into a calm sequence of steps.</span></div> : <div className="plan-list">{plans.map((plan) => { const relatedTasks = tasks.filter((task) => task.plan_id === plan.id);
    const completed = relatedTasks.filter(t => t.completed).length;
    const percent = relatedTasks.length ? Math.round(100 * completed / relatedTasks.length) : 0;
    return <article className="plan-card" key={plan.id}><div className="plan-card__top"><span className="plan-card__icon">▣</span><div className="card-actions"><button className="icon-button icon-button--small" type="button" onClick={() => { setEditingPlan(plan); setActionError(""); }} aria-label={`Edit ${plan.title}`}>✎</button><button className="icon-button icon-button--small" type="button" onClick={() => setPending({ kind: "study plan", id: plan.id, title: plan.title, count: tasks.filter(task => task.plan_id === plan.id).length })} aria-label={`Delete ${plan.title}`}>×</button></div></div><h4>{plan.title}</h4><p>{plan.description || "A focused StudyBuddy milestone."}</p><div className="plan-card__meta"><span>{plan.subject || "General study"}</span><span>{formatDateRange(plan)}</span></div><div className="plan-progress">
      <span>{completed} of {relatedTasks.length} complete</span><strong>{percent}%</strong>
      <progress value={percent} max="100" aria-label={plan.title + " completion"} />
    </div><div className="plan-card__tasks"><div className="eyebrow">Plan tasks <span className="plan-card__task-count">{relatedTasks.length}</span></div>{relatedTasks.length === 0 ? <span className="plan-card__empty">No tasks assigned yet.</span> : <div className="plan-card__task-list">{relatedTasks.map((task) => <div className={task.completed ? "plan-task plan-task--completed" : "plan-task"} key={task.id}><span className="plan-task__check">{task.completed ? "✓" : "•"}</span><span>{task.title}</span></div>)}</div>}</div></article>; })}</div>}</section></div></>;

  const taskContent = <><section className="page-heading"><div><div className="eyebrow">Task rhythm</div><h2>Make the next action obvious.</h2><p>Capture assignments, reviews, and small study actions so progress never depends on memory alone.</p></div><button className="secondary-button" type="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh tasks"}</button></section><div className="planning-grid"><TaskForm timezone={timezone} initialTask={editingTask} plans={plans} onSaved={saveTask} onCancel={() => setEditingTask(null)} /><section className="panel collection-panel"><div className="panel-header"><div><div className="eyebrow">Today and beyond</div><h3 className="panel-title">Your tasks</h3></div><span className="collection-count">{tasks.filter((task) => !task.completed).length} open</span></div>{filters}{loading ? <div className="inline-loading">Loading tasks…</div> : tasks.length === 0 ? <div className="inline-empty"><strong>No tasks yet.</strong><span>Add the next action for your current study plan.</span></div> : <div className="task-list">{!visibleTasks.length && <p role="status">No tasks match these filters.</p>}{visibleTasks.map((task) => <article className={task.completed ? "task-card task-card--completed" : "task-card"} key={task.id}><button className="task-check" type="button" onClick={() => toggleTask(task)} aria-label={task.completed ? `Reopen ${task.title}` : `Complete ${task.title}`}>{task.completed ? "✓" : ""}</button><div className="task-card__content"><strong>{task.title}</strong><span>{task.subject || "General study"}{task.plan_title ? ` · ${task.plan_title}` : " · Unassigned"}{task.due_date ? ` · Due ${task.due_date} ${task.due_time || ""}` : ""}</span><small className={category(task) === "Overdue" ? "late-label" : "field-help"}>{category(task)}</small></div><span className={`priority priority--${task.priority.toLowerCase()}`}>{task.priority.charAt(0) + task.priority.slice(1).toLowerCase()}</span><div className="card-actions"><button className="icon-button icon-button--small" type="button" onClick={() => { setEditingTask(task); setActionError(""); }} aria-label={`Edit ${task.title}`}>✎</button><button className="icon-button icon-button--small" type="button" onClick={() => setPending({ kind: "task", id: task.id, title: task.title })} aria-label={`Delete ${task.title}`}>×</button></div></article>)}</div>}</section></div></>;

  return <div className="module-page">{pending && <DeleteDialog item={pending} onCancel={() => setPending(null)} onConfirm={removeTasks => {
    setPending(null);
    if (pending.kind === "task") deleteTask(pending.id);
    else deletePlan(pending.id, removeTasks);
  }} />}<datalist id="planning-subjects">{subjects.map(subject => <option key={subject.id} value={subject.name} />)}</datalist><SectionTabs mode={mode} onNavigate={onNavigate} />{(error || actionError) && <div className="auth-feedback auth-feedback--error" role="alert">{error || actionError}{actionError && retryAction && <button className="feedback-retry" type="button" onClick={retryAction}>Retry</button>}<button className="feedback-dismiss" type="button" onClick={() => { setError(""); setActionError(""); setRetryAction(null); }}>Dismiss</button></div>}{mode === "plans" ? planContent : taskContent}</div>;
}
