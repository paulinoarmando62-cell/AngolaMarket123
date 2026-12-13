import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function detectImageExtension(buf: Buffer): '.jpg' | '.png' | '.webp' | '.gif' | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return '.png';
  }
  // WebP: "RIFF" .... "WEBP"
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }
  // GIF: "GIF87a" or "GIF89a"
  const header6 = buf.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return '.gif';
  }
  return null;
}

function extractBufferFromJsonBody(body: unknown): Buffer | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as { dataUrl?: unknown; base64?: unknown };
  const raw =
    typeof record.dataUrl === 'string'
      ? record.dataUrl
      : typeof record.base64 === 'string'
        ? record.base64
        : '';
  if (!raw) return null;
  const commaIndex = raw.indexOf(',');
  const base64Payload = raw.startsWith('data:') && commaIndex !== -1 ? raw.slice(commaIndex + 1) : raw;
  const cleaned = base64Payload.trim();
  if (!cleaned) return null;
  const buf = Buffer.from(cleaned, 'base64');
  return buf.length > 0 ? buf : null;
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.post(
    '/api/upload',
    express.json({ limit: '15mb' }),
    (req: express.Request, res: express.Response, next: express.NextFunction) => {
      if (req.is('application/json')) {
        next();
        return;
      }
      express.raw({
        type: '*/*',
        limit: '15mb',
      })(req, res, next);
    },
    (req: express.Request, res: express.Response) => {
      const buffer = Buffer.isBuffer(req.body) ? req.body : extractBufferFromJsonBody(req.body);
      if (!buffer || buffer.length === 0) {
        res.status(400).json({ error: 'Ficheiro de imagem inválido ou vazio.' });
        return;
      }

      const ext = detectImageExtension(buffer);
      if (!ext) {
        res.status(400).json({ error: 'Formato não suportado. Usa JPEG, PNG, WebP ou GIF.' });
        return;
      }

      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }

      const filename = `${crypto.randomUUID()}${ext}`;
      const targetPath = path.join(UPLOADS_DIR, filename);

      fs.writeFile(targetPath, buffer, (err) => {
        if (err) {
          res.status(500).json({ error: 'Erro ao guardar imagem no servidor.' });
          return;
        }
        res.status(201).json({ url: `/uploads/${filename}` });
      });
    },
    (
      err: { status?: number; type?: string; message?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      const status = err?.status === 413 || err?.type === 'entity.too.large' ? 413 : 400;
      res.status(status).json({
        error:
          status === 413
            ? 'A imagem é demasiado grande (máximo 15 MB). Escolhe uma foto menor.'
            : 'Erro ao processar os dados da imagem enviada.',
      });
    }
  );

  app.get('/uploads/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename);
    if (!/^[a-f0-9-]+\.(jpg|png|webp|gif)$/i.test(safeName)) {
      res.status(404).end();
      return;
    }
    const filePath = path.join(UPLOADS_DIR, safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(filePath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AngolaMarket server running on http://0.0.0.0:${port}`);
  });
}

startServer();
