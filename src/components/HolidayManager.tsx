import { useState } from 'react';
import { listHolidays, type HolidayOverride } from '../lib/holidays';
import { WEEKDAY_KO, dayOfWeek } from '../lib/time';

interface Props {
  year: number;
  overrides: HolidayOverride[];
  onSave: (h: HolidayOverride) => void;
  onReset: (date: string) => void;
  onClose: () => void;
}

export function HolidayManager({ year: initialYear, overrides, onSave, onReset, onClose }: Props) {
  const [year, setYear] = useState(initialYear);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const items = listHolidays(year, overrides);

  const add = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
    onSave({ date, name: name.trim() || '공휴일', removed: false });
    setDate('');
    setName('');
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="공휴일 관리" onClick={(e) => e.stopPropagation()}>
        <header className="modal-head">
          <button type="button" onClick={() => setYear(year - 1)}>◀</button>
          <h2>{year}년 공휴일</h2>
          <button type="button" onClick={() => setYear(year + 1)}>▶</button>
          <button type="button" className="close" onClick={onClose} aria-label="닫기">✕</button>
        </header>
        <div className="hol-add">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="날짜" />
          <input placeholder="이름 (예: 임시공휴일)" value={name} onChange={(e) => setName(e.target.value)} aria-label="이름" />
          <button type="button" onClick={add} disabled={!date}>추가</button>
        </div>
        <ul className="hol-list">
          {items.length === 0 && <li className="muted">등록된 공휴일이 없습니다.</li>}
          {items.map((h) => (
            <HolidayItem key={h.date} item={h} onSave={onSave} onReset={onReset} />
          ))}
        </ul>
        <p className="muted small">
          기본 공휴일은 삭제해도 '복원'으로 되돌릴 수 있습니다. 주말과 겹친 공휴일은 기준시간에 영향이 없습니다.
        </p>
      </div>
    </div>
  );
}

function HolidayItem({
  item,
  onSave,
  onReset,
}: {
  item: ReturnType<typeof listHolidays>[number];
  onSave: (h: HolidayOverride) => void;
  onReset: (date: string) => void;
}) {
  const [name, setName] = useState(item.name);
  const dow = dayOfWeek(item.date);
  return (
    <li className={item.removed ? 'removed' : ''}>
      <span className={`hol-date ${dow === 0 || dow === 6 ? 'weekend' : ''}`}>
        {item.date.slice(5)}({WEEKDAY_KO[dow]})
      </span>
      <input
        value={name}
        disabled={item.removed}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => {
          if (name.trim() && name !== item.name) onSave({ date: item.date, name: name.trim(), removed: false });
        }}
        aria-label="공휴일 이름"
      />
      {item.isDefault && <span className="tag">기본</span>}
      {item.removed ? (
        <button type="button" onClick={() => onReset(item.date)}>복원</button>
      ) : item.isDefault ? (
        <button type="button" onClick={() => onSave({ date: item.date, name: item.name, removed: true })}>삭제</button>
      ) : (
        <button type="button" onClick={() => onReset(item.date)}>삭제</button>
      )}
    </li>
  );
}
