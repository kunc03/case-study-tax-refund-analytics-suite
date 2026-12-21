import { existsSync, readFileSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve } from 'node:path';
import {
  advanceTaxRefundWizardStep,
  evaluateStrategyAnalytics,
  exportAnalyticsCsv,
  getTaxRefundState,
  resetTaxRefundWizard,
  scanTaxReceiptQr,
  StoreHttpError,
} from './store/vortexStore.ts';

const DIST_DIR = resolve(process.cwd(), 'dist');

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
};

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(data));
}

async function readJsonBody<T = Record<string, any>>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {} as T;
  return JSON.parse(raw) as T;
}

function serveStaticAsset(pathname: string, res: ServerResponse): boolean {
  if (!existsSync(DIST_DIR)) return false;
  const normalized = pathname === '/' ? '/index.html' : pathname;
  const candidate = resolve(join(DIST_DIR, normalized.replace(/^\/+/, '')));
  if (!candidate.startsWith(DIST_DIR)) return false;

  const target = existsSync(candidate) && statSync(candidate).isFile()
    ? candidate
    : join(DIST_DIR, 'index.html');

  if (!existsSync(target)) return false;
  const mime = MIME_MAP[extname(target)] || 'application/octet-stream';
  res.writeHead(200, { 'content-type': mime });
  res.end(readFileSync(target));
  return true;
}

export async function handleVortexRequest(req: IncomingMessage, res: ServerResponse) {
  const method = (req.method || 'GET').toUpperCase();
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const rewrittenPath = url.searchParams.get('__kb_path');
  const pathname = rewrittenPath !== null ? `/api/${rewrittenPath.replace(/^\/+/, '')}` : url.pathname;

  try {
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        status: 'ok',
        service: 'vortexpay-tax-risk-dummy-backend',
        mode: 'synthetic-in-memory',
        timestamp: new Date().toISOString(),
      });
    }

    if (method === 'GET' && pathname === '/api/tax-refund/state') {
      return sendJson(res, 200, getTaxRefundState());
    }

    if (method === 'POST' && pathname === '/api/tax-refund/reset') {
      return sendJson(res, 200, resetTaxRefundWizard());
    }

    if (method === 'POST' && pathname === '/api/tax-refund/scan') {
      const body = await readJsonBody<{ rawQr?: string }>(req);
      return sendJson(res, 200, scanTaxReceiptQr(String(body.rawQr || '')));
    }

    if (method === 'POST' && pathname === '/api/tax-refund/advance') {
      const body = await readJsonBody<any>(req);
      return sendJson(res, 200, advanceTaxRefundWizardStep(body));
    }

    if (method === 'POST' && pathname === '/api/analytics/evaluate') {
      const body = await readJsonBody<any>(req);
      return sendJson(res, 200, evaluateStrategyAnalytics(body));
    }

    if (method === 'GET' && pathname === '/api/analytics/export.csv') {
      const strat = url.searchParams.get('strategy') || 'balanced';
      const csv = exportAnalyticsCsv(strat);
      res.writeHead(200, {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="vortexpay-${strat}-risk.csv"`,
      });
      res.end(csv);
      return;
    }

    if (!pathname.startsWith('/api/') && serveStaticAsset(pathname, res)) {
      return;
    }

    return sendJson(res, 404, { error: 'Not Found', path: pathname });
  } catch (err: any) {
    if (err instanceof StoreHttpError) {
      return sendJson(res, err.statusCode, { error: err.code, message: err.message });
    }
    return sendJson(res, 500, { error: 'ERR_INTERNAL', message: err?.message || 'Internal Server Error' });
  }
}
