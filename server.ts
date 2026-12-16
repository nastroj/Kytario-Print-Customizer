// Clean up invalid global __dirname / __filename if set to '.' by runtime environment
if (typeof globalThis !== 'undefined') {
  if ((globalThis as any).__dirname === '.') {
    delete (globalThis as any).__dirname;
  }
  if ((globalThis as any).__filename === '.') {
    delete (globalThis as any).__filename;
  }
}

import express from 'express';
import http from 'http';
import { registerKytarioProxy } from './api/_lib/kytarioProxy.ts';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function createServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const distPath = path.join(__dirname, 'dist');
  const isDev = process.env.npm_lifecycle_event === 'dev' || process.env.NODE_ENV === 'development';
  const isProd = !isDev && (process.env.NODE_ENV === 'production' || fs.existsSync(distPath));

  // Load .env file into process.env if present
  const envFilePath = path.join(__dirname, '.env');
  if (fs.existsSync(envFilePath)) {
    try {
      const envContent = fs.readFileSync(envFilePath, 'utf-8');
      for (const line of envContent.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const [key, ...vals] = trimmed.split('=');
        const varKey = key?.trim();
        if (varKey && !(varKey in process.env)) {
          process.env[varKey] = vals
            .join('=')
            .trim()
            .replace(/^["']|["']$/g, '');
        }
      }
    } catch {}
  }

  const envBase = (process.env.BASE_PATH || process.env.BASE_URL || '').trim();
  let expressBase = '/';
  if (envBase && envBase !== './' && envBase !== '.') {
    expressBase = envBase.startsWith('/') ? envBase : `/${envBase}`;
    if (!expressBase.endsWith('/')) {
      expressBase = `${expressBase}/`;
    }
  }

  // Health check for Cloud Run
  app.get('/health', (_req, res) => res.status(200).send('OK'));

  registerKytarioProxy(app);

  if (!isProd) {
    console.log('Starting in development mode with Vite middleware...');
    try {
      const { createServer: createViteServer } = await import('vite');
      const disableHmr = process.env.DISABLE_HMR === 'true';
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      console.error('Failed to initialize Vite server:', err);
      process.exit(1);
    }
  } else {
    console.log(`Starting in production mode, serving from: ${distPath}`);
    const setStaticHeaders = (res: express.Response, filePath: string) => {
      const fileName = path.basename(filePath);
      if (fileName === 'sw.js' || fileName === 'index.html' || fileName === '404.html') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      } else if (fileName === 'manifest.webmanifest') {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    };

    if (expressBase !== '/') {
      app.use(expressBase, express.static(distPath, { setHeaders: setStaticHeaders }));
    }
    app.use(express.static(distPath, { setHeaders: setStaticHeaders }));
    app.get('*', (req, res) => {
      // Avoid returning index.html for missing static files (like .js, .css, images)
      const ext = path.extname(req.path);
      if (ext && ext !== '.html') {
        return res.status(404).send('Not Found');
      }

      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Not Found - dist/index.html missing. Run npm run build first.');
      }
    });
  }

  // Parse CLI args (e.g. --port 3000 or -p 3000)
  let cliPort: number | undefined;
  for (let i = 2; i < process.argv.length; i++) {
    if ((process.argv[i] === '--port' || process.argv[i] === '-p') && process.argv[i + 1]) {
      const parsed = Number(process.argv[i + 1]);
      if (!isNaN(parsed) && parsed > 0) {
        cliPort = parsed;
        break;
      }
    }
  }

  // Determine listening port: prefer CLI --port, then 3000 in dev mode, then process.env.PORT (unless colliding with Nginx on 8080)
  let port = cliPort || (isDev ? 3000 : Number(process.env.PORT) || 3000);
  if (process.env.NGINX_PORT && String(port) === String(process.env.NGINX_PORT)) {
    port = Number(process.env.DEFAULT_APP_PORT) || 3000;
  }

  httpServer.listen(Number(port), '0.0.0.0', () => {
    console.log(`Server listening on port ${port} (0.0.0.0)`);
  });
}

createServer().catch((err) => {
  console.error('Critical server startup error:', err);
  process.exit(1);
});
