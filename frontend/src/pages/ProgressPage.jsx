import { useEffect, useRef, useState } from "react";
import { apiFetch, notify } from "../api";
import DeleteDialog from "../components/DeleteDialog";

const hours = value => Number(Number(value || 0).toFixed(2));
const periods = ["Today", "This week", "This month", "Custom", "All time"];
const dayMs = 86400000;
const iso = ms => new Date(ms).toISOString().slice(0, 10);

function rangeFor(period, today, custom) {
  const day = Date.parse(today);
  if (period === "This week") return [iso(day - ((new Date(day).getUTCDay() + 6) % 7) * dayMs), today];
  if (period === "This month") return [today.slice(0, 8) + "01", today];
  if (period === "Custom") return custom;
  return period === "Today" ? [today, today] : ["", ""];
}

function Trend({ logs, start, end }) {
  const first = Date.parse(start || logs.at(-1)?.date);
  const last = Date.parse(end || logs[0]?.date);
  if (!Number.isFinite(first + last)) return null;
  const days = Math.round((last - first) / dayMs) + 1;
  const stride = days <= 31 ? 1 : days <= 180 ? 7 : Math.ceil(days / 24);
  const totals = Array(Math.ceil(days / stride)).fill(0);
  for (const log of logs) {
    const i = Math.floor((Date.parse(log.date) - first) / (stride * dayMs));
    if (i >= 0 && i < totals.length) totals[i] += log.hours;
  }
  const peak = Math.max(...totals, 0.01);
  return <section className="panel trend">
    <div className="panel-header"><h3 className="panel-title">Study time trend</h3>
      <span className="collection-count">{stride === 1 ? "Daily" : stride + "-day totals"}</span></div>
    <div className="trend-bars">{totals.map((value, i) => {
      const date = iso(first + i * stride * dayMs);
      const until = iso(Math.min(last, first + ((i + 1) * stride - 1) * dayMs));
      const label = date + (date === until ? "" : " – " + until) + " · " + hours(value) + " h";
      return <span key={date} className="trend-column" tabIndex={0} aria-label={label} role="img" data-label={label}>
        <i style={{height: value / peak * 100 + "%"}} />
      </span>;
    })}</div>
    <div className="trend-scale"><span>{iso(first)}</span><strong>Peak {hours(peak)} h</strong><span>{iso(last)}</span></div>
  </section>;
}

