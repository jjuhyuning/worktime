// 저장소: Supabase(로그인) 또는 localStorage(설정 없을 때)
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { HolidayOverride } from './holidays';
import type { DayRecord } from './month';
import type { UserDayType } from './rules';

export interface AppData {
  days: DayRecord[];
  holidays: HolidayOverride[];
}

export interface DataStore {
  kind: 'supabase' | 'local';
  load(): Promise<AppData>;
  saveDays(days: DayRecord[]): Promise<void>;
  saveHolidays(items: HolidayOverride[]): Promise<void>;
  deleteHolidayOverride(date: string): Promise<void>;
}

// ---------- Supabase ----------

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;

interface DayRow {
  date: string;
  type: string | null;
  plan_in: string | null;
  plan_out: string | null;
  act_in: string | null;
  act_out: string | null;
  memo: string | null;
}

const toRec = (r: DayRow): DayRecord => ({
  date: r.date,
  type: (r.type as UserDayType) || undefined,
  planIn: r.plan_in || undefined,
  planOut: r.plan_out || undefined,
  actIn: r.act_in || undefined,
  actOut: r.act_out || undefined,
  memo: r.memo || undefined,
});

const fromRec = (d: DayRecord) => ({
  date: d.date,
  type: d.type ?? null,
  plan_in: d.planIn || null,
  plan_out: d.planOut || null,
  act_in: d.actIn || null,
  act_out: d.actOut || null,
  memo: d.memo || null,
  updated_at: new Date().toISOString(),
});

export function supabaseStore(client: SupabaseClient): DataStore {
  return {
    kind: 'supabase',
    async load() {
      const [days, hol] = await Promise.all([
        client.from('work_days').select('date,type,plan_in,plan_out,act_in,act_out,memo'),
        client.from('holiday_overrides').select('date,name,removed'),
      ]);
      if (days.error) throw days.error;
      if (hol.error) throw hol.error;
      return {
        days: (days.data as DayRow[]).map(toRec),
        holidays: hol.data as HolidayOverride[],
      };
    },
    async saveDays(days) {
      if (!days.length) return;
      const { error } = await client.from('work_days').upsert(days.map(fromRec), { onConflict: 'user_id,date' });
      if (error) throw error;
    },
    async saveHolidays(items) {
      if (!items.length) return;
      const { error } = await client
        .from('holiday_overrides')
        .upsert(items.map((h) => ({ date: h.date, name: h.name, removed: h.removed })), { onConflict: 'user_id,date' });
      if (error) throw error;
    },
    async deleteHolidayOverride(date) {
      const { error } = await client.from('holiday_overrides').delete().eq('date', date);
      if (error) throw error;
    },
  };
}

// ---------- localStorage ----------

const LS_KEY = 'worktime:data:v1';

function readLocal(): AppData {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw) as AppData;
  } catch {
    /* ignore */
  }
  return { days: [], holidays: [] };
}

function writeLocal(data: AppData) {
  localStorage.setItem(LS_KEY, JSON.stringify(data));
}

export function localStore(): DataStore {
  return {
    kind: 'local',
    async load() {
      return readLocal();
    },
    async saveDays(days) {
      const data = readLocal();
      const map = new Map(data.days.map((d) => [d.date, d]));
      for (const d of days) map.set(d.date, d);
      writeLocal({ ...data, days: [...map.values()] });
    },
    async saveHolidays(items) {
      const data = readLocal();
      const map = new Map(data.holidays.map((h) => [h.date, h]));
      for (const h of items) map.set(h.date, h);
      writeLocal({ ...data, holidays: [...map.values()] });
    },
    async deleteHolidayOverride(date) {
      const data = readLocal();
      writeLocal({ ...data, holidays: data.holidays.filter((h) => h.date !== date) });
    },
  };
}

// ---------- 내보내기 / 가져오기 ----------

export function exportJson(data: AppData): string {
  return JSON.stringify({ app: 'worktime', version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2);
}

export function parseImport(text: string): AppData {
  const obj = JSON.parse(text);
  if (!obj || !Array.isArray(obj.days)) throw new Error('worktime 백업 파일이 아닙니다');
  return { days: obj.days as DayRecord[], holidays: Array.isArray(obj.holidays) ? obj.holidays : [] };
}
