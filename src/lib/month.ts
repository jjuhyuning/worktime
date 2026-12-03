// 월 단위 계산: 일별 행 + 월 요약 (순수 함수)
import {
  baseFor, calcWork, creditFor, isWorkType, type DayType, type UserDayType, type WorkResult,
} from './rules';
import { dayOfWeek, daysInMonth, ymd } from './time';

export interface DayRecord {
  date: string;
  type?: UserDayType;
  planIn?: string;
  planOut?: string;
  actIn?: string;
  actOut?: string;
  memo?: string;
}

export interface DayRow {
  date: string;
  day: number;
  dow: number;
  type: DayType;
  holidayName?: string;
  record: DayRecord;
  base: number;
  plan: WorkResult | null;
  actual: WorkResult | null;
  /** 실제 기준 인정시간 (연차 8h, 반차 4h+실근무) */
  actualCredit: number;
  /** 실제가 있으면 실제, 없으면 계획으로 본 예상 인정시간 */
  expectedCredit: number;
  /** 체크 칸 표시 */
  check: string;
  checkLevel: 'ok' | 'warn' | 'info' | 'none';
}

export interface MonthSummary {
  monthBase: number;
  baseToDate: number;
  workedToDate: number;
  diff: number;
  remaining: number;
  remainingDays: number;
  avgNeeded: number | null;
  expected: number;
  expectedDiff: number;
}

export function effectiveType(date: string, rec: DayRecord | undefined, holidays: Map<string, string>): DayType {
  const dow = dayOfWeek(date);
  if (dow === 0 || dow === 6) return '주말';
  if (holidays.has(date)) return '공휴일';
  return rec?.type ?? '정상';
}

function checkText(row: Omit<DayRow, 'check' | 'checkLevel'>, today: string): Pick<DayRow, 'check' | 'checkLevel'> {
  const { type, plan, actual, record } = row;
  if (!isWorkType(type)) {
    if (record.actIn || record.actOut) return { check: '⚠️ 근무 미인정일', checkLevel: 'warn' };
    return { check: type === '연차' ? '✅' : '', checkLevel: type === '연차' ? 'ok' : 'none' };
  }
  if (actual) {
    return actual.warnings.length
      ? { check: `⚠️ ${actual.warnings.join(' · ')}`, checkLevel: 'warn' }
      : { check: '✅', checkLevel: 'ok' };
  }
  if (record.actIn && !record.actOut) {
    return row.date === today
      ? { check: '근무 중', checkLevel: 'info' }
      : { check: '⚠️ 퇴근 미입력', checkLevel: 'warn' };
  }
  if (plan) {
    return plan.warnings.length
      ? { check: `⚠️ [계획] ${plan.warnings.join(' · ')}`, checkLevel: 'warn' }
      : { check: '✅ 계획 OK', checkLevel: 'info' };
  }
  return { check: '', checkLevel: 'none' };
}

export function buildDayRow(
  date: string,
  rec: DayRecord | undefined,
  holidays: Map<string, string>,
  today: string,
): DayRow {
  const record = rec ?? { date };
  const type = effectiveType(date, rec, holidays);
  const plan = isWorkType(type) ? calcWork(date, type, record.planIn, record.planOut) : null;
  const actual = isWorkType(type) ? calcWork(date, type, record.actIn, record.actOut) : null;
  const actualCredit = creditFor(type, actual?.work ?? 0);
  const expectedCredit = creditFor(type, (actual ?? plan)?.work ?? 0);
  const partial = {
    date,
    day: Number(date.slice(8)),
    dow: dayOfWeek(date),
    type,
    holidayName: holidays.get(date),
    record,
    base: baseFor(type),
    plan,
    actual,
    actualCredit,
    expectedCredit,
  };
  return { ...partial, ...checkText(partial, today) };
}

export function buildMonth(
  year: number,
  month: number,
  records: Map<string, DayRecord>,
  holidays: Map<string, string>,
  today: string,
): DayRow[] {
  const rows: DayRow[] = [];
  for (let d = 1; d <= daysInMonth(year, month); d++) {
    const date = ymd(year, month, d);
    rows.push(buildDayRow(date, records.get(date), holidays, today));
  }
  return rows;
}

/**
 * 월 요약.
 * - 오늘까지: 오늘을 항상 포함 (한국시간)
 * - 남은 시간: 월 기준 − (지금까지 실제 인정 + 앞으로 잡힌 연차·반차 인정분)
 * - 남은 근무일: 오늘 이후(오늘 포함) 정상·반차일 중 실제 퇴근이 아직 없는 날
 */
export function summarize(rows: DayRow[], today: string): MonthSummary {
  let monthBase = 0;
  let baseToDate = 0;
  let workedToDate = 0;
  let creditAll = 0;
  let remainingDays = 0;
  let expected = 0;
  for (const r of rows) {
    monthBase += r.base;
    creditAll += r.actualCredit;
    expected += r.expectedCredit;
    if (r.date <= today) {
      baseToDate += r.base;
      workedToDate += r.actualCredit;
    }
    if (r.date >= today && isWorkType(r.type) && !r.actual) remainingDays++;
  }
  const remaining = monthBase - creditAll;
  const avgNeeded = remainingDays > 0 ? Math.ceil(Math.max(0, remaining) / remainingDays) : null;
  return {
    monthBase,
    baseToDate,
    workedToDate,
    diff: workedToDate - baseToDate,
    remaining,
    remainingDays,
    avgNeeded,
    expected,
    expectedDiff: expected - monthBase,
  };
}

/**
 * 기본 시간 일괄 입력: 계획 출근·퇴근이 모두 비어 있는 '정상' 근무일에만 채움.
 * 바뀐 레코드만 반환.
 */
export function bulkFillPlan(
  rows: DayRow[],
  planIn: string,
  planOut: string,
): DayRecord[] {
  return rows
    .filter((r) => r.type === '정상' && !r.record.planIn && !r.record.planOut)
    .map((r) => ({ ...r.record, planIn, planOut }));
}

/** '계획대로' 버튼: 계획 출근·퇴근을 실제 칸에 복사 */
export function applyPlan(rec: DayRecord): DayRecord {
  return { ...rec, actIn: rec.planIn, actOut: rec.planOut };
}
