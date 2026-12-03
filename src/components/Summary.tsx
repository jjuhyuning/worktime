import type { MonthSummary } from '../lib/month';
import { fmtDur, fmtSigned } from '../lib/time';

export function Summary({ s }: { s: MonthSummary }) {
  const items: { label: string; value: string; tone?: 'pos' | 'neg' }[] = [
    { label: '월 기준', value: fmtDur(s.monthBase) },
    { label: '오늘까지 기준', value: fmtDur(s.baseToDate) },
    { label: '오늘까지 근무', value: fmtDur(s.workedToDate) },
    { label: '차이', value: fmtSigned(s.diff), tone: s.diff >= 0 ? 'pos' : 'neg' },
    {
      label: '남은 시간',
      value: s.remaining > 0 ? fmtDur(s.remaining) : `초과 ${fmtDur(-s.remaining)}`,
      tone: s.remaining > 0 ? undefined : 'pos',
    },
    { label: '남은 근무일', value: `${s.remainingDays}일` },
    { label: '하루 평균 필요', value: s.avgNeeded === null ? '-' : fmtDur(s.avgNeeded) },
    {
      label: '예상 합계(계획 포함)',
      value: `${fmtDur(s.expected)} (${fmtSigned(s.expectedDiff)})`,
      tone: s.expectedDiff >= 0 ? 'pos' : 'neg',
    },
  ];
  return (
    <section className="summary" aria-label="월 요약">
      {items.map((i) => (
        <div key={i.label} className="stat">
          <span className="stat-label">{i.label}</span>
          <span className={`stat-value ${i.tone ?? ''}`}>{i.value}</span>
        </div>
      ))}
    </section>
  );
}
