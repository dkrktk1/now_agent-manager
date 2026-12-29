import React, { useRef, useMemo } from 'react';
import { getMonthWeekRanges, formatFullDate, getScheduleDateObj } from '../utils';

interface ChartPeriodNavigatorProps {
  endDate: Date;
  onChangeEndDate: (nextEndDate: Date) => void;
  rangeLabel: string;
  isTodayWindow: boolean;
  schedules?: any[];
  children: React.ReactNode;
}

export default function ChartPeriodNavigator({
  endDate,
  onChangeEndDate,
  rangeLabel,
  isTodayWindow,
  schedules = [],
  children,
}: ChartPeriodNavigatorProps) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const todayObj = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }, []);

  // Build available Year-Month list: last 12 months + any earlier months present in schedules
  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const d = new Date(todayObj.getFullYear(), todayObj.getMonth() - i, 1);
      set.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }
    if (Array.isArray(schedules)) {
      schedules.forEach((s) => {
        const parsed = getScheduleDateObj(s, todayObj);
        if (parsed && parsed.getTime() <= todayObj.getTime()) {
          set.add(`${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`);
        }
      });
    }
    // Always include current endDate's month
    set.add(`${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}`);

    return Array.from(set)
      .sort((a, b) => b.localeCompare(a))
      .map((ym) => {
        const [y, m] = ym.split('-').map(Number);
        return { value: ym, year: y, month: m, label: `${y}년 ${m}월` };
      });
  }, [schedules, todayObj, endDate]);

  const selectedYear = endDate.getFullYear();
  const selectedMonth = endDate.getMonth() + 1;
  const selectedYM = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;

  const weekRanges = useMemo(
    () => getMonthWeekRanges(selectedYear, selectedMonth, todayObj),
    [selectedYear, selectedMonth, todayObj]
  );

  const selectedWeekValue = useMemo(() => {
    if (isTodayWindow) return 'recent';
    const endFull = formatFullDate(endDate);
    const exact = weekRanges.find((w) => formatFullDate(w.endDate) === endFull);
    if (exact) return String(exact.week);
    // Find week whose range contains endDate
    const containing = weekRanges.find(
      (w) => endDate.getTime() >= w.startDate.getTime() && endDate.getTime() <= w.endDate.getTime()
    );
    return containing ? String(containing.week) : 'custom';
  }, [isTodayWindow, endDate, weekRanges]);

  const handleShiftDays = (deltaDays: number) => {
    const next = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() + deltaDays, 0, 0, 0, 0);
    if (next.getTime() > todayObj.getTime()) {
      onChangeEndDate(todayObj);
    } else {
      onChangeEndDate(next);
    }
  };

  const handleMonthChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const [y, m] = e.target.value.split('-').map(Number);
    const weeks = getMonthWeekRanges(y, m, todayObj);
    if (y === todayObj.getFullYear() && m === todayObj.getMonth() + 1) {
      onChangeEndDate(todayObj);
    } else if (weeks.length > 0) {
      onChangeEndDate(weeks[weeks.length - 1].endDate);
    }
  };

  const handleWeekChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (val === 'recent') {
      onChangeEndDate(todayObj);
      return;
    }
    const found = weekRanges.find((w) => String(w.week) === val);
    if (found) {
      onChangeEndDate(found.endDate);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    // Horizontal swipe threshold (avoid interfering with vertical scroll)
    if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx > 0) {
        // Swiped right -> view older (previous 7 days)
        handleShiftDays(-7);
      } else if (!isTodayWindow) {
        // Swiped left -> view newer (next 7 days)
        handleShiftDays(7);
      }
    }
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Month & Week Dropdown Controls */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[105px]">
          <select
            aria-label="월 선택"
            value={selectedYM}
            onChange={handleMonthChange}
            className="w-full h-[32px] bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.08)] text-white pl-2.5 pr-7 rounded-lg border border-[rgba(255,255,255,0.12)] text-[12px] font-semibold focus:border-[var(--primary-color)] outline-none appearance-none cursor-pointer transition-colors"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-[#1e293b] text-white">
                {opt.label}
              </option>
            ))}
          </select>
          <span className="material-icons-round text-gray-400 text-[16px] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
            expand_more
          </span>
        </div>

        <div className="relative flex-1 min-w-[130px]">
          <select
            aria-label="주차 선택"
            value={selectedWeekValue}
            onChange={handleWeekChange}
            className="w-full h-[32px] bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.08)] text-white pl-2.5 pr-7 rounded-lg border border-[rgba(255,255,255,0.12)] text-[12px] font-semibold focus:border-[var(--primary-color)] outline-none appearance-none cursor-pointer transition-colors"
          >
            <option value="recent" className="bg-[#1e293b] text-white">
              최근 7일
            </option>
            {selectedWeekValue === 'custom' && (
              <option value="custom" className="bg-[#1e293b] text-white">
                선택 구간 (7일)
              </option>
            )}
            {weekRanges.map((w) => (
              <option key={w.week} value={String(w.week)} className="bg-[#1e293b] text-white">
                {w.label}
              </option>
            ))}
          </select>
          <span className="material-icons-round text-gray-400 text-[16px] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2">
            expand_more
          </span>
        </div>

        {!isTodayWindow && (
          <button
            type="button"
            onClick={() => onChangeEndDate(todayObj)}
            className="h-[32px] px-2.5 rounded-lg bg-[var(--primary-color)]/15 hover:bg-[var(--primary-color)]/25 text-[var(--primary-color)] border border-[var(--primary-color)]/35 text-[11px] font-bold shrink-0 transition-colors cursor-pointer"
          >
            오늘
          </button>
        )}
      </div>

      {/* Left / Right Slide Arrow Bar */}
      <div className="flex items-center justify-between bg-black/25 border border-white/5 rounded-xl px-1.5 py-1">
        <button
          type="button"
          onClick={() => handleShiftDays(-7)}
          aria-label="이전 7일 보기"
          className="w-7 h-7 rounded-lg flex items-center justify-center text-gray-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <span className="material-icons-round text-[20px]">chevron_left</span>
        </button>

        <div className="flex items-center gap-1.5 text-[12px] font-bold text-gray-200 select-none">
          <span>{rangeLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => handleShiftDays(7)}
          disabled={isTodayWindow}
          aria-label="다음 7일 보기"
          className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${
            isTodayWindow
              ? 'text-gray-600 cursor-not-allowed'
              : 'text-gray-300 hover:text-white hover:bg-white/10 cursor-pointer'
          }`}
        >
          <span className="material-icons-round text-[20px]">chevron_right</span>
        </button>
      </div>

      {/* Swipeable Chart Area */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="touch-pan-y select-none"
      >
        {children}
      </div>

      <div className="text-[10px] text-gray-500 text-center -mt-1">
        좌우로 밀거나 화살표·드롭다운으로 이전 기록을 확인하세요
      </div>
    </div>
  );
}
