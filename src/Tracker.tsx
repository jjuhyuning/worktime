import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DayTable } from './components/DayTable';
import { HolidayManager } from './components/HolidayManager';
import { Summary } from './components/Summary';
import { mergeHolidays, type HolidayOverride } from './lib/holidays';
import { buildMonth, bulkFillPlan, summarize, type DayRecord } from './lib/month';
import { archiveLegacyLocal, exportJson, parseImport, readLegacyLocal, type AppData, type DataStore } from './lib/store';
import { addMonth, normalizeTime, todayKST } from './lib/time';

interface Props {
  store: DataStore;
  userLabel?: string;
  onLogout?: () => void;
}

type SaveState = 'idle' | 'saving' | 'saved' | 'error';

const DEFAULTS_KEY = 'worktime:defaults';

export function Tracker({ store, userLabel, onLogout }: Props) {
  const [today, setToday] = useState(todayKST());
  const [ym, setYm] = useState(() => {
    const [y, m] = todayKST().split('-').map(Number);
    return { y, m };
  });
  const [data, setData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [saveError, setSaveError] = useState('');
  const [showHolidays, setShowHolidays] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [defaults, setDefaults] = useState<{ in: string; out: string }>(() => {
    try {
      return JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '') as { in: string; out: string };
    } catch {
      return { in: '09:00', out: '18:00' };
    }
  });
  const pending = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const reload = useCallback(async () => {
    if (pending.current > 0) return;
    try {
      setData(await store.load());
      setLoadError('');
    } catch (e) {
      setLoadError(errMsg(e));
    }
  }, [store]);

  useEffect(() => {
    reload();
  }, [reload]);


  // 다른 기기에서 수정한 내용 반영: 화면으로 돌아올 때 다시 불러오기
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setToday(todayKST());
        reload();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    const timer = setInterval(() => setToday(todayKST()), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      clearInterval(timer);
    };
  }, [reload]);

  const persist = useCallback(async (job: () => Promise<void>) => {
    pending.current++;
    setSaveState('saving');
    try {
      await job();
      setSaveState('saved');
      setSaveError('');
    } catch (e) {
      setSaveState('error');
      setSaveError(errMsg(e));
    } finally {
      pending.current--;
    }
  }, []);

  // 로그인 전에 이 브라우저에만 저장했던 기록이 있으면 계정으로 옮기기
  const migrateChecked = useRef(false);
  useEffect(() => {
    if (store.kind !== 'supabase' || !data || migrateChecked.current) return;
    migrateChecked.current = true;
    const legacy = readLegacyLocal();
    if (!legacy) return;
    const ok = confirm(
      `이 브라우저에만 저장된 기록이 있습니다 (근무 ${legacy.days.length}일, 공휴일 수정 ${legacy.holidays.length}건).\n` +
        '로그인한 계정으로 옮길까요? 같은 날짜에 계정 기록이 있으면 그 날짜는 계정 기록을 유지합니다.',
    );
    if (!ok) return;
    const existing = new Set(data.days.map((d) => d.date));
    const existingHol = new Set(data.holidays.map((h) => h.date));
    const days = legacy.days.filter((d) => !existing.has(d.date));
    const hols = legacy.holidays.filter((h) => !existingHol.has(h.date));
    persist(async () => {
      await store.saveDays(days);
      await store.saveHolidays(hols);
      archiveLegacyLocal();
    }).then(() => reload());
  }, [data, store, persist, reload]);

  const saveDays = useCallback(
    (recs: DayRecord[]) => {
      if (!recs.length) return;
      setData((prev) => {
        if (!prev) return prev;
        const map = new Map(prev.days.map((d) => [d.date, d]));
        for (const r of recs) map.set(r.date, r);
        return { ...prev, days: [...map.values()] };
      });
      persist(() => store.saveDays(recs));
    },
    [persist, store],
  );

  const saveHoliday = (h: HolidayOverride) => {
    setData((prev) =>
      prev ? { ...prev, holidays: [...prev.holidays.filter((x) => x.date !== h.date), h] } : prev,
    );
    persist(() => store.saveHolidays([h]));
  };

  const resetHoliday = (date: string) => {
    setData((prev) => (prev ? { ...prev, holidays: prev.holidays.filter((x) => x.date !== date) } : prev));
    persist(() => store.deleteHolidayOverride(date));
  };

  const holidays = useMemo(() => mergeHolidays(data?.holidays ?? []), [data?.holidays]);
  const records = useMemo(() => new Map((data?.days ?? []).map((d) => [d.date, d])), [data?.days]);
  const rows = useMemo(() => buildMonth(ym.y, ym.m, records, holidays, today), [ym, records, holidays, today]);
  const summary = useMemo(() => summarize(rows, today), [rows, today]);

  const move = (delta: number) => setYm((p) => addMonth(p.y, p.m, delta));
  const [ty, tm] = today.split('-').map(Number);
  const isThisMonth = ym.y === ty && ym.m === tm;

  const bulkFill = () => {
    const a = normalizeTime(defaults.in);
    const b = normalizeTime(defaults.out);
    if (!a || !b) {
      alert('기본 출근·퇴근 시간을 HH:MM 형식으로 입력하세요.');
      return;
    }
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ in: a, out: b }));
    setDefaults({ in: a, out: b });
    const changed = bulkFillPlan(rows, a, b);
    if (!changed.length) {
      alert('계획이 비어 있는 정상 근무일이 없습니다.');
      return;
    }
    saveDays(changed);
  };

  const doExport = () => {
    if (!data) return;
    const blob = new Blob([exportJson(data)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `worktime-${today}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const doImport = async (file: File) => {
    try {
      const imported = parseImport(await file.text());
      if (!confirm(`근무 기록 ${imported.days.length}일, 공휴일 수정 ${imported.holidays.length}건을 가져옵니다. 같은 날짜는 덮어씁니다.`)) return;
      saveDays(imported.days);
      if (imported.holidays.length) {
        setData((prev) => {
          if (!prev) return prev;
          const map = new Map(prev.holidays.map((h) => [h.date, h]));
          for (const h of imported.holidays) map.set(h.date, h);
          return { ...prev, holidays: [...map.values()] };
        });
        persist(() => store.saveHolidays(imported.holidays));
      }
    } catch (e) {
      alert(`가져오기 실패: ${errMsg(e)}`);
    }
  };

  return (
    <div className="app">
      <header className="topbar">
        <button type="button" className="nav" onClick={() => move(-1)} aria-label="이전 달">◀</button>
        <h1>
          {ym.y}년 {ym.m}월
        </h1>
        <button type="button" className="nav" onClick={() => move(1)} aria-label="다음 달">▶</button>
        {!isThisMonth && (
          <button type="button" className="small-btn" onClick={() => setYm({ y: ty, m: tm })}>이번 달</button>
        )}
        <span className={`save save-${saveState}`} title={saveError}>
          {saveState === 'saving' ? '저장 중…' : saveState === 'saved' ? '저장됨' : saveState === 'error' ? '저장 실패' : ''}
        </span>
        <button type="button" className="menu-btn" onClick={() => setShowMenu((v) => !v)} aria-label="메뉴">☰</button>
      </header>

      {showMenu && (
        <div className="menu">
          <button type="button" onClick={() => { setShowHolidays(true); setShowMenu(false); }}>공휴일 관리</button>
          <button type="button" onClick={doExport}>내보내기(JSON)</button>
          <button type="button" onClick={() => fileRef.current?.click()}>가져오기</button>
          <button type="button" onClick={() => reload()}>새로고침</button>
          {onLogout && <button type="button" onClick={onLogout}>로그아웃</button>}
          <span className="muted small">
            {store.kind === 'local' ? '이 브라우저에만 저장 중 (Supabase 미설정)' : `동기화: ${userLabel}`}
          </span>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) doImport(f);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {loadError && <div className="banner error">불러오기 실패: {loadError} <button onClick={() => reload()}>다시 시도</button></div>}
      {saveState === 'error' && <div className="banner error">저장 실패: {saveError}</div>}

      {!data ? (
        <div className="center muted">불러오는 중…</div>
      ) : (
        <>
          <Summary s={summary} />
          <div className="bulk">
            <span>기본</span>
            <input
              className="time"
              aria-label="기본 출근"
              inputMode="numeric"
              maxLength={5}
              value={defaults.in}
              onChange={(e) => setDefaults({ ...defaults, in: e.target.value })}
            />
            <span>~</span>
            <input
              className="time"
              aria-label="기본 퇴근"
              inputMode="numeric"
              maxLength={5}
              value={defaults.out}
              onChange={(e) => setDefaults({ ...defaults, out: e.target.value })}
            />
            <button type="button" onClick={bulkFill}>빈 계획 일괄 입력</button>
          </div>
          <DayTable rows={rows} today={today} onChange={(r) => saveDays([r])} />
          <p className="footnote muted small">
            날짜를 누르면 휴게·코어타임·메모가 보입니다. 시간은 0930처럼 숫자만 입력해도 됩니다.
          </p>
        </>
      )}

      {showHolidays && data && (
        <HolidayManager
          year={ym.y}
          overrides={data.holidays}
          onSave={saveHoliday}
          onReset={resetHoliday}
          onClose={() => setShowHolidays(false)}
        />
      )}
    </div>
  );
}

function errMsg(e: unknown): string {
  if (e instanceof Error) return e.message;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}
