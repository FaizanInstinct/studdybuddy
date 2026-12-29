import DeleteDialog from "../components/DeleteDialog";
import { apiFetch, notify } from "../api";
import { useCallback, useEffect, useState } from "react";

const kindIcon = { deadline: "!", reminder: "◷", success: "✓", info: "i" };

export default function NotificationsPage({ onCountChange }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [reminderLoading, setReminderLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/api/notifications", { credentials: "include", cache: "no-store" });
      const payload = await response.json().catch(() => []);
      if (!response.ok) throw new Error(payload.error || "Unable to load notifications.");
      const next = Array.isArray(payload) ? payload : [];
      setNotifications(next);
      onCountChange?.(next.filter((item) => !item.read).length);
    } catch (requestError) {
      setError(requestError.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [onCountChange]);

  useEffect(() => { load(); }, [load]);

  const updateNotification = async (body) => {
    setUpdating(true);
    setError("");
    
    try {
      const response = await apiFetch("/api/notifications", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to update notifications.");
      notify(body.mark_all_read ? "All notifications marked as read." : body.read ? "Notification marked as read." : "Notification marked as unread.");
      await load();
    } catch (requestError) {
      setError(requestError.message || "Unable to update notifications.");
    } finally {
      setUpdating(false);
    }
  };

  const sendReminders = async () => {
    setReminderLoading(true);
    setError("");
    
    try {
      const response = await apiFetch("/api/reminders/send", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to check deadline reminders.");
      await load();
      if (payload.errors?.length) setError(payload.message);
      else notify(payload.message || "Deadline reminders checked.");
    } catch (requestError) {
      setError(requestError.message || "Unable to check deadline reminders.");
    } finally {
      setReminderLoading(false);
    }
  };

  const [filter, setFilter] = useState("All");
  const [pending, setPending] = useState(null);
  const visible = notifications.filter(n => filter === "All" || (filter === "Read") === n.read);
  async function remove() {
    setUpdating(true); setError(""); 
    const path = pending.id ? "/" + pending.id : "";
    setPending(null);
    try {
      const response = await apiFetch("/api/notifications" + path, {method:"DELETE"});
      if (!response.ok) throw new Error("Could not delete notifications. Refresh and try again.");
      await load();
      notify(path ? "Notification deleted." : "Notifications cleared.");
    } catch (e) { setError(e.message); }
    finally { setUpdating(false); }
  }

  const unreadCount = notifications.filter((item) => !item.read).length;

  return (
    <div className="module-page">
      <section className="page-heading">
        <div><div className="eyebrow">Your academic signal</div><h2>Stay ahead of the small things.</h2><p>StudyBuddy keeps reminders and account updates together so important details do not get lost between study sessions.</p></div>
        <div className="heading-actions"><button className="secondary-button" type="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button><button className="secondary-button" type="button" onClick={sendReminders} disabled={reminderLoading}>{reminderLoading ? "Checking…" : "Check deadline reminders"}</button><button className="primary-button" type="button" onClick={() => updateNotification({ mark_all_read: true })} disabled={updating || unreadCount === 0}>{updating ? "Saving…" : "Mark all read"}</button></div>
      </section>
      {error && <div className="auth-feedback auth-feedback--error" role="alert">{error}<button className="feedback-retry" type="button" onClick={load}>Retry</button></div>}

      {pending && <DeleteDialog item={pending} onCancel={() => setPending(null)} onConfirm={remove} />}
      <section className="panel notification-panel">
        <div className="panel-header"><div><div className="eyebrow">Notification center</div><h3 className="panel-title">Recent updates</h3></div><span className="collection-count">{unreadCount} unread</span></div>
        <div className="workspace-filters">
          {["All","Unread","Read"].map(s => <button key={s} className="secondary-button" aria-pressed={filter === s} onClick={() => setFilter(s)}>{s}</button>)}
          <button className="text-button" disabled={!notifications.length || updating || loading}
            onClick={() => setPending({kind:"all notifications", title:"All " + notifications.length + " notifications, including read and unread"})}>Clear all</button>
        </div>
        {loading ? <div className="inline-loading">Loading your notifications…</div> : visible.length === 0 ? <div className="inline-empty"><strong>{filter === "All" ? "You are all caught up." : "No " + filter.toLowerCase() + " notifications."}</strong><span>New reminders and account updates will appear here.</span></div> : <div className="notification-list">{visible.map((notification) => <article className={`notification-row ${notification.read ? "notification-row--read" : ""}`} key={notification.id}><span className={`notification-icon notification-icon--${notification.kind || "info"}`}>{kindIcon[notification.kind] || "i"}</span><div className="notification-copy"><strong>{notification.title}</strong><p>{notification.message}</p><time>{notification.created_at ? new Date(notification.created_at).toLocaleString() : "Recently"}</time></div><div className="card-actions"><button className="action-button action-button--primary" type="button" onClick={() => updateNotification({ id: notification.id, read: !notification.read })} disabled={updating}>{notification.read ? "Mark unread" : "Mark read"}</button><button className="action-button" disabled={updating} onClick={() => setPending({...notification,kind:"notification"})}>Delete</button></div></article>)}</div>}
      </section>
    </div>
  );
}
