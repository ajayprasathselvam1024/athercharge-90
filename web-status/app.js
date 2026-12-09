const DEFAULT_API = 'https://athercharge-90-production.up.railway.app/api';
const STORAGE_KEYS = {
  apiUrl: 'ac90_api_url',
  access: 'ac90_access_token',
  refresh: 'ac90_refresh_token',
  snapshot: 'ac90_cached_snapshot',
};

const state = {
  tab: 'dashboard',
  authMode: 'login',
  apiUrl: (localStorage.getItem(STORAGE_KEYS.apiUrl) || DEFAULT_API).replace(/\/+$/, ''),
  accessToken: localStorage.getItem(STORAGE_KEYS.access) || '',
  refreshToken: localStorage.getItem(STORAGE_KEYS.refresh) || '',
  banner: null,
  error: null,
  dashboard: null,
  settings: null,
  history: [],
  logs: [],
  notifications: [],
  logView: 'events',
  integration: null,
  busy: false,
};

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function saveTokens(access, refresh) {
  state.accessToken = access || '';
  state.refreshToken = refresh || '';
  if (access) localStorage.setItem(STORAGE_KEYS.access, access);
  else localStorage.removeItem(STORAGE_KEYS.access);
  if (refresh) localStorage.setItem(STORAGE_KEYS.refresh, refresh);
  else localStorage.removeItem(STORAGE_KEYS.refresh);
}

async function apiFetch(path, opts = {}, retry = true) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json', ...(opts.headers || {}) };
  if (opts.auth !== false && state.accessToken) {
    headers.Authorization = `Bearer ${state.accessToken}`;
  }

  const res = await fetch(`${state.apiUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  if (res.status === 401 && opts.auth !== false && retry && state.refreshToken) {
    const refreshed = await fetch(`${state.apiUrl}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: state.refreshToken }),
    });
    if (refreshed.ok) {
      const rJson = await refreshed.json();
      saveTokens(rJson.data.accessToken, rJson.data.refreshToken);
      return apiFetch(path, opts, false);
    }
    saveTokens('', '');
    render();
    throw new Error('Session expired. Please sign in again.');
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json?.error?.message || `HTTP ${res.status}`);
  }
  return json.data;
}

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

