// 시간/날짜 유틸 (순수 함수)

/** "HH:MM" → 분. 형식이 틀리면 null */
export function toMin(hhmm: string | undefined | null): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (h > 23 || mm > 59) return null;
  return h * 60 + mm;
}

/** 분 → "HH:MM" (시각 표기) */
export function toHHMM(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * 사용자가 입력한 문자열을 "HH:MM"으로 정규화.
 * 허용: "9:30", "09:30", "930", "0930", "9", "18", "1807"
 * 빈 문자열은 ''(지우기), 잘못된 값은 null
 */
export function normalizeTime(input: string): string | null {
  const s = input.trim().replace(/[.\s]/g, ':');
  if (s === '') return '';
  let h: number;
  let m: number;
  const colon = /^(\d{1,2}):(\d{1,2})$/.exec(s);
  if (colon) {
    h = Number(colon[1]);
    m = Number(colon[2]);
  } else if (/^\d{1,4}$/.test(s)) {
    if (s.length <= 2) {
      h = Number(s);
      m = 0;
    } else {
      h = Number(s.slice(0, s.length - 2));
      m = Number(s.slice(-2));
    }
  } else {
    return null;
  }
  if (h > 23 || m > 59) return null;
  return toHHMM(h * 60 + m);
}

/** 분 → "8:20" (기간 표기, 음수는 "−8:20") */
export function fmtDur(min: number): string {
  const sign = min < 0 ? '−' : '';
  const a = Math.abs(Math.round(min));
  return `${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
}

/** 부호 포함 "+1:05" / "−0:30" / "0:00" */
export function fmtSigned(min: number): string {
  const r = Math.round(min);
  if (r === 0) return '0:00';
  return r > 0 ? `+${fmtDur(r)}` : fmtDur(r);
}

/** 두 구간 [a1,a2) [b1,b2) 의 겹친 분 */
export function overlap(a1: number, a2: number, b1: number, b2: number): number {
  return Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
}

// ---- 날짜 ----

export function ymd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 0=일 ... 6=토 */
export function dayOfWeek(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'];

/** 한국시간 기준 오늘 "YYYY-MM-DD" */
export function todayKST(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function addMonth(y: number, m: number, delta: number): { y: number; m: number } {
  const idx = y * 12 + (m - 1) + delta;
  return { y: Math.floor(idx / 12), m: (idx % 12) + 1 };
}
