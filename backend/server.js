import 'dotenv/config';
import { initDatabasePool, getDbStatus } from './config/db.js';
import { createBackendApp } from './app.js';

const PORT = Number(process.env.PORT || 3001);

async function startBackend() {
  await initDatabasePool();
  const app = createBackendApp();
  app.listen(PORT, '0.0.0.0', () => {
    const status = getDbStatus();
    console.log(`Vasool360 API Server listening on port ${PORT} [${status.mode}]`);
  });
}

startBackend();
