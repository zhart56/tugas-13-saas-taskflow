'use strict';

/**
 * Seed data demo untuk 3 tenant.
 * Dipanggil hanya saat database kosong dan SEED_DEMO_DATA=true.
 */

const { hashPassword } = require('./passwords');

const day = 24 * 60 * 60 * 1000;
const at = (offsetDays) => new Date(Date.now() + offsetDays * day).toISOString();

function buildSeed() {
  const demoHash = hashPassword('demo123');
  const tenants = [];
  const users = [];
  const projects = [];
  const tasks = [];
  const activity = [];

  let seq = 0;
  const id = (prefix) => `${prefix}-${String(++seq).padStart(4, '0')}`;

  const tenantsSpec = [
    {
      slug: 'acme',
      name: 'PT Acme Sejahtera',
      plan: 'Business',
      users: [
        ['Andini Prameswari', 'andini@acme.co.id', 'admin'],
        ['Bagus Setiawan', 'bagus@acme.co.id', 'member'],
        ['Citra Lestari', 'citra@acme.co.id', 'member'],
        ['Dimas Prakoso', 'dimas@acme.co.id', 'member'],
      ],
      projects: [
        ['Peluncuran Produk Q1', '#4f46e5'],
        ['Migrasi ERP', '#0ea5e9'],
      ],
    },
    {
      slug: 'nusantara',
      name: 'Nusantara Grup',
      plan: 'Enterprise',
      users: [
        ['Eka Wibowo', 'eka@nusantara.co.id', 'admin'],
        ['Farah Aulia', 'farah@nusantara.co.id', 'member'],
        ['Gilang Ramadhan', 'gilang@nusantara.co.id', 'member'],
        ['Hana Zahira', 'hana@nusantara.co.id', 'member'],
      ],
      projects: [
        ['Ekspansi Cabang 2027', '#10b981'],
        ['Website Korporat', '#f59e0b'],
      ],
    },
    {
      slug: 'siberindo',
      name: 'Siberindo Teknologi',
      plan: 'Starter',
      users: [
        ['Indra Kusuma', 'indra@siberindo.co.id', 'admin'],
        ['Kartika Dewi', 'kartika@siberindo.co.id', 'member'],
        ['Lukman Hakim', 'lukman@siberindo.co.id', 'member'],
      ],
      projects: [
        ['Aplikasi Mobile V2', '#8b5cf6'],
        ['Audit Keamanan', '#ef4444'],
      ],
    },
  ];

  for (const t of tenantsSpec) {
    const tenantId = id('tenant');
    tenants.push({
      id: tenantId,
      slug: t.slug,
      name: t.name,
      plan: t.plan,
      createdAt: at(-120),
    });

    const userIdByEmail = {};
    for (const [name, email, role] of t.users) {
      const uid = id('usr');
      userIdByEmail[email] = uid;
      users.push({
        id: uid,
        tenantId,
        name,
        email,
        role,
        passwordHash: demoHash,
        createdAt: at(-100),
      });
    }

    const projectIdByName = {};
    for (const [name, color] of t.projects) {
      const pid = id('prj');
      projectIdByName[name] = pid;
      projects.push({ id: pid, tenantId, name, color, createdAt: at(-90) });
    }

    const taskSpecs = t.slug === 'acme' ? acmeTasks : t.slug === 'nusantara' ? nusantaraTasks : siberindoTasks;
    for (const [projectName, title, status, priority, assigneeIdx, dueOffset] of taskSpecs) {
      const assignee = t.users[assigneeIdx];
      tasks.push({
        id: id('task'),
        tenantId,
        projectId: projectIdByName[projectName],
        title,
        status,
        priority,
        assigneeId: userIdByEmail[assignee[1]],
        dueDate: at(dueOffset),
        createdAt: at(-30),
        updatedAt: at(-1),
      });
    }

    activity.push(
      {
        id: id('act'),
        tenantId,
        actorName: t.users[0][0],
        action: 'Membuat papan proyek',
        target: t.projects[0][0],
        at: at(-5),
      },
      {
        id: id('act'),
        tenantId,
        actorName: t.users[1][0],
        action: 'Menyelesaikan tugas',
        target: taskSpecs.find((s) => s[2] === 'done')[1],
        at: at(-2),
      },
      {
        id: id('act'),
        tenantId,
        actorName: t.users[0][0],
        action: 'Mengundang anggota tim',
        target: t.users[3] ? t.users[3][0] : t.users[2][0],
        at: at(-1),
      }
    );
  }

  return { tenants, users, projects, tasks, activity, sessions: [] };
}

/* status: backlog | in_progress | review | done
   priority: low | medium | high | critical */
const acmeTasks = [
  ['Peluncuran Produk Q1', 'Riset kompetitor & positioning harga', 'done', 'high', 1, -6],
  ['Peluncuran Produk Q1', 'Menyusun landing page produk', 'done', 'medium', 2, -3],
  ['Peluncuran Produk Q1', 'Kampanye email pre-launch', 'in_progress', 'high', 1, 3],
  ['Peluncuran Produk Q1', 'Materi demo untuk tim sales', 'in_progress', 'medium', 3, 5],
  ['Peluncuran Produk Q1', 'Uji coba beta bersama 10 pelanggan', 'review', 'critical', 0, 2],
  ['Migrasi ERP', 'Pemetaan proses bisnis lama', 'done', 'medium', 2, -10],
  ['Migrasi ERP', 'Persiapan data master & validasi', 'in_progress', 'critical', 3, 1],
  ['Migrasi ERP', 'UAT bersama divisi keuangan', 'backlog', 'high', 0, 9],
  ['Migrasi ERP', 'Training pengguna akhir', 'backlog', 'low', 1, 14],
];

const nusantaraTasks = [
  ['Ekspansi Cabang 2027', 'Studi kelayakan 5 kota baru', 'done', 'high', 1, -8],
  ['Ekspansi Cabang 2027', 'Pengurusan perizinan cabang Surabaya', 'in_progress', 'high', 2, 4],
  ['Ekspansi Cabang 2027', 'Rekrutmen manajer cabang regional', 'in_progress', 'critical', 0, 6],
  ['Ekspansi Cabang 2027', 'Negosiasi sewa ruko Makassar', 'backlog', 'medium', 3, 11],
  ['Website Korporat', 'Audit konten & struktur informasi', 'done', 'low', 3, -4],
  ['Website Korporat', 'Desain ulang halaman beranda', 'review', 'medium', 1, 2],
  ['Website Korporat', 'Integrasi form leads ke CRM', 'in_progress', 'high', 2, 7],
  ['Website Korporat', 'Optimasi SEO teknis', 'backlog', 'low', 0, 16],
];

const siberindoTasks = [
  ['Aplikasi Mobile V2', 'Desain sistem arsitektur v2', 'done', 'critical', 1, -7],
  ['Aplikasi Mobile V2', 'Implementasi modul autentikasi biometrik', 'in_progress', 'high', 2, 3],
  ['Aplikasi Mobile V2', 'Perbaikan crash pada mode offline', 'in_progress', 'critical', 0, 1],
  ['Aplikasi Mobile V2', 'Uji performa 10.000 pengguna', 'backlog', 'high', 1, 10],
  ['Audit Keamanan', 'Penetration test aplikasi web', 'review', 'critical', 0, 0],
  ['Audit Keamanan', 'Review kebijakan akses internal', 'backlog', 'medium', 2, 8],
];

module.exports = { buildSeed };
