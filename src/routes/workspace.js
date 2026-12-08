'use strict';

const express = require('express');
const store = require('../store');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');
const { decorate } = require('./tasks');

const router = express.Router();
const db = store.load();

const isOverdue = (task) =>
  task.status !== 'done' && task.dueDate && new Date(task.dueDate) < new Date();

router.get('/dashboard', requireAuth, (req, res) => {
  const tenantId = req.auth.tenant.id;
  const tasks = db.tasks.filter((t) => t.tenantId === tenantId);
  const done = tasks.filter((t) => t.status === 'done').length;
  const inProgress = tasks.filter((t) => t.status === 'in_progress').length;
  const review = tasks.filter((t) => t.status === 'review').length;
  const backlog = tasks.filter((t) => t.status === 'backlog').length;
  const overdue = tasks.filter(isOverdue).length;

  const byProject = db.projects
    .filter((p) => p.tenantId === tenantId)
    .map((p) => {
      const items = tasks.filter((t) => t.projectId === p.id);
      const completed = items.filter((t) => t.status === 'done').length;
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        total: items.length,
        completed,
        progress: items.length ? Math.round((completed / items.length) * 100) : 0,
      };
    });

  const upcoming = tasks
    .filter((t) => t.status !== 'done' && t.dueDate)
    .sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate))
    .slice(0, 5)
    .map(decorate);

  const recentActivity = db.activity
    .filter((a) => a.tenantId === tenantId)
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 6);

  res.json({
    stats: {
      total: tasks.length,
      done,
      inProgress,
      review,
      backlog,
      overdue,
      completionRate: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
    },
    byProject,
    upcoming,
    recentActivity,
  });
});

router.get('/projects', requireAuth, (req, res) => {
  res.json({
    items: db.projects
      .filter((p) => p.tenantId === req.auth.tenant.id)
      .map((p) => ({ ...p, taskCount: db.tasks.filter((t) => t.projectId === p.id).length })),
  });
});

router.get('/team', requireAuth, (req, res) => {
  const tenantId = req.auth.tenant.id;
  const members = db.users
    .filter((u) => u.tenantId === tenantId)
    .map((u) => {
      const own = db.tasks.filter((t) => t.assigneeId === u.id);
      return {
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        taskCount: own.length,
        doneCount: own.filter((t) => t.status === 'done').length,
      };
    })
    .sort((a, b) => b.taskCount - a.taskCount);
  res.json({ items: members });
});

router.get('/activity', requireAuth, (req, res) => {
  res.json({
    items: db.activity
      .filter((a) => a.tenantId === req.auth.tenant.id)
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .slice(0, 50),
  });
});

router.get('/config', (req, res) => {
  res.json({
    appName: config.appName,
    version: config.appVersion,
    environment: config.environment,
  });
});

router.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime(), environment: config.environment });
});

module.exports = router;
