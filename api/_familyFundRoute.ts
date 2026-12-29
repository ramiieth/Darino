/** ============================================================
 * /api/familyFund — همگام‌سازی مستقل «صندوق حمایتی خانواده» روی Neon
 *
 * کاملاً جدا از دارایی‌های شخصی، حساب‌های بانکی و دفتر کل اصلی.
 * GET                       → دریافت آخرین وضعیت ذخیره‌شدهٔ کاربر
 * POST { action: 'save', payload }  → ذخیره / به‌روزرسانی کامل وضعیت صندوق
 * POST { action: 'reset' }          → پاک‌سازی وضعیت صندوق از دیتابیس کاربر
 * ============================================================ */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { db, isDbConfigured, json, readBody } from './_neon.js';
import { requireSession } from './_authCore.js';
import { ensureSchema } from './_schema.js';

interface FamilyFundPayload {
  version?: number;
  config?: unknown;
  lots?: unknown[];
  sales?: unknown[];
  transfers?: unknown[];
}

function isValidPayload(val: unknown): val is FamilyFundPayload {
  if (!val || typeof val !== 'object') return false;
  const p = val as FamilyFundPayload;
  return (
    p.version === 1 &&
    Array.isArray(p.lots) &&
    Array.isArray(p.sales) &&
    Array.isArray(p.transfers)
  );
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (!isDbConfigured()) {
    json(res, 200, { configured: false, state: null, updatedAt: null });
    return;
  }

  const auth = await requireSession(req, res);
  if (!auth) return;
  const userId = auth.userId;
  const sql = db();

  try {
    if (!(await ensureSchema(sql))) {
      json(res, 503, { ok: false, error: 'database_unavailable' });
      return;
    }

    if (req.method === 'GET') {
      const rows = (await sql`
        SELECT payload, "updatedAt"
        FROM "familyFundState"
        WHERE "userId" = ${userId}
        LIMIT 1
      `) as Array<{ payload: FamilyFundPayload; updatedAt: string | number }>;

      if (!rows.length) {
        json(res, 200, { configured: true, state: null, updatedAt: null });
        return;
      }

      const row = rows[0];
      json(res, 200, {
        configured: true,
        state: row.payload,
        updatedAt: Number(row.updatedAt) || 0
      });
      return;
    }

    if (req.method === 'POST') {
      const body = (await readBody(req)) as {
        action?: 'save' | 'reset';
        payload?: unknown;
      };
      const action = body.action ?? 'save';
      const now = Date.now();

      if (action === 'reset') {
        await sql`DELETE FROM "familyFundState" WHERE "userId" = ${userId}`;
        json(res, 200, { ok: true, reset: true, updatedAt: now });
        return;
      }

      if (!isValidPayload(body.payload)) {
        json(res, 400, { ok: false, error: 'invalid_family_fund_payload' });
        return;
      }

      await sql`
        INSERT INTO "familyFundState" ("userId", payload, "updatedAt")
        VALUES (${userId}, ${JSON.stringify(body.payload)}::jsonb, ${now})
        ON CONFLICT ("userId")
        DO UPDATE SET payload = EXCLUDED.payload,
                      "updatedAt" = EXCLUDED."updatedAt"
      `;
      json(res, 200, { ok: true, updatedAt: now });
      return;
    }

    json(res, 405, { ok: false, error: 'method not allowed' });
  } catch (e) {
    json(res, 500, { ok: false, error: e instanceof Error ? e.message.slice(0, 160) : 'server error' });
  }
}
