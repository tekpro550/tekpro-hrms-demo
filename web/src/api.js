// Talks to the HRMS server, or runs the whole backend inside the app in demo mode.
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* storage blocked */ } },
};
const DEMO_KEY = 'hrms.demo.v4'; // v4: office, work from home and field check in
let conn = null;      // { mode: 'server' | 'demo', url }
let token = LS.get('hrms.token');
let demoApi = null;
let onAuthLost = () => {};
// Set VITE_HRMS_SERVER at build time (for example https://hr.yourcompany.com) so the apps connect to your server by default.
const DEFAULT_SERVER = (import.meta.env && import.meta.env.VITE_HRMS_SERVER) || '';

export const connection = () => conn;
export const setAuthLostHandler = (fn) => { onAuthLost = fn; };
export const isNative = () => !!(window.Capacitor?.isNativePlatform?.() || window.HRMSNative);

export async function initConnection() {
  const saved = LS.get('hrms.conn');
  if (saved) { try { conn = JSON.parse(saved); } catch { conn = null; } }
  if (!conn && DEFAULT_SERVER) conn = { mode: 'server', url: DEFAULT_SERVER.replace(/\/+$/, '') };
  if (!conn) {
    conn = { mode: 'demo', url: '' };
    if (location.protocol.startsWith('http') && !isNative()) {
      try {
        const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 2500);
        const r = await fetch('./api/health', { signal: ctl.signal }); clearTimeout(t);
        if (r.ok && (r.headers.get('content-type') || '').includes('json')) conn = { mode: 'server', url: '' };
      } catch { /* no server here, use demo */ }
    }
  }
  if (conn.mode === 'demo') await loadDemo();
  return conn;
}

export async function setConnection(mode, url = '') {
  url = url.trim().replace(/\/+$/, '');
  if (mode === 'server') {
    if (url && !/^https?:\/\//.test(url)) url = 'https://' + url;
    const r = await fetch(`${url}/api/health`).catch(() => null);
    if (!r || !r.ok) throw new Error('Could not reach that server. Check the address and that it is running.');
  }
  conn = { mode, url }; LS.set('hrms.conn', JSON.stringify(conn)); setToken(null);
  if (mode === 'demo') await loadDemo();
}

async function loadDemo() {
  if (demoApi) return;
  const core = await import('@hrms/core');
  let data = null; try { data = JSON.parse(LS.get(DEMO_KEY) || 'null'); } catch { data = null; }
  let timer = null;
  const store = core.createMemoryStore({ data, onChange: (t) => { clearTimeout(timer); timer = setTimeout(() => LS.set(DEMO_KEY, JSON.stringify(t)), 400); } });
  if (!data || !store.get('company', 'company')) await core.seedDemo(store);
  demoApi = core.createApi(store, { log: () => {} });
}
export async function resetDemo() { LS.set(DEMO_KEY, null); demoApi = null; setToken(null); await loadDemo(); }

export function setToken(t) { token = t; LS.set('hrms.token', t); }
export const hasToken = () => !!token;

export class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }

function qs(query) { const p = new URLSearchParams(); for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== '') p.set(k, v); const s = p.toString(); return s ? '?' + s : ''; }

export async function request(method, path, { body, query } = {}) {
  let status, data, file = null; const used = token;
  if (conn?.mode === 'demo') {
    const r = await demoApi.dispatch({ method, path, body: body ? JSON.parse(JSON.stringify(body)) : {}, query: query || {}, token });
    status = r.status; data = r.body;
    if (r.file) file = { name: r.file.name, blob: new Blob([r.file.bytes], { type: r.file.mime }) };
  } else {
    let r;
    try {
      r = await fetch(`${conn?.url || '.'}/api${path}${qs(query)}`, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { throw new ApiError(0, 'You seem to be offline. Check your connection and try again.'); }
    status = r.status;
    const ct = r.headers.get('content-type') || '';
    if (status === 200 && !ct.includes('json')) { const cd = r.headers.get('content-disposition') || ''; file = { name: (cd.match(/filename="([^"]+)"/) || [])[1] || 'download', blob: await r.blob() }; }
    else data = await r.json().catch(() => ({}));
  }
  if (status === 401 && path !== '/auth/login' && used && used === token) { setToken(null); onAuthLost(); }
  if (status !== 200) throw new ApiError(status, data?.error || 'Request failed');
  return file || data;
}
export const api = {
  get: (p, query) => request('GET', p, { query }),
  post: (p, body) => request('POST', p, { body: body || {} }),
  put: (p, body) => request('PUT', p, { body: body || {} }),
  del: (p) => request('DELETE', p),
};

// Saves a file: native share or save inside the apps, a normal download in the browser.
export async function saveFile({ name, blob }) {
  const b64 = async () => { const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); };
  if (window.HRMSNative?.saveFile) { window.HRMSNative.saveFile(name, await b64(), blob.type || 'application/octet-stream'); return 'saved'; }
  const P = window.Capacitor?.Plugins;
  if (window.Capacitor?.isNativePlatform?.() && P?.Filesystem) {
    const res = await P.Filesystem.writeFile({ path: name, data: await b64(), directory: 'CACHE' });
    if (P.Share) await P.Share.share({ title: name, url: res.uri }); return 'shared';
  }
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); return 'downloaded';
}
export async function download(path, query) { const f = await request('GET', path, { query }); return saveFile(f); }

export function getLocation() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({ error: 'Location is not available on this device' });
    navigator.geolocation.getCurrentPosition((p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (e) => resolve({ error: e.code === 1 ? 'Location permission was denied. Allow location for this app to check in.' : 'Could not get your location. Try again outdoors or near a window.' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
  });
}
export const fileToBase64 = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(file); });
