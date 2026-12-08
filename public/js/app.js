'use strict';

/* ============================================================
   TaskFlow — front-end SPA (vanilla JS, tanpa build step)
   ============================================================ */

const TOKEN_KEY = 'taskflow_token';
const STATUS_COLUMNS = [
  { id: 'backlog', label: 'Backlog', color: '#94a3b8' },
  { id: 'in_progress', label: 'Dikerjakan', color: '#3b82f6' },
  { id: 'review', label: 'Review', color: '#f59e0b' },
  { id: 'done', label: 'Selesai', color: '#10b981' },
];
const PRIORITY_LABELS = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi', critical: 'Kritis' };

const state = {
  me: null,
  view: 'dashboard',
  tasks: [],
  projects: [],
  filters: { priority: '', projectId: '', q: '' },
  editingTask: null,
};

/* ---------- helpers ---------- */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && state.me) {
    localStorage.removeItem(TOKEN_KEY);
    showLogin();
    throw new Error('Sesi berakhir, silakan masuk kembali.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Permintaan gagal (${res.status})`);
  }
  return data;
}

function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function initials(name) {
  return (name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function avatarColor(name) {
  const palette = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#0ea5e9'];
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}

function fmtDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtRelative(iso) {
  if (!iso) return { text: 'Tanpa tenggat', cls: 'ok' };
  const days = Math.round((new Date(iso) - Date.now()) / 86400000);
  if (days < 0) return { text: `Terlambat ${Math.abs(days)} hr`, cls: 'late' };
  if (days === 0) return { text: 'Hari ini', cls: 'soon' };
  if (days <= 2) return { text: `${days} hari lagi`, cls: 'soon' };
  return { text: `${days} hari lagi`, cls: 'ok' };
}

function fmtTime(iso) {
  return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/* ---------- auth ---------- */
function showLogin() {
  $('#app-view').hidden = true;
  $('#login-view').hidden = false;
}

function showApp() {
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  const { user, tenant } = state.me;
  $('#tenant-name').textContent = tenant.name;
  $('#tenant-plan').textContent = `Paket ${tenant.plan}`;
  $('#user-name').textContent = user.name;
  $('#user-role').textContent = user.role;
  $('#user-avatar').textContent = initials(user.name);
  $('#user-avatar').style.setProperty('--av', avatarColor(user.name));
}

async function loadSession() {
  if (!localStorage.getItem(TOKEN_KEY)) return showLogin();
  try {
    state.me = await api('/me');
    showApp();
    switchView('dashboard');
  } catch {
    showLogin();
  }
}

/* ---------- views ---------- */
const TITLES = {
  dashboard: ['Dashboard', 'Ringkasan pekerjaan tenant Anda'],
  board: ['Papan Tugas', 'Geser kartu antar kolom untuk memperbarui status'],
  team: ['Tim', 'Anggota dan beban kerja di tenant ini'],
  activity: ['Aktivitas', 'Jejak audit seluruh aksi di tenant ini'],
  settings: ['Pengaturan', 'Konfigurasi aplikasi yang dibaca dari environment'],
};

function switchView(view) {
  state.view = view;
  $$('.nav-item').forEach((b) => b.classList.toggle('is-active', b.dataset.view === view));
  const [t, s] = TITLES[view];
  $('#page-title').textContent = t;
  $('#page-sub').textContent = s;
  render();
}

async function render() {
  const c = $('#content');
  c.innerHTML = '<div class="empty"><strong>Memuat…</strong></div>';
  try {
    if (state.view === 'dashboard') await renderDashboard(c);
    else if (state.view === 'board') await renderBoard(c);
    else if (state.view === 'team') await renderTeam(c);
    else if (state.view === 'activity') await renderActivity(c);
    else if (state.view === 'settings') await renderSettings(c);
  } catch (err) {
    c.innerHTML = `<div class="empty"><strong>Gagal memuat data</strong>${err.message}</div>`;
  }
}

/* ---------- dashboard ---------- */
async function renderDashboard(root) {
  const data = await api('/dashboard');
  const s = data.stats;
  root.innerHTML = `
    <div class="stats">
      <div class="stat" style="--accent:#6366f1"><span class="stat-label">Total Tugas</span><span class="stat-value">${s.total}</span><span class="stat-note">${data.byProject.length} proyek aktif</span></div>
      <div class="stat" style="--accent:#10b981"><span class="stat-label">Selesai</span><span class="stat-value">${s.done}</span><span class="stat-note">${s.completionRate}% dari seluruh tugas</span></div>
      <div class="stat" style="--accent:#3b82f6"><span class="stat-label">Dikerjakan</span><span class="stat-value">${s.inProgress}</span><span class="stat-note">${s.review} menunggu review</span></div>
      <div class="stat" style="--accent:#ef4444"><span class="stat-label">Terlambat</span><span class="stat-value">${s.overdue}</span><span class="stat-note ${s.overdue ? 'warn' : ''}">${s.overdue ? 'perlu perhatian segera' : 'semua aman'}</span></div>
    </div>
    <div class="grid-2">
      <div class="stack">
        <div class="panel">
          <h3>Progres per proyek <span class="tag">tenant ${state.me.tenant.name}</span></h3>
          <div class="progress-row">
            ${data.byProject.map((p) => `
              <div class="progress-item">
                <div class="progress-meta"><strong>${p.name}</strong><span>${p.completed}/${p.total} tugas · ${p.progress}%</span></div>
                <div class="progress-track"><div class="progress-fill" style="width:${p.progress}%; background:linear-gradient(90deg, ${p.color}, #8b5cf6)"></div></div>
              </div>`).join('') || '<div class="empty">Belum ada proyek.</div>'}
          </div>
        </div>
        <div class="panel">
          <h3>Aktivitas terbaru</h3>
          <div class="timeline">
            ${data.recentActivity.map((a) => `
              <div class="tl-item">
                <div class="tl-icon">${initials(a.actorName)}</div>
                <div><div class="tl-title"><strong>${a.actorName}</strong> — ${a.action} “${a.target}”</div>
                <div class="tl-meta">${fmtTime(a.at)}</div></div>
              </div>`).join('') || '<div class="empty">Belum ada aktivitas.</div>'}
          </div>
        </div>
      </div>
      <div class="panel">
        <h3>Deadline terdekat</h3>
        <div class="deadline-list">
          ${data.upcoming.map((t) => {
            const d = fmtRelative(t.dueDate);
            return `<div class="deadline-item">
              <div><div class="deadline-title">${t.title}</div><div class="deadline-meta">${t.project ? t.project.name : ''} · ${PRIORITY_LABELS[t.priority]}</div></div>
              <span class="due-chip ${d.cls}">${d.text}</span>
            </div>`;
          }).join('') || '<div class="empty">Tidak ada tenggat.</div>'}
        </div>
      </div>
    </div>`;
}

/* ---------- kanban ---------- */
async function renderBoard(root) {
  if (!state.projects.length) {
    const res = await api('/projects');
    state.projects = res.items;
  }
  const params = new URLSearchParams();
  if (state.filters.priority) params.set('priority', state.filters.priority);
  if (state.filters.projectId) params.set('projectId', state.filters.projectId);
  if (state.filters.q) params.set('q', state.filters.q);
  const data = await api(`/tasks?${params}`);
  state.tasks = data.items;

  const projectOptions = state.projects
    .map((p) => `<button class="filter-chip ${state.filters.projectId === p.id ? 'is-active' : ''}" data-project="${p.id}">${p.name}</button>`)
    .join('');

  root.innerHTML = `
    <div class="filters">
      <span class="filter-label">Proyek</span>
      <button class="filter-chip ${!state.filters.projectId ? 'is-active' : ''}" data-project="">Semua</button>
      ${projectOptions}
      <span class="filter-label" style="margin-left:10px">Prioritas</span>
      ${['', 'low', 'medium', 'high', 'critical'].map((p) => `
        <button class="filter-chip ${state.filters.priority === p ? 'is-active' : ''}" data-priority="${p}">${p ? PRIORITY_LABELS[p] : 'Semua'}</button>`).join('')}
    </div>
    <div class="board">
      ${STATUS_COLUMNS.map((col) => {
        const items = state.tasks.filter((t) => t.status === col.id);
        return `
        <div class="column" data-status="${col.id}">
          <div class="column-head">
            <span class="column-title"><span class="dot" style="background:${col.color}"></span>${col.label}</span>
            <span class="column-count">${items.length}</span>
          </div>
          ${items.map(cardHTML).join('') || '<div class="empty" style="padding:18px"><strong>Kosong</strong>Tarik kartu ke sini</div>'}
        </div>`;
      }).join('')}
    </div>`;

  wireBoard(root);
}

function cardHTML(t) {
  const d = fmtRelative(t.dueDate);
  const colIdx = STATUS_COLUMNS.findIndex((c) => c.id === t.status);
  return `
  <article class="card" draggable="true" data-id="${t.id}">
    <div class="card-top">
      ${t.project ? `<span class="project-tag"><span class="dot" style="background:${t.project.color}"></span>${t.project.name}</span>` : ''}
      <span class="priority ${t.priority}">${PRIORITY_LABELS[t.priority]}</span>
    </div>
    <div class="card-title">${t.title}</div>
    <div class="card-foot">
      <span class="card-due ${d.cls === 'late' ? 'late' : ''}">⏱ ${fmtDate(t.dueDate)}</span>
      <span class="move-btns">
        ${colIdx > 0 ? `<button data-move="-1" title="Mundur">‹</button>` : ''}
        ${colIdx < STATUS_COLUMNS.length - 1 ? `<button data-move="1" title="Maju">›</button>` : ''}
      </span>
      ${t.assignee ? `<span class="avatar" style="--av:${avatarColor(t.assignee.name)}" title="${t.assignee.name}">${initials(t.assignee.name)}</span>` : ''}
    </div>
  </article>`;
}

function wireBoard(root) {
  root.querySelectorAll('.filter-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      if (chip.dataset.project !== undefined) state.filters.projectId = chip.dataset.project;
      if (chip.dataset.priority !== undefined) state.filters.priority = chip.dataset.priority;
      render();
    });
  });

  root.querySelectorAll('.card').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', card.dataset.id);
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    card.addEventListener('dblclick', () => openTaskModal(state.tasks.find((t) => t.id === card.dataset.id)));
    card.querySelectorAll('[data-move]').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const t = state.tasks.find((x) => x.id === card.dataset.id);
        const idx = STATUS_COLUMNS.findIndex((c) => c.id === t.status) + Number(btn.dataset.move);
        const next = STATUS_COLUMNS[idx];
        if (!next) return;
        try {
          await api(`/tasks/${t.id}`, { method: 'PATCH', body: { status: next.id } });
          toast(`Tugas dipindah ke ${next.label}`);
          render();
        } catch (err) { toast(err.message, 'err'); }
      });
    });
  });

  root.querySelectorAll('.column').forEach((colEl) => {
    colEl.addEventListener('dragover', (e) => { e.preventDefault(); colEl.classList.add('is-over'); });
    colEl.addEventListener('dragleave', () => colEl.classList.remove('is-over'));
    colEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      colEl.classList.remove('is-over');
      const id = e.dataTransfer.getData('text/plain');
      const status = colEl.dataset.status;
      const t = state.tasks.find((x) => x.id === id);
      if (!t || t.status === status) return;
      try {
        await api(`/tasks/${id}`, { method: 'PATCH', body: { status } });
        toast(`Tugas dipindah ke ${STATUS_COLUMNS.find((c) => c.id === status).label}`);
        render();
      } catch (err) { toast(err.message, 'err'); }
    });
  });
}

