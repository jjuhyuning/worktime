import { describe, expect, it } from 'vitest';
import { calcWork, creditFor, requiredBreak, resolveBreak } from './rules';
import { buildMonth, bulkFillPlan, summarize, applyPlan, type DayRecord } from './month';
import { DEFAULT_HOLIDAYS, listHolidays, mergeHolidays } from './holidays';
import { fmtDur, fmtSigned, normalizeTime, todayKST } from './time';

const AFTER = '2026-12-10'; // 4시간 규칙 변경 이후 평일(목)
const BEFORE = '2026-12-09';

describe('검증용 예시', () => {
  it('09:30~14:30 (정상, 12/10 이후) → 휴게 1:00, 근무 4:00, 코어 120분 ✅', () => {
    const r = calcWork(AFTER, '정상', '09:30', '14:30')!;
    expect(r.breakMin).toBe(60);
    expect(r.work).toBe(240);
    expect(r.core).toBe(120);
    expect(r.warnings).toEqual([]);
  });

  it('08:47~18:07 → 휴게 1:00, 근무 8:20', () => {
    const r = calcWork(AFTER, '정상', '08:47', '18:07')!;
    expect(r.breakMin).toBe(60);
    expect(fmtDur(r.work)).toBe('8:20');
  });

  it('07:00~21:30 → 근무 12:00 (12시간에서 자름)', () => {
    const r = calcWork(AFTER, '정상', '07:00', '21:30')!;
    expect(r.breakMin).toBe(90);
    expect(r.work).toBe(720);
    expect(r.warnings).toContain('12시간 초과분 미인정');
  });

  it('10:30~14:00 → 근무 2:30, 코어타임 부족(60/120분), 최소 4시간 미달', () => {
    const r = calcWork(AFTER, '정상', '10:30', '14:00')!;
    expect(fmtDur(r.work)).toBe('2:30');
    expect(r.warnings).toEqual(['코어타임 부족(60/120분)', '최소 4시간 미달']);
  });

  it('오후반차 08:00~12:00 (12/10 이후) → 실근무 4:00, 인정 8:00', () => {
    const r = calcWork(AFTER, '오후반차', '08:00', '12:00')!;
    expect(r.work).toBe(240);
    expect(r.warnings).toEqual([]);
    expect(creditFor('오후반차', r.work)).toBe(480);
  });

  it('10:00~15:00 → 점심 겹침 1시간 → 휴게 1:00, 근무 4:00', () => {
    const r = calcWork(AFTER, '정상', '10:00', '15:00')!;
    expect(r.breakMin).toBe(60);
    expect(r.work).toBe(240);
  });
});

describe('휴게 규칙', () => {
  it('필수 휴게 단계', () => {
    expect(requiredBreak(239, AFTER)).toBe(0);
    expect(requiredBreak(240, AFTER)).toBe(0);
    expect(requiredBreak(240, BEFORE)).toBe(30);
    expect(requiredBreak(241, AFTER)).toBe(30);
    expect(requiredBreak(479, AFTER)).toBe(30);
    expect(requiredBreak(480, AFTER)).toBe(60);
    expect(requiredBreak(719, AFTER)).toBe(60);
    expect(requiredBreak(720, AFTER)).toBe(90);
  });

  it('정확히 4시간(점심 없음): 12/9까지 휴게 30분, 12/10부터 휴게 없음', () => {
    // 14:00~18:00 체류 4h
    expect(calcWork(BEFORE, '정상', '14:00', '18:00')!.work).toBe(210);
    expect(calcWork(AFTER, '정상', '14:00', '18:00')!.work).toBe(240);
  });

  it('4시간 1분 체류 → 30분 필수 → 3:31', () => {
    expect(calcWork(AFTER, '정상', '14:00', '18:01')!.work).toBe(211);
  });

  it('12시간 경계: 체류 12:59 → 11:59, 체류 13:00 → 11:30, 체류 13:30 → 12:00', () => {
    expect(calcWork(AFTER, '정상', '07:00', '19:59')!.work).toBe(719);
    expect(calcWork(AFTER, '정상', '07:00', '20:00')!.work).toBe(690);
    expect(calcWork(AFTER, '정상', '07:00', '20:30')!.work).toBe(720);
  });

  it('점심이 필수 휴게보다 길면 점심 겹침 적용', () => {
    expect(resolveBreak(300, 60, AFTER)).toBe(60);
    // 점심 겹침 30분(12:30 출근), 체류 9h → 근무 8:30 → 필수 60 → 60
    expect(resolveBreak(540, 30, AFTER)).toBe(60);
  });
});

