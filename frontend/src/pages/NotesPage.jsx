import DeleteDialog from "../components/DeleteDialog";
import { apiFetch } from "../api";
import { useCallback, useEffect, useState } from "react";

const SUBJECT_ICONS = [
  { value: "∑", label: "Mathematics" },
  { value: "⌘", label: "Computing" },
  { value: "⚛", label: "Science" },
  { value: "⚗", label: "Chemistry" },
  { value: "▦", label: "Languages" },
  { value: "✦", label: "Arts" },
  { value: "◉", label: "Social sciences" },
  { value: "◈", label: "General subject" },
];

const emptyNote = { title: "", content: "", subject: "" };
const emptySubject = { name: "", color: "#3b82f6", icon: "◈" };

function ModuleTabs({ mode, onNavigate }) {
  return <div className="module-tabs" role="tablist" aria-label="Notes sections"><button role="tab" aria-selected={mode === "notes"} className={mode === "notes" ? "module-tab module-tab--active" : "module-tab"} type="button" onClick={() => onNavigate("notes")}>Notes</button><button role="tab" aria-selected={mode === "subjects"} className={mode === "subjects" ? "module-tab module-tab--active" : "module-tab"} type="button" onClick={() => onNavigate("subjects")}>Subjects</button></div>;
}

function NoteForm({ initialNote, subjects, onSaved, onCancel }) {
  const [form, setForm] = useState(initialNote || emptyNote);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const editing = Boolean(initialNote?.id);
  useEffect(() => { setForm(initialNote || emptyNote); setError(""); }, [initialNote]);
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  // Keep the save operation separate from the submit event so the user can
  // retry a transient failure without retyping the note.
  const save = async () => {
    if (!form.title.trim() || !form.content.trim()) { setError("Add a title and note content."); return; }
    setSaving(true); setError("");
    try {
      const response = await apiFetch(editing ? `/api/notes/${initialNote.id}` : "/api/notes", { method: editing ? "PATCH" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const message = response.status === 401 ? "Your sign-in session has expired. Refresh the page and sign in again." : payload.error || (response.status >= 500 ? "The server could not save this note right now." : "Unable to save note.");
        throw new Error(message);
      }
      onSaved(payload); if (!editing) setForm(emptyNote);
    } catch (requestError) {
      // Preserve the form values and offer an explicit retry instead of losing the learner's work.
      setError(`${requestError.message || "Unable to save note."} Your note is still here—try again.`);
    } finally { setSaving(false); }
  };
  const submit = (event) => { event.preventDefault(); save(); };
  return <form className="module-form" onSubmit={submit}><div className="eyebrow">{editing ? "Edit note" : "New note"}</div><h3 className="panel-title">Keep the useful details close.</h3>{error && <div className="auth-feedback auth-feedback--error" role="alert"><span>{error}</span><button className="feedback-dismiss" type="button" onClick={save} disabled={saving}>Try again</button></div>}<label>Note title<input required maxLength={200} value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="e.g. Key formulas" /></label><label>Subject<select value={form.subject} onChange={(event) => update("subject", event.target.value)}><option value="">General study</option>{form.subject && !subjects.some(s => s.name === form.subject) && <option value={form.subject}>{form.subject}</option>}{subjects.map((subject) => <option key={subject.id} value={subject.name}>{subject.name}</option>)}</select></label><label>Content<textarea value={form.content} onChange={(event) => update("content", event.target.value)} placeholder="Write the ideas you want to remember…" rows="7" /></label><div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving…" : "Save note"}</button>{editing && <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Cancel</button>}</div></form>;
}

function SubjectForm({ subjects, initialSubject, onSaved, onCancel }) {
  const [form, setForm] = useState(initialSubject || emptySubject);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const editing = Boolean(initialSubject?.id);
  useEffect(() => { setForm(initialSubject ? { ...emptySubject, ...initialSubject } : emptySubject); setError(""); }, [initialSubject]);
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const submit = async (event) => {
    event.preventDefault();
    if (subjects.some(item => item.id !== initialSubject?.id && item.name.trim().toLowerCase() === form.name.trim().toLowerCase())) {
      setError("You already have a subject with this name."); return;
    }
    if (!form.name.trim()) { setError("Give the subject a name."); return; }
    setSaving(true); setError("");
    try {
      const response = await apiFetch(editing ? `/api/subjects/${initialSubject.id}` : "/api/subjects", { method: editing ? "PATCH" : "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Unable to save subject.");
      onSaved(payload); if (!editing) setForm(emptySubject);
    } catch (requestError) { setError(requestError.message || "Unable to save subject."); } finally { setSaving(false); }
  };
  return <form className="module-form" onSubmit={submit}><div className="eyebrow">{editing ? "Edit subject" : "New subject"}</div><h3 className="panel-title">Give each area its own rhythm.</h3>{error && <div className="auth-feedback auth-feedback--error" role="alert">{error}</div>}<label>Subject name<input required maxLength={100} value={form.name} onChange={(event) => update("name", event.target.value)} placeholder="e.g. Computer Science" /></label><fieldset className="subject-icon-picker"><legend>Subject logo</legend><div className="subject-icon-options">{SUBJECT_ICONS.map((item) => <button key={item.value} className={form.icon === item.value ? "subject-icon-option subject-icon-option--active" : "subject-icon-option"} type="button" aria-label={`Choose ${item.label} subject logo`} aria-pressed={form.icon === item.value} onClick={() => update("icon", item.value)}><span>{item.value}</span><small>{item.label}</small></button>)}</div></fieldset><label>Accent color<input type="color" value={form.color} onChange={(event) => update("color", event.target.value)} /></label><div className="form-actions"><button className="primary-button" type="submit" disabled={saving}>{saving ? "Saving…" : editing ? "Save subject" : "Add subject"}</button>{editing && <button className="secondary-button" type="button" onClick={onCancel} disabled={saving}>Cancel</button>}</div></form>;
}

export default function NotesPage({ mode = "notes", onNavigate }) {
  const [notes, setNotes] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [pending, setPending] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingNote, setEditingNote] = useState(null);
  const [editingSubject, setEditingSubject] = useState(null);
  const [viewingNote, setViewingNote] = useState(null);

  // The viewer is read-only. Escape closes it, while editing remains available
  // through the existing pencil button on each note card.
  useEffect(() => {
    if (!viewingNote) return undefined;
    const handleKeyDown = (event) => { if (event.key === "Escape") setViewingNote(null); };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [viewingNote]);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [notesResponse, subjectsResponse] = await Promise.all([apiFetch("/api/notes", { credentials: "include", cache: "no-store" }), apiFetch("/api/subjects", { credentials: "include", cache: "no-store" })]);
      const notesPayload = await notesResponse.json().catch(() => []); const subjectsPayload = await subjectsResponse.json().catch(() => []);
      if (!notesResponse.ok || !subjectsResponse.ok) throw new Error(notesPayload.error || subjectsPayload.error || "Unable to load notes workspace.");
      setNotes(Array.isArray(notesPayload) ? notesPayload : []); setSubjects(Array.isArray(subjectsPayload) ? subjectsPayload : []);
    } catch (requestError) { setError(requestError.message || "Unable to load notes workspace."); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const saveNote = (note) => { setNotes((current) => current.some((item) => item.id === note.id) ? current.map((item) => item.id === note.id ? note : item) : [note, ...current]); setEditingNote(null); };
  const saveSubject = (subject) => {
    setSubjectFilter("");
    const rename = note => note?.subject_id === subject.id ? { ...note, subject: subject.name } : note;
    setNotes(current => current.map(rename));
    setEditingNote(rename);
    setSubjects((current) => current.some((item) => item.id === subject.id) ? current.map((item) => item.id === subject.id ? subject : item) : [...current, subject]); setEditingSubject(null); };
  const remove = async (type, id) => { setError(""); const response = await apiFetch(`/api/${type}/${id}`, { method: "DELETE", credentials: "include" }); if (!response.ok) { const payload = await response.json().catch(() => ({})); setError(payload.error || `Unable to delete ${type.slice(0, -1)}.`); return; } if (type === "notes" && editingNote?.id === id) setEditingNote(null); if (type === "subjects" && editingSubject?.id === id) setEditingSubject(null); if (type === "notes") setNotes((current) => current.filter((note) => note.id !== id)); else setSubjects((current) => current.filter((subject) => subject.id !== id)); };
  const [search,setSearch] = useState("");
  const [subjectFilter,setSubjectFilter] = useState("");
  const [sort,setSort] = useState("Updated");
  const visibleNotes = notes.filter(note => (!subjectFilter || (note.subject || "General study") === subjectFilter)
    && [note.title,note.subject,note.content].join(" ").toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b) => Number(b.pinned) - Number(a.pinned) ||
      (sort === "Title" ? a.title.localeCompare(b.title) : sort === "Oldest" ? a.id-b.id :
       sort === "Newest" ? b.id-a.id : (b.updated_at || "").localeCompare(a.updated_at || "") || b.id-a.id));
  async function togglePin(note) {
    setError("");
    try {
      const result = await apiFetch("/api/notes/" + note.id, { method:"PATCH", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({pinned:!note.pinned}) });
      if (!result.ok) throw new Error("Unable to update this pin.");
      const updated = await result.json();
      setNotes(old => old.map(n => n.id === note.id ? updated : n));
    } catch(e) { setError(e.message); }
  }
  const filters = <div className="workspace-filters">
    <input type="search" aria-label="Search notes" placeholder="Search titles, subjects or content" value={search} onChange={e => setSearch(e.target.value)} />
    <select aria-label="Filter by subject" value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)}>
      <option value="">All subjects</option>
      {[...new Set(notes.map(n => n.subject || "General study"))].sort().map(name => <option key={name}>{name}</option>)}
    </select>
    <select aria-label="Sort notes" value={sort} onChange={e => setSort(e.target.value)}>
      <option value="Updated">Recently updated</option><option>Newest</option><option>Oldest</option><option>Title</option>
    </select>
  </div>;
  const notesContent = <><section className="page-heading"><div><div className="eyebrow">Knowledge shelf</div><h2>Keep the useful details close.</h2><p>Save explanations, reminders, and personal study notes where your next session can find them.</p></div><button className="secondary-button" type="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh notes"}</button></section><div className="planning-grid"><NoteForm initialNote={editingNote} subjects={subjects} onSaved={saveNote} onCancel={() => setEditingNote(null)} /><section className="panel collection-panel"><div className="panel-header"><div><div className="eyebrow">Your notes</div><h3 className="panel-title">Study notes</h3></div><span className="collection-count">{visibleNotes.length} of {notes.length}</span></div>{filters}{loading ? <div className="inline-loading">Loading notes…</div> : notes.length === 0 ? <div className="inline-empty"><strong>Your note shelf is empty.</strong><span>Capture the first idea you want to carry into your next study session.</span></div> : <div className="note-list">{!visibleNotes.length && <p role="status">No matching notes.</p>}{visibleNotes.map((note) => <article className={note.pinned ? "note-card pinned" : "note-card"} key={note.id} role="button" tabIndex="0" onClick={() => setViewingNote(note)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setViewingNote(note); } }} aria-label={`Read note ${note.title}`}><div className="note-card__top"><span className="note-card__icon">▤</span><div className="card-actions"><button className="icon-button icon-button--small" type="button" onClick={(event) => { event.stopPropagation(); setEditingNote(note); }} aria-label={`Edit ${note.title}`}>✎</button><button className="icon-button icon-button--small" type="button" onClick={(event) => { event.stopPropagation(); setPending({ kind: "note", title: note.title, id: note.id }); }} aria-label={`Delete ${note.title}`}>×</button></div></div><button type="button" className="text-button pin-button" aria-pressed={note.pinned} aria-label={(note.pinned ? "Unpin " : "Pin ") + note.title} onKeyDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); togglePin(note); }}>{note.pinned ? "★ Pinned" : "☆ Pin"}</button><h4>{note.title}</h4><p>{note.content}</p><span className="note-card__subject">{note.subject || "General study"}</span><span className="note-card__open-hint">Click to read full note</span></article>)}</div>}</section></div></>;
  const subjectsContent = <><section className="page-heading"><div><div className="eyebrow">Subject compass</div><h2>Give each area its own rhythm.</h2><p>Use subjects to keep plans, tasks, and notes easy to scan at a glance.</p></div><button className="secondary-button" type="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh subjects"}</button></section><div className="planning-grid"><SubjectForm subjects={subjects} initialSubject={editingSubject} onSaved={saveSubject} onCancel={() => setEditingSubject(null)} /><section className="panel collection-panel"><div className="panel-header"><div><div className="eyebrow">Your curriculum</div><h3 className="panel-title">Subjects</h3></div><span className="collection-count">{subjects.length}</span></div>{loading ? <div className="inline-loading">Loading subjects…</div> : subjects.length === 0 ? <div className="inline-empty"><strong>No subjects yet.</strong><span>Add a subject to make your planning workspace feel more personal.</span></div> : <div className="subject-list">{subjects.map((subject) => <article className="subject-card" key={subject.id}><span className="subject-logo" style={{ "--subject-color": subject.color }} aria-hidden="true">{subject.icon || "◈"}</span><div className="subject-card__copy"><strong>{subject.name}</strong><span>{SUBJECT_ICONS.find((item) => item.value === subject.icon)?.label || "General subject"}</span></div><div className="card-actions"><button className="icon-button icon-button--small" type="button" onClick={() => setEditingSubject(subject)} aria-label={`Edit ${subject.name}`}>✎</button><button className="icon-button icon-button--small" type="button" onClick={() => setPending({ kind: "subject", title: subject.name, id: subject.id })} aria-label={`Delete ${subject.name}`}>×</button></div></article>)}</div>}</section></div></>;
  return <div className="module-page">{pending && <DeleteDialog item={pending} onCancel={() => setPending(null)} onConfirm={() => {
    setPending(null);
    remove(pending.kind + "s", pending.id).catch(error => setError(error.message));
  }} />}<ModuleTabs mode={mode} onNavigate={onNavigate} />{error && <div className="auth-feedback auth-feedback--error" role="alert">{error}</div>}{mode === "notes" ? notesContent : subjectsContent}{viewingNote && <div className="note-viewer-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewingNote(null); }}><section className="note-viewer" role="dialog" aria-modal="true" aria-labelledby="note-viewer-title"><div className="note-viewer__header"><div><div className="eyebrow">Reading view</div><h2 id="note-viewer-title">{viewingNote.title}</h2></div><button className="note-viewer__close" type="button" onClick={() => setViewingNote(null)} aria-label="Close note viewer">×</button></div><div className="note-viewer__meta"><span>{viewingNote.subject || "General study"}</span><span>{viewingNote.updated_at ? `Updated ${new Date(viewingNote.updated_at).toLocaleDateString()}` : "Study note"}</span></div><div className="note-viewer__content">{viewingNote.content}</div><div className="note-viewer__footer"><span>Read-only view</span><button className="secondary-button" type="button" onClick={() => { setViewingNote(null); setEditingNote(viewingNote); }}>Edit note</button></div></section></div>}</div>;
}