/* ---------- team ---------- */
async function renderTeam(root) {
  const { items } = await api('/team');
  root.innerHTML = `<div class="team-grid">
    ${items.map((m) => `
      <div class="member">
        <span class="avatar" style="--av:${avatarColor(m.name)}">${initials(m.name)}</span>
        <h4>${m.name}</h4>
        <span class="email">${m.email}</span>
        <span class="role-chip">${m.role}</span>
        <div class="member-stats">
          <div><strong>${m.taskCount}</strong><small>tugas aktif</small></div>
          <div><strong>${m.doneCount}</strong><small>selesai</small></div>
        </div>
      </div>`).join('')}
  </div>`;
}

/* ---------- activity ---------- */
async function renderActivity(root) {
  const { items } = await api('/activity');
  root.innerHTML = `<div class="panel"><div class="timeline">
    ${items.map((a) => `
      <div class="tl-item">
        <div class="tl-icon">${initials(a.actorName)}</div>
        <div><div class="tl-title"><strong>${a.actorName}</strong> — ${a.action} “${a.target}”</div>
        <div class="tl-meta">${fmtTime(a.at)}</div></div>
      </div>`).join('') || '<div class="empty">Belum ada aktivitas.</div>'}
  </div></div>`;
}

/* ---------- settings ---------- */
async function renderSettings(root) {
  const cfg = await api('/config');
  root.innerHTML = `
    <div class="grid-2">
      <div class="panel">
        <h3>Konfigurasi Runtime <span class="tag">dibaca dari environment variables</span></h3>
        <table class="config-table">
          <thead><tr><th>Kunci</th><th>Nilai</th></tr></thead>
          <tbody>
            <tr><td><code>APP_NAME</code></td><td>${cfg.appName}</td></tr>
            <tr><td><code>APP_VERSION</code></td><td>${cfg.version}</td></tr>
            <tr><td><code>NODE_ENV</code></td><td><code>${cfg.environment}</code></td></tr>
            <tr><td><code>TENANT</code></td><td>${state.me.tenant.name} (${state.me.tenant.plan})</td></tr>
          </tbody>
        </table>
        <p class="muted" style="margin-top:14px;font-size:12.5px">Konfigurasi tidak pernah ditulis di dalam kode — semua nilai berasal dari environment, sesuai prinsip <strong>Config</strong> Twelve-Factor App.</p>
      </div>
      <div class="panel">
        <h3>Twelve-Factor yang diterapkan</h3>
        <div class="factor-list">
          <div class="factor"><span class="factor-num">I</span><div><strong>Codebase</strong><p>Satu codebase (Git) berisi back-end &amp; front-end; satu aplikasi, banyak deploy.</p></div></div>
          <div class="factor"><span class="factor-num">II</span><div><strong>Dependencies</strong><p>Semua dependensi dideklarasikan di <code>package.json</code> + lock file, tidak mengandalkan paket global.</p></div></div>
          <div class="factor"><span class="factor-num">III</span><div><strong>Config</strong><p>PORT, DATA_DIR, SESSION_SECRET, dll. dibaca dari environment (.env) — kode sama, konfigurasi berbeda per environment.</p></div></div>
        </div>
      </div>
    </div>`;
}

