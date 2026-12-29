import React, { useRef, useMemo, useState } from 'react';
import { getMonthWeekRanges, formatFullDate, getScheduleDateObj } from '../utils';

interface ChartPeriodNavigatorProps {
  endDate: Date;
  onChangeEndDate: (nextEndDate: Date) => void;
  rangeLabel: string;
  isTodayWindow: boolean;
  schedules?: any[];
  children: React.ReactNode;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export default function ChartPeriodNavigator({
  endDate,
  onChangeEndDate,
  rangeLabel,
  isTodayWindow,
  schedules = [],
  children,
}: ChartPeriodNavigatorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startEndTime: number;
    lastAppliedTime: number;
    lockedAxis: 'x' | 'y' | null;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const todayObj = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  }, []);

  // Determine earliest selectable date for the continuous slider (at least 180 days back or earliest record)
  const minDateObj = useMemo(() => {
    let earliest = new Date(todayObj.getFullYear(), todayObj.getMonth(), todayObj.getDate() - 180, 0, 0, 0, 0);
    if (Array.isArray(schedules)) {
      schedules.forEach((s) => {
        const parsed = getScheduleDateObj(s, todayObj);
        if (parsed && parsed.getTime() < earliest.getTime()) {
          earliest = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 0, 0, 0, 0);
        }
      });
    }
    if (endDate.getTime() < earliest.getTime()) {
      earliest = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate(), 0, 0, 0, 0);
    }
    return earliest;
  }, [schedules, todayObj, endDate]);

  const totalSliderDays = useMemo(
    () => Math.max(1, Math.round((todayObj.getTime() - minDateObj.getTime()) / MS_PER_DAY)),
    [todayObj, minDateObj]
  );

  const currentSliderDay = useMemo(() => {
    const diff = Math.round((endDate.getTime() - minDateObj.getTime()) / MS_PER_DAY);
    return Math.min(totalSliderDays, Math.max(0, diff));
  }, [endDate, minDateObj, totalSliderDays]);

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
    return 'custom';
  }, [isTodayWindow, endDate, weekRanges]);

  const clampDate = (target: Date) => {
    const normalized = new Date(target.getFullYear(), target.getMonth(), target.getDate(), 0, 0, 0, 0);
    if (normalized.getTime() > todayObj.getTime()) return todayObj;
    if (normalized.getTime() < minDateObj.getTime()) return minDateObj;
    return normalized;
  };

  const handleShiftDays = (deltaDays: number) => {
    const next = new Date(endDate.getFullYear(), endDate.getMonth(), endDate.getDate() + deltaDays, 0, 0, 0, 0);
    onChangeEndDate(clampDate(next));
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

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const dayIdx = Number(e.target.value);
    const next = new Date(minDateObj.getFullYear(), minDateObj.getMonth(), minDateObj.getDate() + dayIdx, 0, 0, 0, 0);
    onChangeEndDate(clampDate(next));
  };

  // Continuous pointer drag panning (works with both mouse click-drag and touch drag)
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startEndTime: endDate.getTime(),
      lastAppliedTime: endDate.getTime(),
      lockedAxis: null,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    const dy = e.clientY - state.startY;

    if (state.lockedAxis === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        // User is scrolling vertically; release horizontal drag tracking
        state.lockedAxis = 'y';
        return;
      }
      state.lockedAxis = 'x';
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is not supported
      }
    }

    if (state.lockedAxis !== 'x') return;

    const width = containerRef.current?.clientWidth || 300;
    const pxPerDay = Math.max(24, width / 7);
    // Dragging right (dx > 0) reveals older dates on the left (shift endDate backwards)
    const dayDelta = Math.round(dx / pxPerDay);
    const candidate = new Date(state.startEndTime);
    candidate.setDate(candidate.getDate() - dayDelta);
    const clamped = clampDate(candidate);

    if (clamped.getTime() !== state.lastAppliedTime) {
      state.lastAppliedTime = clamped.getTime();
      onChangeEndDate(clamped);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state || state.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (isDragging) {
      setIsDragging(false);
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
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
                이동 중 ({rangeLabel.split('.').slice(1).join('.') || rangeLabel})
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

      {/* Continuous Draggable Chart Area */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={`touch-pan-y select-none ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {children}
      </div>

      {/* Continuous Timeline Slider + 1-Day Stepper Bar */}
      <div className="flex flex-col gap-1.5 bg-black/25 border border-white/5 rounded-xl px-2.5 py-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleShiftDays(-1)}
            disabled={currentSliderDay <= 0}
            aria-label="하루 이전으로 이동"
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
              currentSliderDay <= 0
                ? 'text-gray-600 cursor-not-allowed'
                : 'text-gray-300 hover:text-white hover:bg-white/10 cursor-pointer'
            }`}
          >
            <span className="material-icons-round text-[18px]">chevron_left</span>
          </button>

          <span className="text-[12px] font-bold text-gray-200 select-none">
            {rangeLabel}
          </span>

          <button
            type="button"
            onClick={() => handleShiftDays(1)}
            disabled={isTodayWindow}
            aria-label="하루 다음으로 이동"
            className={`w-6 h-6 rounded-md flex items-center justify-center transition-colors ${
              isTodayWindow
                ? 'text-gray-600 cursor-not-allowed'
                : 'text-gray-300 hover:text-white hover:bg-white/10 cursor-pointer'
            }`}
          >
            <span className="material-icons-round text-[18px]">chevron_right</span>
          </button>
        </div>

        <input
          type="range"
          aria-label="날짜 연속 이동 슬라이더"
          min={0}
          max={totalSliderDays}
          step={1}
          value={currentSliderDay}
          onChange={handleSliderChange}
          className="w-full h-1.5 bg-white/15 rounded-lg appearance-none cursor-pointer accent-[var(--primary-color)]"
        />

        <div className="flex justify-between items-center text-[10px] text-gray-500 select-none">
          <span>{formatFullDate(minDateObj).replace(/-/g, '.')}</span>
          <span>그래프를 드래그하거나 슬라이더로 날짜 이동</span>
          <span>오늘</span>
        </div>
      </div>
    </div>
  );
}
