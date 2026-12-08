'use strict';

/**
 * Smoke test TaskFlow — memverifikasi API utama & isolasi antar tenant.
 * Jalankan: node tests/smoke.test.js (server harus sudah berjalan di PORT)
 */

const BASE = process.env.BASE_URL || 'http://127.0.0.1:4000';

let passed = 0;
let failed = 0;

function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failed++;
    console.error(`  ✗ ${name} ${detail}`);
  }
}

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

(async () => {
  console.log(`Smoke test → ${BASE}\n`);

  // 1. Health & config
  const health = await req('/health');
  check('GET /health → 200 ok', health.status === 200 && health.data.status === 'ok');
  const cfg = await req('/config');
  check('GET /config → menyajikan konfigurasi public', cfg.status === 200 && cfg.data.appName && cfg.data.version);

  // 2. Auth: kredensial salah ditolak
  const bad = await req('/auth/login', { method: 'POST', body: { email: 'andini@acme.co.id', password: 'salah' } });
  check('POST /auth/login (password salah) → 401', bad.status === 401);

  // 3. Auth: kredensial benar
  const loginA = await req('/auth/login', {
    method: 'POST',
    body: { email: 'andini@acme.co.id', password: 'demo123' },
  });
  check('POST /auth/login (Acme) → 200 + token', loginA.status === 200 && !!loginA.data.token);
  const tokenA = loginA.data.token;

  const loginB = await req('/auth/login', {
    method: 'POST',
    body: { email: 'eka@nusantara.co.id', password: 'demo123' },
  });
  const tokenB = loginB.data.token;
  check('POST /auth/login (Nusantara) → 200 + token', loginB.status === 200 && !!loginB.data.token);

  // 4. Endpoint tanpa auth ditolak
  const noAuth = await req('/tasks');
  check('GET /tasks tanpa token → 401', noAuth.status === 401);

  // 5. Isolasi tenant: task tenant A tidak terlihat oleh tenant B
  const tasksA = await req('/tasks', { token: tokenA });
  check('GET /tasks (Acme) → memuat data Acme', tasksA.status === 200 && tasksA.data.items.length > 0);

  const created = await req('/tasks', {
    method: 'POST',
    token: tokenA,
    body: {
      title: '[TEST] isolasi tenant',
      projectId: tasksA.data.items[0].projectId,
      status: 'backlog',
      priority: 'low',
    },
  });
  check('POST /tasks (Acme) → 201', created.status === 201);

  const seenByB = await req('/tasks', { token: tokenB });
  const leaked = seenByB.data.items.some((t) => t.id === created.data.item.id);
  check('Tenant Nusantara TIDAK melihat task Acme (isolasi multi-tenant)', !leaked);

  // 6. Patch & delete
  const patched = await req(`/tasks/${created.data.item.id}`, {
    method: 'PATCH',
    token: tokenA,
    body: { status: 'done' },
  });
  check('PATCH /tasks/:id → status done', patched.status === 200 && patched.data.item.status === 'done');

  const patchByB = await req(`/tasks/${created.data.item.id}`, { method: 'PATCH', token: tokenB, body: { status: 'backlog' } });
  check('PATCH task Acme oleh tenant lain → 404 (terisolasi)', patchByB.status === 404);

  const del = await req(`/tasks/${created.data.item.id}`, { method: 'DELETE', token: tokenA });
  check('DELETE /tasks/:id → ok', del.status === 200);

  // 7. Dashboard
  const dash = await req('/dashboard', { token: tokenA });
  check('GET /dashboard → statistik lengkap', dash.status === 200 && dash.data.stats && dash.data.byProject.length > 0);

  // 8. Front-end disajikan
  const home = await fetch(BASE);
  const html = await home.text();
  check('GET / → front-end disajikan', home.status === 200 && html.includes('TaskFlow'));

  console.log(`\nHasil: ${passed} lulus, ${failed} gagal`);
  process.exit(failed ? 1 : 0);
})().catch((err) => {
  console.error('Smoke test gagal berjalan:', err.message);
  process.exit(1);
});