function formatDuration(sec) {
  if (sec == null) return 'In progress';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

async function loadTabData() {
  state.error = null;
  if (!state.accessToken) return;
  try {
    if (state.tab === 'dashboard') {
      const [health, scooter, battery, charging, settings] = await Promise.all([
        apiFetch('/health', { auth: false }),
        apiFetch('/scooter'),
        apiFetch('/scooter/battery'),
        apiFetch('/scooter/charging-status'),
        apiFetch('/charging/settings'),
      ]);
      state.dashboard = {
        health,
        scooter,
        battery,
        charging,
        settings,
        cachedOffline: false,
      };
      localStorage.setItem(STORAGE_KEYS.snapshot, JSON.stringify(state.dashboard));
    } else if (state.tab === 'settings') {
      state.settings = await apiFetch('/charging/settings');
    } else if (state.tab === 'history') {
      const res = await apiFetch('/charging/history?page=1&limit=25');
      state.history = res.items || [];
    } else if (state.tab === 'logs') {
      const [lRes, nRes] = await Promise.all([
        apiFetch('/charging/automation-logs?page=1&limit=40'),
        apiFetch('/notifications?page=1&limit=30'),
      ]);
      state.logs = lRes.items || [];
      state.notifications = nRes.items || [];
    } else if (state.tab === 'device') {
      const [scooter, integration] = await Promise.all([
        apiFetch('/scooter'),
        apiFetch('/integration/status'),
      ]);
      state.dashboard = { ...(state.dashboard || {}), scooter };
      state.integration = integration;
    }
  } catch (err) {
    state.error = err.message;
    if (state.tab === 'dashboard') {
      const cached = localStorage.getItem(STORAGE_KEYS.snapshot);
      if (cached) {
        state.dashboard = { ...JSON.parse(cached), cachedOffline: true };
      }
    }
  }
  render();
}

function renderAuth() {
  document.getElementById('tabBar').classList.add('hidden');
  document.getElementById('refreshBtn').classList.add('hidden');
  document.getElementById('pageTitle').textContent = 'AtherCharge 90';
  const main = document.getElementById('mainContent');

  main.innerHTML = `
    <div class="card">
      <h2 style="margin-top:0">${state.authMode === 'login' ? 'Sign In' : 'Create Account'}</h2>
      <p style="color:var(--muted);font-size:0.88rem">Smart EV charging automation for Ather Rizta Z</p>
      <div class="btn-row" style="margin-bottom:14px">
        <button class="${state.authMode === 'login' ? '' : 'secondary'}" id="modeLogin">Sign In</button>
        <button class="${state.authMode === 'register' ? '' : 'secondary'}" id="modeReg">Create Account</button>
      </div>
      ${state.authMode === 'register' ? `<div class="field"><label>Display Name</label><input id="nameIn" type="text" placeholder="Ajay Prasath" /></div>` : ''}
      <div class="field"><label>Email</label><input id="emailIn" type="email" placeholder="owner@athercharge90.local" /></div>
      <div class="field"><label>Password (8+ chars)</label><input id="passIn" type="password" placeholder="••••••••" /></div>
      <div class="field"><label>Backend URL</label><input id="urlIn" type="url" value="${esc(state.apiUrl)}" /></div>
      ${state.error ? `<div class="banner err">${esc(state.error)}</div>` : ''}
      <button id="authSubmitBtn">${state.authMode === 'login' ? 'Sign In' : 'Create Account'}</button>
    </div>
  `;

  document.getElementById('modeLogin').onclick = () => { state.authMode = 'login'; state.error = null; render(); };
  document.getElementById('modeReg').onclick = () => { state.authMode = 'register'; state.error = null; render(); };
  document.getElementById('authSubmitBtn').onclick = async () => {
    const email = document.getElementById('emailIn').value.trim();
    const password = document.getElementById('passIn').value;
    const apiUrl = document.getElementById('urlIn').value.trim().replace(/\/+$/, '');
    state.apiUrl = apiUrl || DEFAULT_API;
    localStorage.setItem(STORAGE_KEYS.apiUrl, state.apiUrl);
    state.error = null;

    try {
      const path = state.authMode === 'register' ? '/auth/register' : '/auth/login';
      const body = state.authMode === 'register'
        ? { email, password, displayName: document.getElementById('nameIn').value.trim() }
        : { email, password };
      const data = await apiFetch(path, { method: 'POST', body, auth: false });
      saveTokens(data.accessToken, data.refreshToken);
      state.tab = 'dashboard';
      await loadTabData();
    } catch (err) {
      state.error = err.message;
      render();
    }
  };
}

function renderDashboard(main) {
  const d = state.dashboard;
  if (!d) {
    main.innerHTML = `<div class="card">Loading scooter telemetry...</div>`;
    return;
  }

  const pct = Number(d.battery?.batteryPercent ?? d.scooter?.batteryPercent ?? 0);
  const target = Number(d.settings?.targetPercent ?? d.scooter?.targetPercent ?? 90);
  const isCharging = Boolean(d.charging?.isCharging);
  const isStale = Boolean(d.battery?.isStale || d.charging?.isStale || d.cachedOffline);
  const scooterOk = Boolean(d.battery?.isConnected && d.charging?.isConnected && !d.cachedOffline);
  const backendOk = Boolean(d.health?.status === 'ok' && !d.cachedOffline);
  const autoEnabled = Boolean(d.settings?.autoCutoffEnabled ?? true);
  const lastUpdated = d.battery?.sourceTimestamp || d.scooter?.lastSyncedAt;

  const r = 86;
  const c = 2 * Math.PI * r;
  const dashOffset = c * (1 - Math.min(Math.max(pct, 0), 100) / 100);
  const strokeColor = isStale ? '#f59e0b' : 'var(--accent)';

  main.innerHTML = `
    ${isStale ? `<div class="banner warn"><strong>Offline / Stale Telemetry</strong><br/>Last known reading: ${esc(formatDateTime(lastUpdated))}</div>` : ''}
    ${state.banner ? `<div class="banner ok">${esc(state.banner)}</div>` : ''}
    ${state.error ? `<div class="banner err">${esc(state.error)}</div>` : ''}

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <div>
          <strong style="font-size:1.15rem">${esc(d.scooter?.name || 'Ather Rizta Z')}</strong>
          <div style="font-size:0.8rem;color:var(--muted)">${esc(d.scooter?.model || 'Rizta Z')}</div>
        </div>
        ${d.scooter?.providerMode === 'mock' ? `<span class="pill muted">Mock Mode</span>` : ''}
      </div>
      <div class="pills">
        <span class="pill ${scooterOk ? '' : 'danger'}">${scooterOk ? 'Scooter Online' : 'Scooter Offline'}</span>
        <span class="pill ${backendOk ? '' : 'warn'}">${backendOk ? 'Backend Connected' : 'Backend Offline'}</span>
      </div>

      <div class="ring-wrap">
        <svg class="ring-svg" viewBox="0 0 210 210">
          <circle cx="105" cy="105" r="${r}" fill="none" stroke="var(--border)" stroke-width="18"></circle>
          <circle cx="105" cy="105" r="${r}" fill="none" stroke="${strokeColor}" stroke-width="18"
            stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${dashOffset}"
            transform="rotate(-90 105 105)"></circle>
        </svg>
        <div class="ring-center">
          <div class="ring-pct">${pct}%</div>
          <div class="ring-sub">${isCharging ? '⚡ Charging' : 'Not Charging'} • Target ${target}%</div>
        </div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card" style="margin:0"><div class="metric-title">Charging</div><div class="metric-val">${isCharging ? 'Active' : 'Stopped'}</div></div>
      <div class="card" style="margin:0"><div class="metric-title">Target Limit</div><div class="metric-val">${target}%</div></div>
      <div class="card" style="margin:0"><div class="metric-title">Automation</div><div class="metric-val">${autoEnabled ? 'Enabled' : 'Disabled'}</div></div>
      <div class="card" style="margin:0"><div class="metric-title">Last Updated</div><div class="metric-val">${esc(formatTime(lastUpdated))}</div></div>
    </div>

    <div class="btn-row">
      <button id="startBtn" ${isCharging || state.busy ? 'disabled' : ''}>Start Charging</button>
      <button id="stopBtn" class="danger" ${!isCharging || state.busy ? 'disabled' : ''}>Stop Charging</button>
    </div>
  `;

  const confirmNeeded = d.settings?.confirmManualActions !== false;
  document.getElementById('startBtn').onclick = async () => {
    if (confirmNeeded && !confirm('Send remote START charging command?')) return;
    await runCommand('/charging/start');
  };
  document.getElementById('stopBtn').onclick = async () => {
    if (confirmNeeded && !confirm('Send remote STOP charging command and verify?')) return;
    await runCommand('/charging/stop');
  };
}

async function runCommand(path) {
  state.busy = true;
  state.banner = null;
  state.error = null;
  render();
  try {
    const res = await apiFetch(path, { method: 'POST' });
    state.banner = res.message;
  } catch (err) {
    state.error = err.message;
  } finally {
    state.busy = false;
    await loadTabData();
  }
}

function renderSettings(main) {
  const s = state.settings;
  if (!s) { main.innerHTML = `<div class="card">Loading settings...</div>`; return; }

  main.innerHTML = `
    ${state.banner ? `<div class="banner ok">${esc(state.banner)}</div>` : ''}
    ${state.error ? `<div class="banner err">${esc(state.error)}</div>` : ''}
    <div class="card">
      <strong style="font-size:1rem">Charging Limit</strong>
      <div class="segmented">
        ${[80, 85, 90, 95, 100].map((v) => `<button class="seg-btn ${s.targetPercent === v ? 'active' : ''}" data-limit="${v}">${v}%</button>`).join('')}
      </div>
      <div class="toggle-row"><span>Automatic Cutoff</span><input type="checkbox" id="autoCutoffChk" ${s.autoCutoffEnabled ? 'checked' : ''} /></div>
      <div class="toggle-row"><span>Confirm Remote Actions</span><input type="checkbox" id="confirmChk" ${s.confirmManualActions ? 'checked' : ''} /></div>
    </div>
    <div class="card">
      <strong style="font-size:1rem">Notifications</strong>
      <div class="toggle-row"><span>Enable Notifications</span><input type="checkbox" id="notifChk" ${s.notificationsEnabled ? 'checked' : ''} /></div>
      <div class="toggle-row"><span>Charging Started</span><input type="checkbox" id="nStartChk" ${s.notifyOnStart ? 'checked' : ''} /></div>
      <div class="toggle-row"><span>Threshold Reached</span><input type="checkbox" id="nThreshChk" ${s.notifyOnThreshold ? 'checked' : ''} /></div>
      <div class="toggle-row"><span>Charging Stopped Verified</span><input type="checkbox" id="nStopChk" ${s.notifyOnStopVerified ? 'checked' : ''} /></div>
      <div class="toggle-row"><span>Failure & Error Alerts</span><input type="checkbox" id="nFailChk" ${s.notifyOnFailure ? 'checked' : ''} /></div>
    </div>
    <button id="saveSettingsBtn">Save Settings</button>
  `;

  main.querySelectorAll('[data-limit]').forEach((btn) => {
    btn.onclick = () => {
      state.settings.targetPercent = Number(btn.getAttribute('data-limit'));
      render();
    };
  });

  document.getElementById('saveSettingsBtn').onclick = async () => {
    state.banner = null;
    state.error = null;
    try {
      state.settings = await apiFetch('/charging/settings', {
        method: 'PATCH',
        body: {
          targetPercent: state.settings.targetPercent,
          autoCutoffEnabled: document.getElementById('autoCutoffChk').checked,
          confirmManualActions: document.getElementById('confirmChk').checked,
          notificationsEnabled: document.getElementById('notifChk').checked,
          notifyOnStart: document.getElementById('nStartChk').checked,
          notifyOnThreshold: document.getElementById('nThreshChk').checked,
          notifyOnStopVerified: document.getElementById('nStopChk').checked,
          notifyOnFailure: document.getElementById('nFailChk').checked,
        },
      });
      state.banner = `Settings saved (${state.settings.targetPercent}% target).`;
    } catch (err) {
      state.error = err.message;
    }
    render();
  };
}

function renderHistory(main) {
  if (!state.history.length) {
    main.innerHTML = `<div class="card">No charging sessions recorded yet.</div>`;
    return;
  }
  main.innerHTML = state.history.map((s) => `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${esc(formatDateTime(s.startedAt))}</strong>
        <span class="pill ${s.cutoffVerified ? '' : s.status === 'FAILED' ? 'danger' : 'muted'}">
          ${s.cutoffVerified ? 'Verified Stop' : esc(s.status)}
        </span>
      </div>
      <div style="margin-top:8px;color:var(--muted);font-size:0.88rem">
        ${s.startBatteryPercent}% → ${s.finalBatteryPercent ?? '…'}% • Target ${s.targetPercent}% • ${esc(formatDuration(s.durationSeconds))}
      </div>
      <div style="margin-top:4px;color:var(--muted);font-size:0.8rem">
        Stop reason: ${esc(s.stopReason || 'In progress')}
      </div>
    </div>
  `).join('');
}

function renderLogs(main) {
  const showEvents = state.logView === 'events';
  const rows = showEvents
    ? state.logs.map((l) => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;font-size:0.76rem;color:var(--muted)">
          <strong>${esc(l.eventType.replace(/_/g, ' '))}</strong>
          <span>${esc(formatTime(l.createdAt))}</span>
        </div>
        <div style="margin-top:6px;font-size:0.9rem">${esc(l.message)}</div>
      </div>`).join('')
    : state.notifications.map((n) => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>${esc(n.title)}</strong>
          <span class="pill muted">${esc(n.deliveryChannel)}</span>
        </div>
        <div style="margin-top:6px;font-size:0.88rem;color:var(--muted)">${esc(n.body)}</div>
      </div>`).join('');

  main.innerHTML = `
    <div class="btn-row" style="margin-bottom:12px">
      <button id="evTab" class="${showEvents ? '' : 'secondary'}">Automation Events</button>
      <button id="ntTab" class="${!showEvents ? '' : 'secondary'}">Notifications</button>
    </div>
    ${rows || `<div class="card">No entries yet.</div>`}
  `;
  document.getElementById('evTab').onclick = () => { state.logView = 'events'; render(); };
  document.getElementById('ntTab').onclick = () => { state.logView = 'notifications'; render(); };
}

function renderDevice(main) {
  const i = state.integration;
  const sc = state.dashboard?.scooter;
  main.innerHTML = `
    ${state.banner ? `<div class="banner ok">${esc(state.banner)}</div>` : ''}
    ${state.error ? `<div class="banner err">${esc(state.error)}</div>` : ''}
    <div class="card">
      <div class="toggle-row"><span>Scooter</span><strong>${esc(sc?.name || 'Ather Rizta Z')}</strong></div>
      <div class="toggle-row"><span>Provider</span><strong>${esc(i?.providerName || '—')}</strong></div>
      <div class="toggle-row"><span>Auth Status</span><strong>${esc(i?.authStatus || '—')}</strong></div>
      <div class="toggle-row"><span>Last Sync</span><strong>${esc(formatDateTime(i?.lastSuccessSyncAt))}</strong></div>
    </div>
    <div class="card">
      <button id="testConnBtn" style="margin-bottom:10px">Test Connection</button>
      <button id="disconnectBtn" class="danger" style="margin-bottom:10px">Disconnect Integration</button>
      <button id="logoutBtn" class="secondary">Sign Out</button>
    </div>
  `;

  document.getElementById('testConnBtn').onclick = async () => {
    try {
      const res = await apiFetch('/integration/test', { method: 'POST' });
      state.banner = res.message;
      await loadTabData();
    } catch (err) { state.error = err.message; render(); }
  };
  document.getElementById('disconnectBtn').onclick = async () => {
    if (!confirm('Disconnect scooter integration?')) return;
    try {
      state.integration = await apiFetch('/integration/disconnect', { method: 'POST' });
      state.banner = 'Integration disconnected.';
    } catch (err) { state.error = err.message; }
    render();
  };
  document.getElementById('logoutBtn').onclick = async () => {
    if (state.refreshToken) {
      await apiFetch('/auth/logout', { method: 'POST', body: { refreshToken: state.refreshToken } }).catch(() => {});
    }
    saveTokens('', '');
    render();
  };
}

function render() {
  if (!state.accessToken) {
    renderAuth();
    return;
  }

  document.getElementById('tabBar').classList.remove('hidden');
  document.getElementById('refreshBtn').classList.remove('hidden');
  const titles = { dashboard: 'AtherCharge 90', settings: 'Charging Settings', history: 'Charging History', logs: 'Automation Logs', device: 'Device Settings' };
  document.getElementById('pageTitle').textContent = titles[state.tab] || 'AtherCharge 90';

  document.querySelectorAll('#tabBar button').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === state.tab);
  });

  const main = document.getElementById('mainContent');
  if (state.tab === 'dashboard') renderDashboard(main);
  else if (state.tab === 'settings') renderSettings(main);
  else if (state.tab === 'history') renderHistory(main);
  else if (state.tab === 'logs') renderLogs(main);
  else if (state.tab === 'device') renderDevice(main);
}

document.querySelectorAll('#tabBar button').forEach((btn) => {
  btn.onclick = () => {
    state.tab = btn.getAttribute('data-tab');
    state.banner = null;
    loadTabData();
  };
});
document.getElementById('refreshBtn').onclick = () => loadTabData();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

render();
if (state.accessToken) loadTabData();
