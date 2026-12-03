// 한국 공휴일 기본값 + 사용자 수정 병합 (순수 함수)

/**
 * 기본 공휴일 (2026-12부터 사용).
 * 2027년은 우주항공청 월력요항 기준. 노동절·제헌절은 2026년 개정으로 공휴일 포함.
 * 임시공휴일·선거일은 화면의 '공휴일 관리'에서 직접 추가.
 */
export const DEFAULT_HOLIDAYS: Record<string, string> = {
  '2026-12-25': '성탄절',

  '2027-01-01': '신정',
  '2027-02-06': '설날 연휴',
  '2027-02-07': '설날',
  '2027-02-08': '설날 연휴',
  '2027-02-09': '대체공휴일(설날)',
  '2027-03-01': '삼일절',
  '2027-05-01': '노동절',
  '2027-05-03': '대체공휴일(노동절)',
  '2027-05-05': '어린이날',
  '2027-05-13': '부처님오신날',
  '2027-06-06': '현충일',
  '2027-07-17': '제헌절',
  '2027-07-19': '대체공휴일(제헌절)',
  '2027-08-15': '광복절',
  '2027-08-16': '대체공휴일(광복절)',
  '2027-09-14': '추석 연휴',
  '2027-09-15': '추석',
  '2027-09-16': '추석 연휴',
  '2027-10-03': '개천절',
  '2027-10-04': '대체공휴일(개천절)',
  '2027-10-09': '한글날',
  '2027-10-11': '대체공휴일(한글날)',
  '2027-12-25': '성탄절',
  '2027-12-27': '대체공휴일(성탄절)',
};

/** 사용자가 추가/수정/삭제한 공휴일 */
export interface HolidayOverride {
  date: string;
  name: string;
  /** true면 기본 공휴일을 끔(삭제) */
  removed: boolean;
}

/** 기본값 + 사용자 수정 → 날짜별 공휴일 이름 */
export function mergeHolidays(
  overrides: HolidayOverride[],
  defaults: Record<string, string> = DEFAULT_HOLIDAYS,
): Map<string, string> {
  const map = new Map<string, string>(Object.entries(defaults));
  for (const o of overrides) {
    if (o.removed) map.delete(o.date);
    else map.set(o.date, o.name || '공휴일');
  }
  return map;
}

export interface HolidayListItem {
  date: string;
  name: string;
  isDefault: boolean;
  removed: boolean;
}

/** 공휴일 관리 화면용 목록 (해당 연도, 삭제된 기본값 포함) */
export function listHolidays(
  year: number,
  overrides: HolidayOverride[],
  defaults: Record<string, string> = DEFAULT_HOLIDAYS,
): HolidayListItem[] {
  const items = new Map<string, HolidayListItem>();
  for (const [date, name] of Object.entries(defaults)) {
    items.set(date, { date, name, isDefault: true, removed: false });
  }
  for (const o of overrides) {
    const prev = items.get(o.date);
    items.set(o.date, {
      date: o.date,
      name: o.removed && prev ? prev.name : o.name,
      isDefault: !!prev?.isDefault,
      removed: o.removed,
    });
  }
  return [...items.values()]
    .filter((i) => i.date.startsWith(`${year}-`))
    .sort((a, b) => a.date.localeCompare(b.date));
}
