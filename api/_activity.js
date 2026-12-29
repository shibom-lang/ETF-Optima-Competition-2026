import { query } from './db.js';
import { createHash } from 'node:crypto';

// Store daily counters, never raw session cookies, IP addresses or email addresses.
const schema = `CREATE TABLE IF NOT EXISTS public.etf_activity_daily (
  day date NOT NULL, event text NOT NULL, actor text NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  PRIMARY KEY (day,event,actor)
)`;
let ready;
async function prepare() {
  if (!ready) ready = query(schema);
  const result = await ready;
  if (!result.connected) { ready = null; return false; }
  return true;
}

const digest = id => createHash('sha256').update(String(id)).digest('hex');
export async function record(event, visitor, userId) {
  if (!await prepare()) return false;
  const rows = [[event, digest(visitor)]];
  if (userId) rows.push(['active', digest(userId)]);
  const saved = await query(`WITH prune AS (
      DELETE FROM public.etf_activity_daily
      WHERE day < (now() AT TIME ZONE 'Asia/Kolkata')::date - 29
    ) INSERT INTO public.etf_activity_daily AS a (day,event,actor)
    SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date, item->>0, item->>1
    FROM jsonb_array_elements($1::jsonb) item
    ON CONFLICT (day,event,actor) DO UPDATE SET hits=a.hits+1`, [JSON.stringify(rows)]);
  return saved.connected;
}

export async function overview() {
  if (!await prepare()) return null;
  const activity = await query(`WITH days AS (
    SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date - i AS day
    FROM generate_series(0,29) i
  )
  SELECT to_char(days.day,'YYYY-MM-DD') AS day,
    coalesce(sum(hits) FILTER (WHERE event='home'),0)::int AS home,
    coalesce(sum(hits) FILTER (WHERE event='dashboard'),0)::int AS dashboard,
    coalesce(sum(hits) FILTER (WHERE event='compare'),0)::int AS compare,
    count(DISTINCT actor) FILTER (WHERE event IN ('home','dashboard','compare'))::int AS visits,
    count(*) FILTER (WHERE event='active')::int AS active,
    coalesce(sum(hits) FILTER (WHERE event='login'),0)::int AS logins
  FROM days LEFT JOIN public.etf_activity_daily USING(day)
  GROUP BY days.day ORDER BY days.day DESC`);
  if (!activity.connected) return null;
  const totals = await query(`SELECT
    (SELECT count(*)::int FROM public.profiles) AS profiles,
    (SELECT count(*)::int FROM public.portfolios) AS portfolios,
    (SELECT count(DISTINCT actor)::int FROM public.etf_activity_daily
      WHERE event='active' AND day >= (now() AT TIME ZONE 'Asia/Kolkata')::date-29) AS active,
    (SELECT min(day)::text FROM public.etf_activity_daily) AS first_day`);
  if (!totals.connected) return null;
  const users = await query('SELECT count(*)::int AS total FROM neon_auth."user"');
  return { ...totals.rows[0], registered: users.rows[0]?.total ?? null, days: activity.rows,
    welcomeConfigured: Boolean(process.env.RESEND_API_KEY && process.env.WELCOME_FROM) };
}