describe('근무 시간대 / 근무유형', () => {
  it('06~22시 밖은 미인정', () => {
    const r = calcWork(AFTER, '정상', '05:00', '15:00')!;
    expect(r.start).toBe(360);
    expect(r.warnings).toContain('06~22시 밖 시간 미인정');
    expect(r.work).toBe(9 * 60 - 60);
  });

  it('오전반차 13:00 출근 → 경고 없음, 인정 = 실근무 + 4h', () => {
    const r = calcWork(AFTER, '오전반차', '13:00', '18:00')!;
    expect(r.breakMin).toBe(30);
    expect(r.work).toBe(270);
    expect(r.warnings).toEqual([]);
    expect(creditFor('오전반차', r.work)).toBe(510);
  });

  it('오전반차 12:00 출근 → 13시 전 미인정 + 경고', () => {
    const r = calcWork(AFTER, '오전반차', '12:00', '17:00')!;
    expect(r.start).toBe(780);
    expect(r.work).toBe(240);
    expect(r.warnings).toContain('오전반차 13:00 출근 아님');
  });

  it('오후반차 08:00~13:00 → 12시 이후 미인정 + 경고', () => {
    const r = calcWork(AFTER, '오후반차', '08:00', '13:00')!;
    expect(r.work).toBe(240);
    expect(r.warnings).toContain('오후반차 08:00~12:00 근무 아님');
  });

  it('오후반차 12/9 이전 4시간 → 휴게 30분 → 인정 7:30', () => {
    const r = calcWork(BEFORE, '오후반차', '08:00', '12:00')!;
    expect(r.work).toBe(210);
    expect(creditFor('오후반차', r.work)).toBe(450);
  });

  it('반차는 코어타임·최소시간 검사 안 함', () => {
    const r = calcWork(AFTER, '오전반차', '13:00', '15:00')!;
    expect(r.warnings).toEqual([]);
  });

  it('연차 = 8h, 공휴일/주말 = 0', () => {
    expect(creditFor('연차', 0)).toBe(480);
    expect(creditFor('공휴일', 0)).toBe(0);
    expect(creditFor('주말', 0)).toBe(0);
  });
});

describe('월 계산', () => {
  const holidays = mergeHolidays([]);

  it('2026년 12월 기준시간 = 22일 × 8 = 176시간', () => {
    const rows = buildMonth(2026, 12, new Map(), holidays, '2026-12-03');
    const s = summarize(rows, '2026-12-03');
    expect(s.monthBase).toBe(176 * 60);
    expect(rows.find((r) => r.date === '2026-12-25')!.type).toBe('공휴일');
    expect(rows.find((r) => r.date === '2026-12-05')!.type).toBe('주말');
  });

  it('오늘까지 기준시간은 오늘 포함, 남은 일수·평균', () => {
    const recs = new Map<string, DayRecord>([
      ['2026-12-01', { date: '2026-12-01', actIn: '09:00', actOut: '18:00' }], // 8:00
      ['2026-12-02', { date: '2026-12-02', actIn: '09:00', actOut: '19:00' }], // 9:00
      ['2026-12-31', { date: '2026-12-31', type: '연차' }],
    ]);
    const rows = buildMonth(2026, 12, recs, holidays, '2026-12-03');
    const s = summarize(rows, '2026-12-03');
    expect(s.baseToDate).toBe(3 * 480);
    expect(s.workedToDate).toBe(17 * 60);
    expect(s.diff).toBe(17 * 60 - 24 * 60);
    // 남은: 176 - 17 - 8(12/31 연차) = 151h
    expect(s.remaining).toBe(151 * 60);
    // 남은 근무일: 12/3 ~ 12/30 평일(12/25 제외) = 22 - 2 - 1(연차) = 19
    expect(s.remainingDays).toBe(19);
    expect(s.avgNeeded).toBe(Math.ceil((151 * 60) / 19));
  });

  it('예상 합계: 실제 우선, 없으면 계획', () => {
    const recs = new Map<string, DayRecord>([
      ['2026-12-01', { date: '2026-12-01', planIn: '09:00', planOut: '18:00', actIn: '09:00', actOut: '19:00' }],
      ['2026-12-02', { date: '2026-12-02', planIn: '09:00', planOut: '18:00' }],
    ]);
    const s = summarize(buildMonth(2026, 12, recs, holidays, '2026-12-03'), '2026-12-03');
    expect(s.expected).toBe(9 * 60 + 8 * 60);
  });

  it('체크 칸: 계획만 있으면 계획 OK / [계획] 경고', () => {
    const recs = new Map<string, DayRecord>([
      ['2026-12-10', { date: '2026-12-10', planIn: '09:00', planOut: '18:00' }],
      ['2026-12-11', { date: '2026-12-11', planIn: '10:30', planOut: '14:00' }],
    ]);
    const rows = buildMonth(2026, 12, recs, holidays, '2026-12-03');
    expect(rows[9].check).toBe('✅ 계획 OK');
    expect(rows[10].check).toBe('⚠️ [계획] 코어타임 부족(60/120분) · 최소 4시간 미달');
  });

  it('일괄 입력: 계획이 빈 정상 근무일만', () => {
    const recs = new Map<string, DayRecord>([
      ['2026-12-01', { date: '2026-12-01', planIn: '08:00', planOut: '17:00' }],
      ['2026-12-02', { date: '2026-12-02', type: '연차' }],
      ['2026-12-03', { date: '2026-12-03', type: '오전반차' }],
    ]);
    const rows = buildMonth(2026, 12, recs, holidays, '2026-12-03');
    const changed = bulkFillPlan(rows, '09:00', '18:00');
    const dates = changed.map((c) => c.date);
    expect(dates).not.toContain('2026-12-01');
    expect(dates).not.toContain('2026-12-02');
    expect(dates).not.toContain('2026-12-03');
    expect(dates).not.toContain('2026-12-05'); // 토
    expect(dates).not.toContain('2026-12-25'); // 공휴일
    expect(changed).toHaveLength(22 - 3);
    expect(changed[0]).toMatchObject({ planIn: '09:00', planOut: '18:00' });
  });

  it('계획대로: 계획 시간을 실제로 복사', () => {
    expect(applyPlan({ date: 'x', planIn: '09:00', planOut: '18:00' })).toMatchObject({ actIn: '09:00', actOut: '18:00' });
  });
});