/* ---------- task modal ---------- */
async function openTaskModal(task = null) {
  state.editingTask = task;
  if (!state.projects.length) {
    const res = await api('/projects');
    state.projects = res.items;
  }
  const members = await api('/team');

  $('#modal-title').textContent = task ? 'Edit Tugas' : 'Tugas Baru';
  $('#task-delete').hidden = !task;
  $('#tf-title').value = task ? task.title : '';
  $('#tf-project').innerHTML = state.projects
    .map((p) => `<option value="${p.id}" ${task && task.projectId === p.id ? 'selected' : ''}>${p.name}</option>`)
    .join('');
  $('#tf-assignee').innerHTML = `<option value="">— diri sendiri —</option>` + members.items
    .map((m) => `<option value="${m.id}" ${task && task.assigneeId === m.id ? 'selected' : ''}>${m.name}</option>`)
    .join('');
  $('#tf-status').value = task ? task.status : 'backlog';
  $('#tf-priority').value = task ? task.priority : 'medium';
  $('#tf-due').value = task && task.dueDate ? task.dueDate.slice(0, 10) : '';
  $('#task-modal').hidden = false;
  $('#tf-title').focus();
}

function closeTaskModal() {
  $('#task-modal').hidden = true;
  state.editingTask = null;
}

async function submitTaskForm(e) {
  e.preventDefault();
  const body = {
    title: $('#tf-title').value.trim(),
    projectId: $('#tf-project').value,
    assigneeId: $('#tf-assignee').value || state.me.user.id,
    status: $('#tf-status').value,
    priority: $('#tf-priority').value,
    dueDate: $('#tf-due').value || null,
  };
  try {
    if (state.editingTask) {
      await api(`/tasks/${state.editingTask.id}`, { method: 'PATCH', body });
      toast('Tugas diperbarui');
    } else {
      await api('/tasks', { method: 'POST', body });
      toast('Tugas baru dibuat');
    }
    closeTaskModal();
    render();
  } catch (err) {
    toast(err.message, 'err');
  }
}

