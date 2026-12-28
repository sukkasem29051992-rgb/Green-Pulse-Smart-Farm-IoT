import express, { type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isAllowedGasUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/')
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/gas/health', (_req: Request, res: Response) => {
    res.json({ ok: true, mode: 'google-apps-script-proxy', ts: Date.now() });
  });

  // SSRF-safe CORS-bypassing proxy for Google Apps Script Web App (/exec)
  app.post('/api/gas/proxy', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        gasUrl?: string;
        method?: 'GET' | 'POST';
        payload?: Record<string, unknown>;
      };

      const target = isAllowedGasUrl(String(body.gasUrl ?? ''));
      if (!target) {
        res.status(400).json({
          ok: false,
          error: 'URL ต้องขึ้นต้นด้วย https://script.google.com/macros/s/ เท่านั้น',
        });
        return;
      }

      const method = body.method === 'GET' ? 'GET' : 'POST';
      const payload = body.payload ?? {};

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);

      let gasRes: globalThis.Response;
      try {
        if (method === 'GET') {
          const url = new URL(target.toString());
          for (const [k, v] of Object.entries(payload)) {
            if (v !== undefined && v !== null) {
              url.searchParams.set(k, String(v));
            }
          }
          gasRes = await fetch(url.toString(), {
            method: 'GET',
            redirect: 'follow',
            signal: controller.signal,
          });
        } else {
          gasRes = await fetch(target.toString(), {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(payload),
            redirect: 'follow',
            signal: controller.signal,
          });
        }
      } finally {
        clearTimeout(timeout);
      }

      const text = await gasRes.text();
      let json: unknown;
      try {
        json = JSON.parse(text);
      } catch {
        res.status(502).json({
          ok: false,
          error:
            'Google Apps Script ไม่ได้ตอบกลับเป็น JSON — กรุณาตรวจสอบว่าตั้งค่า Deploy เป็น "ทุกคน (Anyone)" และใช้ URL ที่ลงท้ายด้วย /exec',
          preview: text.slice(0, 180),
        });
        return;
      }

      res.status(gasRes.ok ? 200 : 502).json(json);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      res.status(502).json({
        ok: false,
        error: msg.includes('aborted')
          ? 'หมดเวลาเชื่อมต่อ Google Apps Script (timeout)'
          : `เชื่อมต่อ Google Apps Script ไม่สำเร็จ: ${msg}`,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`GreenPulse server running at http://localhost:${port}`);
  });
}

void startServer();
