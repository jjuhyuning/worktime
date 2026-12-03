import { useEffect, useState } from 'react';
import { applyPlan, type DayRecord, type DayRow } from '../lib/month';
import { USER_DAY_TYPES, isWorkType, type UserDayType, type WorkResult } from '../lib/rules';
import { WEEKDAY_KO, fmtDur, toHHMM } from '../lib/time';
import { TimeInput } from './TimeInput';

interface Props {
  rows: DayRow[];
  today: string;
  onChange: (rec: DayRecord) => void;
}

const SHORT_LABEL: Record<UserDayType, string> = { 정상: '정상', 오전반차: '오전반', 오후반차: '오후반', 연차: '연차' };

/** 폰 화면 여부 (좁은 화면에서는 유형 이름을 줄여서 표시) */
function useIsMobile(): boolean {
  const query = '(max-width: 640px)';
  const [mobile, setMobile] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return mobile;
}

export function DayTable({ rows, today, onChange }: Props) {
  const mobile = useIsMobile();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const toggle = (date: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });

  return (
    <div className="table" role="table" aria-label="일별 근무">
      <div className="row head" role="row">
        <span className="c-date">일자</span>
        <span className="c-type">유형</span>
        <span className="c-pin">계획<br />출근</span>
        <span className="c-pout">계획<br />퇴근</span>
        <span className="c-pwork">계획<br />근무</span>
        <span className="c-btn" />
        <span className="c-ain">실제<br />출근</span>
        <span className="c-aout">실제<br />퇴근</span>
        <span className="c-awork">실<br />근무</span>
        <span className="c-chk">체크</span>
      </div>
      {rows.map((r) => (
        <DayRowView
          key={r.date}
          row={r}
          isToday={r.date === today}
          open={open.has(r.date)}
          onToggle={() => toggle(r.date)}
          onChange={onChange}
          mobile={mobile}
        />
      ))}
    </div>
  );
}

interface RowProps {
  row: DayRow;
  isToday: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (rec: DayRecord) => void;
  mobile: boolean;
}

function DayRowView({ row, isToday, open, onToggle, onChange, mobile }: RowProps) {
  const { record: rec, type } = row;
  const off = type === '주말' || type === '공휴일';
  const work = isWorkType(type);
  const set = (patch: Partial<DayRecord>) => onChange({ ...rec, ...patch });
  const cls = [
    'row',
    off ? 'off' : '',
    type === '연차' ? 'leave' : '',
    isToday ? 'today' : '',
    row.dow === 1 ? 'week-start' : '',
    row.dow === 0 ? 'sun' : '',
    row.dow === 6 ? 'sat' : '',
  ].join(' ');

  const dateCell = (
    <button type="button" className="c-date date-btn" onClick={onToggle} aria-expanded={open}>
      <span className="caret">{open ? '▾' : '▸'}</span>
      {row.day}({WEEKDAY_KO[row.dow]})
    </button>
  );

  if (off) {
    return (
      <div className={cls} role="row">
        {dateCell}
        <span className="c-offlabel">
          {type === '공휴일' ? row.holidayName : '주말'}
          {rec.memo ? <span className="memo-dot" title={rec.memo}> 📝</span> : null}
        </span>
        {open && (
          <div className="c-detail">
            <Memo value={rec.memo} onSave={(memo) => set({ memo })} />
          </div>
        )}
      </div>
    );
  }

  const canApply = work && !!rec.planIn && !!rec.planOut;
  return (
    <div className={cls} role="row">
      {dateCell}
      <select
        className="c-type"
        aria-label="근무유형"
        value={type}
        onChange={(e) => set({ type: e.target.value as UserDayType })}
      >
        {USER_DAY_TYPES.map((t) => (
          <option key={t} value={t}>{mobile ? SHORT_LABEL[t] : t}</option>
        ))}
      </select>
      <TimeInput className="c-pin" label="계획 출근" value={rec.planIn} disabled={!work} onCommit={(v) => set({ planIn: v })} />
      <TimeInput className="c-pout" label="계획 퇴근" value={rec.planOut} disabled={!work} onCommit={(v) => set({ planOut: v })} />
      <span className="c-pwork num">{row.plan ? fmtDur(row.plan.work) : ''}</span>
      <span className="c-btn">
        {work && (
          <button
            type="button"
            className="apply"
            title="계획 시간을 실제 출근·퇴근에 입력"
            disabled={!canApply}
            onClick={() => onChange(applyPlan(rec))}
          >
            계획<br />대로
          </button>
        )}
      </span>
      <TimeInput className="c-ain" label="실제 출근" value={rec.actIn} disabled={!work} onCommit={(v) => set({ actIn: v })} />
      <TimeInput className="c-aout" label="실제 퇴근" value={rec.actOut} disabled={!work} onCommit={(v) => set({ actOut: v })} />
      <span className="c-awork num">{row.actual ? fmtDur(row.actual.work) : ''}</span>
      <span className={`c-chk chk-${row.checkLevel}`} title={row.check} onClick={onToggle}>
        {row.check}
        {rec.memo ? <span className="memo-dot" title={rec.memo}> 📝</span> : null}
      </span>
      {open && (
        <div className="c-detail">
          <Detail row={row} />
          <Memo value={rec.memo} onSave={(memo) => set({ memo })} />
        </div>
      )}
    </div>
  );
}

function Detail({ row }: { row: DayRow }) {
  const line = (label: string, r: WorkResult | null) =>
    r ? (
      <div className="detail-line">
        <b>{label}</b> {toHHMM(r.start)}~{toHHMM(r.end)} · 체류 {fmtDur(r.stay)} · 점심겹침 {fmtDur(r.lunch)} ·{' '}
        <b>휴게 {fmtDur(r.breakMin)}</b> · 근무 {fmtDur(r.work)}
        {r.workRaw > r.work ? ` (원래 ${fmtDur(r.workRaw)})` : ''} · 코어 {r.core}분
        {r.warnings.length > 0 && <div className="warn-text">⚠️ {r.warnings.join(' · ')}</div>}
      </div>
    ) : null;
  return (
    <div className="detail">
      {line('계획', row.plan)}
      {line('실제', row.actual)}
      <div className="detail-line">
        <b>인정시간</b> {fmtDur(row.actualCredit)}
        {row.type === '오전반차' || row.type === '오후반차' ? ' (실근무 + 반차 4:00)' : ''}
        {row.type === '연차' ? ' (연차)' : ''} · 예상 {fmtDur(row.expectedCredit)}
      </div>
    </div>
  );
}

function Memo({ value, onSave }: { value?: string; onSave: (v: string) => void }) {
  const [text, setText] = useState(value ?? '');
  useEffect(() => setText(value ?? ''), [value]);
  return (
    <textarea
      className="memo"
      placeholder="메모"
      rows={2}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== (value ?? '')) onSave(text);
      }}
    />
  );
}
