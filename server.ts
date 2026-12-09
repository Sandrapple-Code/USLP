import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { getEnvConfig } from './server/config/env.ts';
import { systemRouter } from './server/routes/systemRoutes.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { academicsRouter } from './server/routes/academicsRoutes.ts';
import { contentRouter } from './server/routes/contentRoutes.ts';
import { aiRouter } from './server/routes/aiRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const { port } = getEnvConfig();

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'MIT Manipal Unified Academic Platform' });
  });

  // Mount modular full-stack API routes
  app.use('/api/system', systemRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/academics', academicsRouter);
  app.use('/api/content', contentRouter);
  app.use('/api/ai', aiRouter);

  // Express error handler (catches Multer size/type rejections and JSON syntax errors cleanly)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    const status = message.includes('Unsupported') || message.includes('File too large') ? 400 : 500;
    res.status(status).json({ error: message });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MIT Manipal Unified Academic Platform listening on http://localhost:${port}`);
  });
}

startServer();
