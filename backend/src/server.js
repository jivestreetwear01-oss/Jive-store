import { assertEnv, env } from './config/env.js';
import { connectDB } from './config/db.js';
import app from './app.js';
import { upgradeUserIndexes } from './models/User.js';

assertEnv();

connectDB()
  .then(() => {
    upgradeUserIndexes().catch((err) => console.error('User index upgrade failed:', err.message));
    const server = app.listen(env.port, () => console.log(`JIVE API running on http://localhost:${env.port}/api (${env.nodeEnv})`));
    const shutdown = () => server.close(() => process.exit(0));
    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  })
  .catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });

process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
