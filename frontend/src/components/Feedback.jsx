import { useEffect, useState } from "react";
import { apiFetch } from "../api";

export function Toasts() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const timers = new Set();
    function receive({detail}) {
      const id = crypto.randomUUID?.() || Math.random();
      setItems(old => [...old.slice(-2), {...detail,id}]);
      const timer = setTimeout(() => {
        setItems(old => old.filter(i => i.id !== id));
        timers.delete(timer);
      }, 5000);
      timers.add(timer);
    }
    window.addEventListener("studybuddy-feedback", receive);
    return () => {
      window.removeEventListener("studybuddy-feedback", receive);
      timers.forEach(clearTimeout);
    };
  }, []);
  return <div className="toast-stack" aria-live="polite">{items.map(item =>
    <div key={item.id} className={"sb-toast" + (item.error ? " failed" : "")}>
      <span>{item.text}</span><button type="button" aria-label="Dismiss message"
        onClick={() => setItems(old => old.filter(i => i.id !== item.id))}>×</button>
    </div>)}</div>;
}

export function EmailPanel({email}) {
  const [rows,setRows] = useState([]);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);
  async function load() {
    try {
      const response = await apiFetch("/api/email/history");
      if (!response.ok) throw new Error("Cannot load email history.");
      setRows(await response.json());
      setError("");
    } catch(e) { setError(e.message); }
  }
  useEffect(() => { load(); }, []);
  async function test() {
    setBusy(true);
    try {
      await apiFetch("/api/email/test", {method:"POST"});
      await load();
    } catch(e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <section className="panel email-history">
    <div className="panel-header"><h3 className="panel-title">Email history</h3>
      <button className="text-button" onClick={load}>Refresh</button></div>
    <p className="panel-subtitle">Test delivery to {email}. Gmail acceptance does not guarantee inbox delivery.</p>
    <button className="secondary-button" disabled={busy} onClick={test}>{busy ? "Sending…" : "Send test email"}</button>
    {error && <p role="alert">{error}</p>}
    <div className="email-events">{rows.map(row => <div key={row.id} className="log-entry">
      <strong>{row.kind}</strong><time>{new Date(row.created_at).toLocaleString()}</time>
      <span className={row.accepted ? "field-help" : "late-label"}>{row.accepted ? "Accepted by Gmail" : "Failed"}</span>
    </div>)}</div>
    {!error && !rows.length && <p className="field-help">New email attempts will appear here.</p>}
  </section>;
}
