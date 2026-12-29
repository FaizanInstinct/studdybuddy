import { apiFetch } from "../api";
import { useCallback, useEffect, useMemo, useState } from "react";

const statusTone = { ACTIVE: "active", PENDING: "pending", SUSPENDED: "suspended" };

export default function AdminPage({ user }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [updatingId, setUpdatingId] = useState(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/api/admin/users", { credentials: "include", cache: "no-store" });
      const payload = await response.json().catch(() => []);
      if (!response.ok) throw new Error(payload.error || "Unable to load users.");
      setUsers(Array.isArray(payload) ? payload : []);
    } catch (requestError) {
      setError(requestError.message || "Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const counts = useMemo(() => users.reduce((summary, item) => {
    summary[item.status] = (summary[item.status] || 0) + 1;
    return summary;
  }, { ACTIVE: 0, PENDING: 0, SUSPENDED: 0 }), [users]);

  const [search, setSearch] = useState("");
  const visibleUsers = users.filter(item => (filter === "ALL" || item.status === filter) &&
    [item.name,item.email,item.role].join(" ").toLowerCase().includes(search.trim().toLowerCase()));

  const updateUser = async (id, changes) => {
    setUpdatingId(id);
    setError("");
    try {
      const response = await apiFetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to update user.");
      await loadUsers();
    } catch (requestError) {
      setError(requestError.message || "Unable to update user.");
    } finally {
      setUpdatingId(null);
    }
  };

  if (user?.role !== "admin") {
    return <section className="forbidden-state"><div className="empty-state__icon">!</div><div className="eyebrow">Administration</div><h2>Administrator access required.</h2><p>Your account can use the academic workspace, but only an approved administrator can manage users.</p></section>;
  }

  return (
    <div className="module-page">
      <section className="page-heading">
        <div><div className="eyebrow">Administrator workspace</div><h2>Keep the learning community healthy.</h2><p>Review new registrations, approve learners, and manage account access from one calm workspace.</p></div>
        <button className="secondary-button" type="button" onClick={loadUsers} disabled={loading}>{loading ? "Refreshing…" : "Refresh users"}</button>
      </section>

      <section className="stats-grid" aria-label="User account summary">
        <article className="stat-card stat-card--blue"><div className="stat-card__topline"><span>Total accounts</span><span className="stat-card__dot" /></div><strong>{users.length}</strong><small>Registered in StudyBuddy</small></article>
        <article className="stat-card stat-card--orange"><div className="stat-card__topline"><span>Awaiting approval</span><span className="stat-card__dot" /></div><strong>{counts.PENDING || 0}</strong><small>Needs administrator review</small></article>
        <article className="stat-card stat-card--green"><div className="stat-card__topline"><span>Active accounts</span><span className="stat-card__dot" /></div><strong>{counts.ACTIVE || 0}</strong><small>Can access the workspace</small></article>
        <article className="stat-card stat-card--purple"><div className="stat-card__topline"><span>Suspended</span><span className="stat-card__dot" /></div><strong>{counts.SUSPENDED || 0}</strong><small>Access currently paused</small></article>
      </section>

      {error && <div className="auth-feedback auth-feedback--error" role="alert">{error}</div>}

      <section className="panel admin-panel">
        <div className="panel-header admin-panel__header"><div><div className="eyebrow">Account directory</div><h3 className="panel-title">User approvals and access</h3></div><div className="filter-tabs" role="tablist" aria-label="Filter accounts">{["ALL", "PENDING", "ACTIVE", "SUSPENDED"].map((value) => <button key={value} className={filter === value ? "filter-tab filter-tab--active" : "filter-tab"} type="button" onClick={() => setFilter(value)}>{value === "ALL" ? "All" : value.charAt(0) + value.slice(1).toLowerCase()}</button>)}</div></div>
        <div className="workspace-filters"><input type="search" aria-label="Search accounts" placeholder="Search name, email or role" value={search} onChange={e => setSearch(e.target.value)} />
          <span className="collection-count">{visibleUsers.length} of {users.length}</span></div>
        {loading ? <div className="inline-loading">Loading account directory…</div> : visibleUsers.length === 0 ? <div className="inline-empty"><strong>No {filter === "ALL" ? "accounts" : filter.toLowerCase() + " accounts"} found.</strong><span>New registrations will appear here when learners create an account.</span></div> : <div className="user-table-wrap"><table className="user-table"><thead><tr><th>Learner</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleUsers.map((account) => <tr key={account.id}><td><div className="account-cell"><span className="avatar avatar--small">{account.name.slice(0, 2).toUpperCase()}</span><div><strong>{account.name}</strong><span>{account.email}</span></div></div></td><td><select className="role-select" aria-label={`Role for ${account.name}`} value={account.role} disabled={account.id === user.id || updatingId === account.id} onChange={(event) => updateUser(account.id, { role: event.target.value })}><option value="user">user</option><option value="admin">admin</option></select></td><td><span className={`status-badge status-badge--${statusTone[account.status] || "pending"}`}>{account.status}</span></td><td><div className="row-actions">{account.status === "PENDING" && <button className="action-button action-button--primary" type="button" disabled={updatingId === account.id} onClick={() => updateUser(account.id, { status: "ACTIVE" })}>{updatingId === account.id ? "Saving…" : "Approve"}</button>}{account.status === "ACTIVE" && account.id !== user.id && <button className="action-button" type="button" disabled={updatingId === account.id} onClick={() => updateUser(account.id, { status: "SUSPENDED" })}>Suspend</button>}{account.status === "SUSPENDED" && <button className="action-button action-button--primary" type="button" disabled={updatingId === account.id} onClick={() => updateUser(account.id, { status: "ACTIVE" })}>Reactivate</button>}</div></td></tr>)}</tbody></table></div>}
      </section>
    </div>
  );
}
