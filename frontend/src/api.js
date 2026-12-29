// A second tab can replace the shared login cookie while this tab is open.
let workspaceId = null;

export function selectWorkspace(user) {
  workspaceId = user?.id ?? null;
}

export function notify(text, error=false) {
  if (text) window.dispatchEvent(new CustomEvent("studybuddy-feedback", {detail:{text,error}}));
}

export async function apiFetch(url, options = {}) {
  const expected = workspaceId;
  if (expected == null && url !== "/api/auth/me") {
    throw new Error("Sign in to access your workspace.");
  }
  const headers = new Headers(options.headers);
  if (expected != null) headers.set("X-StudyBuddy-User", String(expected));
  const response = await fetch(url, { ...options, headers });
  if (expected !== workspaceId) throw new Error("Workspace changed.");
  if (expected != null && response.status === 401) window.location.reload();
  if (expected != null && response.status === 409) {
    const payload = await response.clone().json().catch(() => ({}));
    if (payload.error === "Account changed. Reload this tab.") window.location.reload();
  }
  if (options.method && options.method !== "GET" && url !== "/api/auth/logout") {
    const body = await response.clone().json().catch(() => ({}));
    const resource = url.split("/")[2].split("?")[0];
    const name = {tasks:"Task", plans:"Plan", subjects:"Subject", notes:"Note",
      "study-logs":"Study session", preferences:"Preferences", profile:"Profile", admin:"Account"}[resource] || "Changes";
    const failed = !response.ok || Boolean(body.errors?.length);
    const text = body.error || body.message || (failed ? "Unable to save changes." :
      name + (options.method === "DELETE" ? " deleted." : " saved."));
    const custom = ["study-logs","profile","notifications","reminders"].includes(resource) ||
      (resource === "preferences" && !JSON.parse(options.body || "{}").theme);
    if (expected === workspaceId && (!custom || failed)) notify(text,failed);
  }
  return response;
}