describe('공휴일', () => {
  it('필수 공휴일 포함', () => {
    expect(DEFAULT_HOLIDAYS['2026-12-25']).toBeDefined();
    expect(DEFAULT_HOLIDAYS['2027-01-01']).toBeDefined();
  });
  it('추가/수정/삭제 반영', () => {
    const m = mergeHolidays([
      { date: '2027-06-03', name: '임시공휴일', removed: false },
      { date: '2027-01-01', name: '', removed: true },
      { date: '2027-03-01', name: '3·1절', removed: false },
    ]);
    expect(m.get('2027-06-03')).toBe('임시공휴일');
    expect(m.has('2027-01-01')).toBe(false);
    expect(m.get('2027-03-01')).toBe('3·1절');
    const list = listHolidays(2027, [{ date: '2027-01-01', name: '', removed: true }]);
    expect(list[0]).toMatchObject({ date: '2027-01-01', name: '신정', removed: true, isDefault: true });
  });
  it('2027년 1월 기준시간: 평일 21일 − 신정 1일 = 160시간', () => {
    const rows = buildMonth(2027, 1, new Map(), mergeHolidays([]), '2027-01-01');
    expect(summarize(rows, '2027-01-01').monthBase).toBe(160 * 60);
  });
});

describe('시간 유틸', () => {
  it('입력 정규화', () => {
    expect(normalizeTime('930')).toBe('09:30');
    expect(normalizeTime('0930')).toBe('09:30');
    expect(normalizeTime('9:5')).toBe('09:05');
    expect(normalizeTime('18')).toBe('18:00');
    expect(normalizeTime('1807')).toBe('18:07');
    expect(normalizeTime('')).toBe('');
    expect(normalizeTime('25:00')).toBeNull();
    expect(normalizeTime('abc')).toBeNull();
  });
  it('표시 형식', () => {
    expect(fmtDur(500)).toBe('8:20');
    expect(fmtSigned(-65)).toBe('−1:05');
    expect(fmtSigned(30)).toBe('+0:30');
  });
  it('한국시간 오늘', () => {
    // 2026-12-02 15:30 UTC = 2026-12-03 00:30 KST
    expect(todayKST(new Date('2026-12-02T15:30:00Z'))).toBe('2026-12-03');
  });
});

describe('Supabase 주소 정리', async () => {
  const { cleanSupabaseUrl } = await import('./store');
  it('/rest/v1/ 이 붙어 있어도 기본 주소로', () => {
    expect(cleanSupabaseUrl('https://abc.supabase.co/rest/v1/')).toBe('https://abc.supabase.co');
    expect(cleanSupabaseUrl(' https://abc.supabase.co/ ')).toBe('https://abc.supabase.co');
    expect(cleanSupabaseUrl('https://abc.supabase.co')).toBe('https://abc.supabase.co');
    expect(cleanSupabaseUrl('')).toBeUndefined();
  });
});
