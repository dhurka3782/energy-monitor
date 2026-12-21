// All backend access in one place: address, optional API key, tiny fetch helpers.
const HOST = import.meta.env.VITE_API_HOST || "localhost:8000";
const TLS = import.meta.env.VITE_API_TLS === "1";           // deployed: https + wss
const API_KEY = import.meta.env.VITE_API_KEY || "";          // only if the backend has API_KEY

export const API = `${TLS ? "https" : "http"}://${HOST}`;
export const WS_URL = `${TLS ? "wss" : "ws"}://${HOST}/ws/live${API_KEY ? `?api_key=${encodeURIComponent(API_KEY)}` : ""}`;
const HEADERS = API_KEY ? { "X-API-Key": API_KEY } : {};

async function check(res) {
  if (!res.ok) {
    let detail = res.statusText;
    try { detail = (await res.json()).detail ?? detail; } catch { /* not JSON */ }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return res;
}

export const apiGet = (path) => fetch(`${API}${path}`, { headers: HEADERS }).then(check).then((r) => r.json());

export const apiPost = (path, body) =>
  fetch(`${API}${path}`, { method: "POST", headers: { ...HEADERS, "Content-Type": "application/json" }, body: JSON.stringify(body) })
    .then(check).then((r) => r.json());

// A plain <a href> cannot send the API-key header, so fetch the file and save the blob.
export async function downloadCsv() {
  const blob = await fetch(`${API}/api/export.csv`, { headers: HEADERS }).then(check).then((r) => r.blob());
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: "energy-readings.csv" });
  a.click();
  URL.revokeObjectURL(url);
}