async function deleteTask() {
  if (!state.editingTask) return;
  try {
    await api(`/tasks/${state.editingTask.id}`, { method: 'DELETE' });
    toast('Tugas dihapus');
    closeTaskModal();
    render();
  } catch (err) {
    toast(err.message, 'err');
  }
}

/* ---------- events ---------- */
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('#login-submit');
  const errBox = $('#login-error');
  errBox.hidden = true;
  btn.disabled = true;
  btn.textContent = 'Memproses…';
  try {
    const data = await api('/auth/login', {
      method: 'POST',
      body: { email: $('#login-email').value, password: $('#login-password').value },
    });
    localStorage.setItem(TOKEN_KEY, data.token);
    state.me = { user: data.user, tenant: data.tenant };
    state.projects = [];
    $('#login-password').value = '';
    showApp();
    switchView('dashboard');
    toast(`Selamat datang, ${data.user.name.split(' ')[0]}!`);
  } catch (err) {
    errBox.textContent = err.message;
    errBox.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk';
  }
});

$$('.demo-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('#login-email').value = chip.dataset.email;
    $('#login-password').value = 'demo123';
    $('#login-form').requestSubmit();
  });
});

$('#logout-btn').addEventListener('click', async () => {
  try { await api('/auth/logout', { method: 'POST' }); } catch { /* abaikan */ }
  localStorage.removeItem(TOKEN_KEY);
  state.me = null;
  showLogin();
});

$('#nav').addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (btn) switchView(btn.dataset.view);
});

$('#new-task-btn').addEventListener('click', () => openTaskModal());
$('#modal-close').addEventListener('click', closeTaskModal);
$('#task-modal').addEventListener('click', (e) => { if (e.target === $('#task-modal')) closeTaskModal(); });
$('#task-form').addEventListener('submit', submitTaskForm);
$('#task-delete').addEventListener('click', deleteTask);

$('#search').addEventListener('input', (e) => {
  state.filters.q = e.target.value.trim();
  if (state.view === 'board') {
    clearTimeout(window.__searchTimer);
    window.__searchTimer = setTimeout(render, 250);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#task-modal').hidden) closeTaskModal();
});

/* ---------- init ---------- */
loadSession();
