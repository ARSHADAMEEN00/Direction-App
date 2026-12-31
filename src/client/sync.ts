import { initial } from "../shared/model";
export const preview = import.meta.env.MODE === "pages";
import type { State } from "../shared/model";
type Cache = {
  user_id: string;
  email: string;
  data: State;
  rev: number;
  expires: number;
  dirty: boolean;
};
let cache: Cache | undefined,
  busy = false,
  locked = false;
const active = "direction.active";
const key = (id: string) => "direction.account." + id;
export const accountEmail = () => cache?.email;
export const api = "/api/v1";
export const post = (path: string, body: unknown, method = "POST") =>
  fetch(api + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cache && method === "PUT"
        ? { "X-Direction-Account": cache.user_id }
        : {}),
    },
    body: JSON.stringify(body),
  });
let status = (s: string) => {};
let render = (d?: State) => {};
function load(id: string): Cache | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key(id)) || "null");
    return value?.user_id === id ? value : undefined;
  } catch {
    return;
  }
}
function persist() {
  if (!cache) return false;
  try {
    localStorage.setItem(key(cache.user_id), JSON.stringify(cache));
    return true;
  } catch {
    status("Phone storage full · export before leaving");
    return false;
  }
}
function clear() {
  if (cache && localStorage.getItem(active) === cache.user_id)
    localStorage.removeItem(active);
  cache = undefined;
  render();
}
export function save(data: State) {
  if (preview) {
    render(data);
    return;
  }
  if (!cache) return;
  cache = { ...cache, data, dirty: true };
  persist();
  render(data);
  void sync();
}
async function sync() {
  if (cache && Date.now() >= cache.expires) {
    clear();
    return;
  }
  if (!cache || !cache.dirty || busy || locked) return;
  busy = true;
  const sent = cache;
  status("Saving…");
  let again = false;
  try {
    const r = await post("/state", { data: sent.data, rev: sent.rev }, "PUT");
    if (!cache || cache.user_id !== sent.user_id) return;
    if (r.status === 401) {
      clear();
      return;
    }
    let rev = sent.rev + 1;
    if (r.status === 409) {
      const current = await fetch(api + "/state");
      if (!current.ok) throw Error();
      const remote = await current.json();
      if (remote.user_id !== sent.user_id) {
        clear();
        return;
      }
      rev = remote.rev;
      if (JSON.stringify(remote.data) !== JSON.stringify(sent.data)) {
        if (
          !confirm(
            "This copy conflicts with the server. Load server data and discard unsynced edits? Cancel to export your local copy first.",
          )
        ) {
          locked = true;
          status("Conflict · export then reload");
          return;
        }
        cache = {
          ...remote,
          expires: Date.parse(remote.expires),
          dirty: false,
        };
        persist();
        render(remote.data);
        status("Saved");
        return;
      }
    } else if (!r.ok) {
      status("Save failed · export a copy");
      return;
    }
    again = cache !== sent;
    cache = { ...cache, rev, dirty: again };
    if (persist()) status("Saved");
  } catch {
    status("Offline · saved here");
  } finally {
    busy = false;
    if (again) void sync();
  }
}
export async function start(show: typeof render, label: typeof status) {
  render = show;
  status = label;
  if (preview) {
    render(initial());
    return;
  }
  try {
    const r = await fetch(api + "/state");
    if (r.status === 401) {
      localStorage.removeItem(active);
      render();
      return;
    }
    if (!r.ok) throw Error();
    const remote = await r.json();
    const id = remote.user_id;
    if (!id) {
      render();
      return;
    }
    let local = load(id);
    if (id === "owner" && !local) {
      const legacy = JSON.parse(
        localStorage.getItem("direction.private") || "null",
      );
      if (legacy?.dirty)
        local = { ...legacy, user_id: id, email: remote.email };
    }
    cache = {
      ...(local?.dirty ? local : remote),
      expires: Date.parse(remote.expires),
      dirty: !!local?.dirty,
    };
    localStorage.setItem(active, id);
    if (persist()) {
      if (id === "owner") localStorage.removeItem("direction.private");
      status("Saved");
    }
    render(cache!.data);
    void sync();
  } catch {
    const local = load(localStorage.getItem(active) || "");
    cache = local && local.expires > Date.now() ? local : undefined;
    render(cache?.data);
    status("Offline · saved here");
  }
}
export async function logout() {
  if (cache?.dirty || busy) throw Error();
  const r = await post("/logout", {});
  if (!r.ok) throw Error();
  if (cache) localStorage.removeItem(key(cache.user_id));
  localStorage.removeItem(active);
  location.reload();
}
window.addEventListener("storage", (e) => {
  if (e.key === active && cache && e.newValue !== cache.user_id)
    location.reload();
});
window.addEventListener("online", () => void sync());
setInterval(() => void sync(), 12000);
