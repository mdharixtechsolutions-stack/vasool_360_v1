import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { getDbStatus } from './config/db.js';
import authRoutes from './routes/authRoutes.js';
import masterRoutes from './routes/masterRoutes.js';
import lineInvestRoutes from './routes/lineInvestRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import loanRoutes from './routes/loanRoutes.js';
import collectionRoutes from './routes/collectionRoutes.js';
import approvalRoutes from './routes/approvalRoutes.js';
import accountRoutes from './routes/accountRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';

export function createBackendApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  const allowedOrigins = new Set(
    [
      process.env.APP_URL,
      process.env.CORS_ORIGIN,
      'http://localhost:3000',
      'http://127.0.0.1:3000',
    ].filter(Boolean)
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (allowedOrigins.has(origin) || origin.endsWith('.run.app')) {
          return callback(null, true);
        }
        return callback(new Error('Origin not permitted by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      app: 'Vasool360 API',
      db: getDbStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/master', masterRoutes);
  app.use('/api', masterRoutes);
  app.use('/api/line-investments', lineInvestRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/loans', loanRoutes);
  app.use('/api/collections', collectionRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/accounts', accountRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api', reportRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, error: `API route not found: ${req.method} ${req.originalUrl}` });
  });

  app.use((err, req, res, next) => {
    const status = err.statusCode || 500;
    const message = status >= 500 ? 'Internal server error while processing request' : err.message;
    if (status >= 500) {
      console.error('[Vasool360 API Error]', err.message);
    }
    if (res.headersSent) return next(err);
    return res.status(status).json({ ok: false, error: message });
  });

  return app;
}
