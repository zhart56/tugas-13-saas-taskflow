'use strict';

const express = require('express');
const store = require('../store');
const logger = require('../logger');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const db = store.load();

const STATUSES = ['backlog', 'in_progress', 'review', 'done'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];

function tenantScope(req) {
  return db.tasks.filter((t) => t.tenantId === req.auth.tenant.id);
}

function findTask(req, res) {
  const task = db.tasks.find((t) => t.id === req.params.id && t.tenantId === req.auth.tenant.id);
  if (!task) {
    res.status(404).json({ error: 'not_found', message: 'Tugas tidak ditemukan.' });
    return null;
  }
  return task;
}

function logActivity(req, action, target) {
  db.activity.push({
    id: store.nextId('act'),
    tenantId: req.auth.tenant.id,
    actorName: req.auth.user.name,
    action,
    target,
    at: new Date().toISOString(),
  });
  // Batasi riwayat aktivitas per tenant agar file tetap ramping.
  const own = db.activity.filter((a) => a.tenantId === req.auth.tenant.id);
  if (own.length > 200) {
    const oldest = own[0].id;
    db.activity = db.activity.filter((a) => a.id !== oldest);
  }
}

function decorate(task) {
  const assignee = db.users.find((u) => u.id === task.assigneeId);
  const project = db.projects.find((p) => p.id === task.projectId);
  return {
    ...task,
    assignee: assignee ? { id: assignee.id, name: assignee.name, role: assignee.role } : null,
    project: project ? { id: project.id, name: project.name, color: project.color } : null,
  };
}

router.get('/tasks', requireAuth, (req, res) => {
  const { status, priority, projectId, q } = req.query;
  let items = tenantScope(req);
  if (status && STATUSES.includes(status)) items = items.filter((t) => t.status === status);
  if (priority && PRIORITIES.includes(priority)) items = items.filter((t) => t.priority === priority);
  if (projectId) items = items.filter((t) => t.projectId === projectId);
  if (q) {
    const needle = String(q).toLowerCase();
    items = items.filter((t) => t.title.toLowerCase().includes(needle));
  }
  items = [...items].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));
  res.json({ items: items.map(decorate), total: items.length });
});

router.post('/tasks', requireAuth, (req, res) => {
  const { title, projectId, status, priority, assigneeId, dueDate } = req.body || {};
  if (!title || String(title).trim() === '') {
    return res.status(400).json({ error: 'bad_request', message: 'Judul tugas wajib diisi.' });
  }
  const project = db.projects.find((p) => p.id === projectId && p.tenantId === req.auth.tenant.id);
  if (!project) {
    return res.status(400).json({ error: 'bad_request', message: 'Proyek tidak valid.' });
  }
  if (assigneeId) {
    const assignee = db.users.find((u) => u.id === assigneeId && u.tenantId === req.auth.tenant.id);
    if (!assignee) {
      return res.status(400).json({ error: 'bad_request', message: 'Assignee tidak ada di tenant ini.' });
    }
  }
  if (status && !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'bad_request', message: `Status harus salah satu dari: ${STATUSES.join(', ')}` });
  }
  if (priority && !PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: 'bad_request', message: `Prioritas harus salah satu dari: ${PRIORITIES.join(', ')}` });
  }
  const now = new Date().toISOString();
  const task = {
    id: store.nextId('task'),
    tenantId: req.auth.tenant.id,
    title: String(title).trim().slice(0, 160),
    projectId,
    status: status || 'backlog',
    priority: priority || 'medium',
    assigneeId: assigneeId || req.auth.user.id,
    dueDate: dueDate ? new Date(dueDate).toISOString() : null,
    createdAt: now,
    updatedAt: now,
  };
  db.tasks.push(task);
  logActivity(req, 'Menambahkan tugas', task.title);
  store.save();
  logger.info('Tugas dibuat', { tenant: req.auth.tenant.slug, task: task.id });
  res.status(201).json({ item: decorate(task) });
});

router.patch('/tasks/:id', requireAuth, (req, res) => {
  const task = findTask(req, res);
  if (!task) return;
  const allowed = ['title', 'projectId', 'status', 'priority', 'assigneeId', 'dueDate'];
  const changes = req.body || {};
  for (const key of allowed) {
    if (!(key in changes)) continue;
    if (key === 'status' && !STATUSES.includes(changes.status)) {
      return res.status(400).json({ error: 'bad_request', message: 'Status tidak valid.' });
    }
    if (key === 'priority' && !PRIORITIES.includes(changes.priority)) {
      return res.status(400).json({ error: 'bad_request', message: 'Prioritas tidak valid.' });
    }
    if (key === 'assigneeId' && changes.assigneeId) {
      const assignee = db.users.find((u) => u.id === changes.assigneeId && u.tenantId === req.auth.tenant.id);
      if (!assignee) {
        return res.status(400).json({ error: 'bad_request', message: 'Assignee tidak ada di tenant ini.' });
      }
    }
    if (key === 'projectId' && changes.projectId) {
      const project = db.projects.find((p) => p.id === changes.projectId && p.tenantId === req.auth.tenant.id);
      if (!project) {
        return res.status(400).json({ error: 'bad_request', message: 'Proyek tidak valid.' });
      }
    }
    task[key] = changes[key];
  }
  task.updatedAt = new Date().toISOString();
  if (changes.status) {
    logActivity(req, changes.status === 'done' ? 'Menyelesaikan tugas' : 'Memindahkan tugas', task.title);
  } else {
    logActivity(req, 'Memperbarui tugas', task.title);
  }
  store.save();
  logger.info('Tugas diperbarui', { tenant: req.auth.tenant.slug, task: task.id });
  res.json({ item: decorate(task) });
});

router.delete('/tasks/:id', requireAuth, (req, res) => {
  const task = findTask(req, res);
  if (!task) return;
  db.tasks = db.tasks.filter((t) => t.id !== task.id);
  logActivity(req, 'Menghapus tugas', task.title);
  store.save();
  logger.info('Tugas dihapus', { tenant: req.auth.tenant.slug, task: task.id });
  res.json({ ok: true });
});

module.exports = { router, STATUSES, PRIORITIES, decorate };
