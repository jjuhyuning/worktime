// 유연근무 규칙 계산 (UI와 분리된 순수 함수)
import { overlap, toMin } from './time';

export type UserDayType = '정상' | '오전반차' | '오후반차' | '연차';
export type DayType = UserDayType | '공휴일' | '주말';

export const USER_DAY_TYPES: UserDayType[] = ['정상', '오전반차', '오후반차', '연차'];

export const DAY_START = 6 * 60; // 06:00
export const DAY_END = 22 * 60; // 22:00
export const MIN_WORK = 4 * 60;
export const MAX_WORK = 12 * 60;
export const DAILY_BASE = 8 * 60;
export const HALF_DAY_CREDIT = 4 * 60;
export const CORE_REQUIRED = 120;
export const LUNCH: [number, number] = [12 * 60, 13 * 60];
export const CORE_RANGES: [number, number][] = [
  [8 * 60, 10 * 60],
  [13 * 60, 15 * 60],
];
/** 이 날짜부터 '정확히 4시간' 근무는 휴게 없음 */
export const FOUR_HOUR_RULE_CHANGE = '2026-12-10';

/** 근무유형별 인정 시간대 */
export function workWindow(type: DayType): [number, number] | null {
  switch (type) {
    case '정상':
      return [DAY_START, DAY_END];
    case '오전반차':
      return [13 * 60, DAY_END];
    case '오후반차':
      return [8 * 60, 12 * 60];
    default:
      return null;
  }
}

/** 근무시간(분)에 필요한 최소 휴게(분) */
export function requiredBreak(workMin: number, date: string): number {
  if (workMin >= MAX_WORK) return 90;
  if (workMin >= 8 * 60) return 60;
  if (workMin > MIN_WORK) return 30;
  if (workMin === MIN_WORK) return date < FOUR_HOUR_RULE_CHANGE ? 30 : 0;
  return 0;
}

/**
 * 체류시간과 점심 겹침으로 휴게를 확정.
 * 후보 [L, max(L,30), max(L,60), max(L,90)] 를 차례로 대입해
 * (체류-후보)에 필요한 휴게 ≤ 후보 인 첫 후보를 채택.
 */
export function resolveBreak(stay: number, lunchOverlap: number, date: string): number {
  const L = lunchOverlap;
  const candidates = [L, Math.max(L, 30), Math.max(L, 60), Math.max(L, 90)];
  for (const c of candidates) {
    const work = Math.max(0, stay - c);
    if (requiredBreak(work, date) <= c) return c;
  }
  return candidates[candidates.length - 1];
}

export interface WorkResult {
  /** 인정 구간으로 자른 출근/퇴근(분) */
  start: number;
  end: number;
  stay: number;
  lunch: number;
  breakMin: number;
  /** 12시간 자르기 전 근무 */
  workRaw: number;
  /** 실근무(최대 12시간) */
  work: number;
  /** 코어타임 근무(분) */
  core: number;
  warnings: string[];
}

/**
 * 하루 출퇴근 → 휴게/근무/경고 계산.
 * 출근·퇴근이 모두 있어야 결과를 돌려줌 (아니면 null).
 */
export function calcWork(date: string, type: DayType, inStr?: string, outStr?: string): WorkResult | null {
  const tin = toMin(inStr);
  const tout = toMin(outStr);
  const win = workWindow(type);
  if (tin === null || tout === null || !win) return null;

  const warnings: string[] = [];
  if (tout <= tin) {
    return {
      start: tin, end: tout, stay: 0, lunch: 0, breakMin: 0, workRaw: 0, work: 0, core: 0,
      warnings: ['퇴근이 출근보다 빠름'],
    };
  }

  if (type === '오전반차') {
    if (tin !== 13 * 60) warnings.push('오전반차 13:00 출근 아님');
    if (tout > DAY_END) warnings.push('06~22시 밖 시간 미인정');
  } else if (type === '오후반차') {
    if (tin !== 8 * 60 || tout !== 12 * 60) warnings.push('오후반차 08:00~12:00 근무 아님');
  } else if (tin < DAY_START || tout > DAY_END) {
    warnings.push('06~22시 밖 시간 미인정');
  }

  const start = Math.max(tin, win[0]);
  const end = Math.min(tout, win[1]);
  const stay = Math.max(0, end - start);
  const lunch = overlap(start, end, LUNCH[0], LUNCH[1]);
  const breakMin = stay > 0 ? resolveBreak(stay, lunch, date) : 0;
  const workRaw = Math.max(0, stay - breakMin);
  const work = Math.min(workRaw, MAX_WORK);
  const core = CORE_RANGES.reduce((s, [a, b]) => s + overlap(start, end, a, b), 0);

  if (type === '정상') {
    if (core < CORE_REQUIRED) warnings.push(`코어타임 부족(${core}/${CORE_REQUIRED}분)`);
    if (work < MIN_WORK) warnings.push('최소 4시간 미달');
  }
  if (workRaw > MAX_WORK) warnings.push('12시간 초과분 미인정');

  return { start, end, stay, lunch, breakMin, workRaw, work, core, warnings };
}

/** 근무유형별 인정시간 (실근무 → 인정) */
export function creditFor(type: DayType, work: number): number {
  switch (type) {
    case '정상':
      return work;
    case '오전반차':
    case '오후반차':
      return work + HALF_DAY_CREDIT;
    case '연차':
      return DAILY_BASE;
    default:
      return 0;
  }
}

export function baseFor(type: DayType): number {
  return type === '공휴일' || type === '주말' ? 0 : DAILY_BASE;
}

export function isWorkType(type: DayType): boolean {
  return type === '정상' || type === '오전반차' || type === '오후반차';
}