export default function ProgressPage({ timezone }) {
  const today = new Intl.DateTimeFormat("sv-SE", {timeZone: timezone || "UTC"}).format(new Date());
  const [period, setPeriod] = useState("All time");
  const [custom, setCustom] = useState([today.slice(0, 8) + "01", today]);
  const [start, end] = rangeFor(period, today, custom);
  const valid = period !== "Custom" || (start && end && start <= end && end <= today);
  const [analytics, setAnalytics] = useState({});
  const [subjects, setSubjects] = useState([]);
  const [form, setForm] = useState({ subject: "", hours: "", date: "" });
  const [pending, setPending] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const editor = useRef(null);
  const logs = analytics.sessions || [];
  const names = [...new Set([...subjects.map(s => s.name), "General study", form.subject].filter(Boolean))];
  const refresh = () => setRevision(n => n + 1);
  useEffect(() => {
    if (!valid) { setLoading(false); return; }
    const controller = new AbortController();
    const query = start ? "?" + new URLSearchParams({start, end}) : "";
    async function load() {
      setLoading(true); setError("");
      try {
        const [chart, catalog] = await Promise.all(["/api/analytics" + query, "/api/subjects"].map(async url => {
          const result = await apiFetch(url, {signal: controller.signal});
          if (!result.ok) throw new Error("Unable to load study progress. Please refresh.");
          return result.json();
        }));
        if (!controller.signal.aborted) { setAnalytics(chart); setSubjects(catalog); }
      } catch (e) { if (!controller.signal.aborted) { setError(e.message); setAnalytics({}); } }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    load();
    return () => controller.abort();
  }, [start, end, valid, revision]);

  const reset = () => setForm({ subject: "", hours: "", date: "" });
  async function save(remove = null) {
    setError("");  setSaving(true);
    const id = remove?.id || form.id;
    const day = form.date || today;
    try {
      const result = await apiFetch("/api/study-logs" + (id ? "/" + id : ""), {
        method: remove ? "DELETE" : id ? "PATCH" : "POST",
        headers: {"Content-Type": "application/json"},
        body: remove ? undefined : JSON.stringify({subject: form.subject || names[0], hours: form.hours, date: day})
      });
      const data = await result.json().catch(() => ({}));
      if (!result.ok) throw new Error(data.error || "Unable to update your study log.");
      if (!remove || id === form.id) reset();
      const outside = start && (day < start || day > end);
      notify(remove ? "Session deleted." : (id ? "Session updated." : "Session saved.") +
        (outside ? " Its date is outside the selected period." : ""));
      refresh();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  }

  return <div className="module-page">
    {pending && <DeleteDialog item={{kind:"study session", title:pending.subject + " · " + pending.date + " · " + pending.hours + " h"}}
      onCancel={() => setPending(null)} onConfirm={() => { setPending(null); save(pending); }} />}
    <section className="page-heading"><div><div className="eyebrow">Progress & analytics</div>
      <h2>Study progress</h2><p>Compare subjects and see how your study time changes.</p></div>
      <button className="secondary-button" disabled={loading} onClick={refresh}>Refresh analytics</button></section>
    <div className="workspace-filters">
      {periods.map(p => <button key={p} className="secondary-button" aria-pressed={period === p}
        onClick={() => {setPeriod(p); }}>{p}</button>)}
      {period === "Custom" && ["From", "Through"].map((label, i) => <label key={label}>{label}
        <input type="date" value={custom[i]} max={today} onChange={e => setCustom(custom.map((v,j) => i === j ? e.target.value : v))} /></label>)}
    </div>
    {!valid && <p role="alert">Choose a valid range ending today or earlier.</p>}
    {error && <div className="auth-feedback auth-feedback--error" role="alert">{error}</div>}

    {valid && !loading && <div className="metric-grid">
      {[["Study time", hours(analytics.total_hours) + " h"],["Sessions logged",logs.length],["Subjects studied",analytics.by_subject?.length || 0]].map(([label,value]) =>
        <article className="metric-card" key={label}><span>{label}</span><strong>{value}</strong></article>)}
    </div>}
    <div className="analytics-grid">
      <div className="chart-stack">{!valid ? null : loading ? <p role="status">Updating charts…</p> : <>
        {logs.length > 0 && <Trend logs={logs} start={start} end={end} />}
        <section className="panel chart-panel">
          <div className="eyebrow">{period}</div><h3 className="panel-title">Hours by subject</h3>
          {analytics.has_data ? <div className="study-chart">
            <img className="analytics-chart" src={analytics.chart_base64} alt="Study hours by subject, highest first" />
            <ul className="study-breakdown">{analytics.by_subject.map(({subject,hours:value}) =>
              <li key={subject} style={{"--share": value / analytics.by_subject[0].hours * 100 + "%"}}>
                <span>{subject}</span><strong>{hours(value)} h · {Math.round(value / analytics.total_hours * 100)}%</strong>
              </li>)}</ul>
          </div> : <p className="inline-empty">No sessions in this period.</p>}
        </section>
      </>}</div>
      <form className="module-form" ref={editor} onSubmit={e => { e.preventDefault(); save(); }}>
        <h3 className="panel-title">{form.id ? "Edit study session" : "New study session"}</h3>
        <label>Subject<select value={form.subject || names[0]} onChange={e => setForm({...form,subject:e.target.value})}>
          {names.map(name => <option key={name}>{name}</option>)}</select></label>
        <label>Hours<input type="number" required min="0.01" step="0.01" max="24" placeholder="1.5" value={form.hours}
          onChange={e => setForm({...form,hours:e.target.value})} /></label>
        <label>Date<input type="date" required max={today} value={form.date || today} onChange={e => setForm({...form,date:e.target.value})}/></label>
        <button className="primary-button" disabled={saving || loading}>{form.id ? "Save changes" : "Log study session"}</button>
        {form.id && <button type="button" className="secondary-button" disabled={saving} onClick={reset}>Cancel</button>}
      </form>
    </div>
    {valid && !loading && <section className="panel session-panel"><h3 className="panel-title">Study log · {logs.length}</h3>
      {logs.map(log => <article key={log.id} className="log-entry">
        <strong>{log.subject}</strong><span>{hours(log.hours)} h</span><time>{log.date}</time>
        <button className="action-button" disabled={saving} onClick={() => {setForm(log);  editor.current.scrollIntoView({block:"center"}); editor.current.querySelector("select").focus();}}>Edit</button>
        <button className="action-button" disabled={saving} onClick={() => setPending(log)}>Delete</button>
      </article>)}
    </section>}
  </div>;
}
