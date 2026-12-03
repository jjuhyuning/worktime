import { useEffect, useState } from 'react';
import { normalizeTime } from '../lib/time';

interface Props {
  value?: string;
  onCommit: (v: string) => void;
  disabled?: boolean;
  label: string;
  className?: string;
}

/** HH:MM 입력 (1분 단위). "930", "0930", "9:30" 모두 허용, 포커스가 빠질 때 확정 */
export function TimeInput({ value, onCommit, disabled, label, className }: Props) {
  const [draft, setDraft] = useState(value ?? '');
  const [bad, setBad] = useState(false);

  useEffect(() => {
    setDraft(value ?? '');
    setBad(false);
  }, [value]);

  const commit = () => {
    const n = normalizeTime(draft);
    if (n === null) {
      setBad(true);
      return;
    }
    setBad(false);
    setDraft(n);
    if (n !== (value ?? '')) onCommit(n);
  };

  return (
    <input
      className={`time ${bad ? 'bad' : ''} ${className ?? ''}`}
      aria-label={label}
      title={bad ? 'HH:MM 형식으로 입력 (예: 09:30)' : label}
      inputMode="numeric"
      placeholder="--:--"
      maxLength={5}
      value={draft}
      disabled={disabled}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setDraft(value ?? '');
          setBad(false);
        }
      }}
    />
  );
}
