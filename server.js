const express = require('express');
const jsonServer = require('json-server');
const { reconcileOrders } = require('./api/reconcile-csv');

const server = jsonServer.create();
const router = jsonServer.router('data.json');
const middlewares = jsonServer.defaults({ static: './' });

// Block direct static access to backend/database/ops files
server.use((req, res, next) => {
  const p = req.path.toLowerCase();
  const blocked = ['/data.json', '/package.json', '/package-lock.json', '/server.js', '/.env', '/.env.example'];
  if (blocked.includes(p) || p.startsWith('/ops-kit') || p.startsWith('/api/')) {
    return res.status(404).end();
  }
  next();
});

server.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', version: '3.0.0' });
});

server.use(express.json());

// Optional local/demo reconciliation endpoint matching WhatsApp_Orders against CSV rows
server.post('/reconcile-preview', (req, res) => {
  const { orders = [], csvTransactions = [], tolerance = 100 } = req.body || {};
  const results = reconcileOrders(orders, csvTransactions, Number(tolerance) || 100);
  res.status(200).json({ count: results.length, results });
});

server.use(middlewares);
server.use(router);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Nyx Store 3.0 API running on port ${PORT}`);
});
