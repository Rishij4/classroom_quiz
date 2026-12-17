import http from 'http';
import { env, validateEnv } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import { initSocketServer } from './socket/socketHandler.js';

async function startServer() {
  validateEnv();
  await connectDB();

  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(env.PORT, () => {
    console.log(`Server listening on http://localhost:${env.PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
