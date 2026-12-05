import express from 'express';
import { registerKytarioProxy } from './_lib/kytarioProxy.js';

// Vercel rewrites /api/proxy/kytario/* here; req.url keeps the original path,
// so the Express routes registered by registerKytarioProxy still match.
const app = express();
registerKytarioProxy(app);

export const config = {
  maxDuration: 30,
};

export default app;
