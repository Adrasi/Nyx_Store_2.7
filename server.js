const jsonServer = require('json-server');
const server = jsonServer.create();
const router = jsonServer.router('data.json');
const middlewares = jsonServer.defaults({ static: './' });

// Prevent raw file downloads of backend/database files
server.use((req, res, next) => {
  const blocked = ['/data.json', '/package.json', '/package-lock.json', '/server.js'];
  if (blocked.includes(req.path.toLowerCase())) {
    return res.status(404).end();
  }
  next();
});

server.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok' });
});

server.use(middlewares);
server.use(router);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Nyx Store API running on port ${PORT}`);
});
