import React from 'react';
import { isAcwrSufficient, calculateGripBaselineAvg } from '../utils';

export const evaluateBedtime = (sleepStart?: string) => {
  if (!sleepStart || typeof sleepStart !== 'string' || !sleepStart.includes(':')) {
    return { isLateBedtime: false, isSlightlyLateBedtime: false };
  }
  const [hStr, mStr] = sleepStart.split(':');
  const h = Number(hStr);
  const m = Number(mStr) || 0;
  if (isNaN(h)) {
    return { isLateBedtime: false, isSlightlyLateBedtime: false };
  }
  const totalMinutes = h * 60 + m;
  // 새벽 2시 이후 (02:00 ~ 06:00 사이) 취침: 심야 취침
  const isLateBedtime = totalMinutes >= 120 && totalMinutes <= 360;
  // 01:00 ~ 01:59 사이 취침
  const isSlightlyLateBedtime = totalMinutes >= 60 && totalMinutes < 120;
  return { isLateBedtime, isSlightlyLateBedtime };
};

const isPitcherRole = (position?: string) =>
  Boolean(position && (position.includes('투수') || position.includes('(SP)') || position.includes('(RP)') || position.includes('(CP)')));

interface ComprehensiveStatusDashboardProps {
  acwr: number;
  sleep: number;
  sleepStart?: string;
  sleepEnd?: string;
  gripLeft: number;
  gripRight: number;
  dailyGripLeft?: number;
  dailyGripRight?: number;
  isEmpty?: boolean;
  isAcwrSufficient?: boolean;
  isGripEmpty?: boolean;
  position?: string;
}

export const generateConditionAnalysis = ({
  acwr,
  sleep,
  sleepStart = '',
  sleepEnd = '',
  gripLeft,
  gripRight,
  dailyGripLeft = 0,
  dailyGripRight = 0,
  isEmpty = false,
  isAcwrSufficient: isAcwrSufficientProp = true,
  isGripEmpty: isGripEmptyProp,
  position = ''
}: {
  acwr: number;
  sleep: number;
  sleepStart?: string;
  sleepEnd?: string;
  gripLeft: number;
  gripRight: number;
  dailyGripLeft?: number;
  dailyGripRight?: number;
  isEmpty?: boolean;
  isAcwrSufficient?: boolean;
  isGripEmpty?: boolean;
  position?: string;
}) => {
  if (isEmpty) {
    return '충분한 데이터가 누적되지 않았습니다. 매일 지표를 입력하여 선수 컨디션을 관리해 주세요.';
  }

  const isPitcher = isPitcherRole(position);
  const isAcwrAnalyzing = !isAcwrSufficientProp || acwr === 0;
  const acwrStatus = isAcwrAnalyzing ? 'analyzing' : acwr >= 1.5 ? 'danger' : acwr >= 1.3 ? 'warning' : 'normal';

  const isGripEmpty = isGripEmptyProp !== undefined
    ? isGripEmptyProp
    : (gripLeft === 0 && gripRight === 0 && dailyGripLeft === 0 && dailyGripRight === 0);

  const getHandStatus = (baseChange: number, dailyChange: number) => {
    if (baseChange <= -10.0) return 'danger';
    if (baseChange < -5.0 || dailyChange <= -8.0) return 'warning';
    return 'normal';
  };

  const leftStatus = isGripEmpty ? 'normal' : getHandStatus(gripLeft, dailyGripLeft);
  const rightStatus = isGripEmpty ? 'normal' : getHandStatus(gripRight, dailyGripRight);

  const gripStatus = isGripEmpty
    ? 'normal'
    : (leftStatus === 'danger' || rightStatus === 'danger')
      ? 'danger'
      : (leftStatus === 'warning' || rightStatus === 'warning')
        ? 'warning'
        : 'normal';

  const isSleepEmpty = sleep === 0;
  const { isLateBedtime, isSlightlyLateBedtime } = isSleepEmpty
    ? { isLateBedtime: false, isSlightlyLateBedtime: false }
    : evaluateBedtime(sleepStart);

  // 총 수면 시간이 7.0h 이상이더라도 새벽 2시 이후(isLateBedtime) 취침 시 warning(주의) 판정
  const sleepStatus = isSleepEmpty
    ? 'normal'
    : sleep < 6.0
      ? 'danger'
      : (sleep < 7.0 || isLateBedtime)
        ? 'warning'
        : 'normal';

  const hasIssue = acwrStatus === 'danger' || acwrStatus === 'warning' ||
                   gripStatus === 'danger' || gripStatus === 'warning' ||
                   sleepStatus === 'danger' || sleepStatus === 'warning';

  const sleepRangeLabel = sleepStart && sleepEnd ? `, ${sleepStart}~${sleepEnd}` : '';

  // 1. 모든 지표가 정상이고 ACWR 분석도 완료된 경우 (🟢 최적)
  if (!hasIssue && !isAcwrAnalyzing) {
    const sleepStr = sleep > 0 ? `${sleep.toFixed(1)}h${sleepRangeLabel}` : '정상';
    return `수면(${sleepStr})을 통한 육체 회복, 중추신경계, 훈련 부하(ACWR) 지표가 모두 최적의 상태입니다. 부상 위험이 극히 낮으며, 고강도 훈련 소화가 가능한 완벽한 컨디션입니다.`;
  }

  // 2. 다른 지표는 정상이지만 ACWR만 분석 중인 경우 (⚪ 분석 중)
  if (!hasIssue && isAcwrAnalyzing) {
    const sleepStr = sleep > 0 ? `수면(${sleep.toFixed(1)}h${sleepRangeLabel}) 및 ` : '';
    return `ACWR 기준 부하량 산출을 위한 데이터 수집이 진행 중(21일 미만)입니다. 현재 ${sleepStr}악력 지표는 정상 범위 내에서 양호하게 유지되고 있습니다.`;
  }

  // 3. 왼손 / 오른손 개별 악력 상세 진단 문구 생성
  const isLeftIssue = leftStatus === 'warning' || leftStatus === 'danger';
  const isRightIssue = rightStatus === 'warning' || rightStatus === 'danger';

  let gripDetailText = '';
  if (isLeftIssue && isRightIssue) {
    // 양손 모두 주의/위험일 때
    const leftAcuteOnly = gripLeft >= -5.0 && dailyGripLeft <= -8.0;
    const rightAcuteOnly = gripRight >= -5.0 && dailyGripRight <= -8.0;
    if (leftAcuteOnly || rightAcuteOnly) {
      const leftStr = leftAcuteOnly
        ? `좌 어제 대비 ${dailyGripLeft.toFixed(1)}% 급락(평균 대비 ${gripLeft > 0 ? '+' : ''}${gripLeft.toFixed(1)}%)`
        : `좌 ${gripLeft.toFixed(1)}%`;
      const rightStr = rightAcuteOnly
        ? `우 어제 대비 ${dailyGripRight.toFixed(1)}% 급락(평균 대비 ${gripRight > 0 ? '+' : ''}${gripRight.toFixed(1)}%)`
        : `우 ${gripRight.toFixed(1)}%`;
      gripDetailText = `중추신경계 피로도를 나타내는 양손 악력이 모두 하락(${leftStr}, ${rightStr})하여 전신 신경계 피로가 누적된 상태입니다.`;
    } else {
      gripDetailText = `중추신경계 피로도를 나타내는 양손 악력이 모두 하락(좌 ${gripLeft.toFixed(1)}%, 우 ${gripRight.toFixed(1)}%)하여 전신 신경계 피로가 누적된 상태입니다.`;
    }
  } else if (!isLeftIssue && isRightIssue) {
    // 오른손만 주의/위험이고 왼손은 정상일 때
    if (gripRight >= -5.0 && dailyGripRight <= -8.0) {
      gripDetailText = `왼손 악력(${gripLeft > 0 ? '+' : ''}${gripLeft.toFixed(1)}%)은 정상 범위이나, 오른손 악력이 어제 대비 ${dailyGripRight.toFixed(1)}% 급락(평균 대비 ${gripRight > 0 ? '+' : ''}${gripRight.toFixed(1)}%)하여 우측 상지(어깨·팔꿈치·손목)의 국소 신경근 피로 및 과부하가 감지되었습니다.`;
    } else {
      const dailyRightInfo = dailyGripRight !== 0 ? ` (어제 대비 ${dailyGripRight > 0 ? '+' : ''}${dailyGripRight.toFixed(1)}%)` : '';
      gripDetailText = `왼손 악력(${gripLeft > 0 ? '+' : ''}${gripLeft.toFixed(1)}%)은 정상 범위이나, 오른손 악력이 평균 대비 ${gripRight.toFixed(1)}%${dailyRightInfo} 하락하여 우측 상지(어깨·팔꿈치·손목)의 국소 신경근 피로 및 과부하가 감지되었습니다.`;
    }
  } else if (isLeftIssue && !isRightIssue) {
    // 왼손만 주의/위험이고 오른손은 정상일 때
    if (gripLeft >= -5.0 && dailyGripLeft <= -8.0) {
      gripDetailText = `오른손 악력(${gripRight > 0 ? '+' : ''}${gripRight.toFixed(1)}%)은 정상 범위이나, 왼손 악력이 어제 대비 ${dailyGripLeft.toFixed(1)}% 급락(평균 대비 ${gripLeft > 0 ? '+' : ''}${gripLeft.toFixed(1)}%)하여 좌측 상지(어깨·팔꿈치·손목)의 국소 신경근 피로 및 과부하가 감지되었습니다.`;
    } else {
      const dailyLeftInfo = dailyGripLeft !== 0 ? ` (어제 대비 ${dailyGripLeft > 0 ? '+' : ''}${dailyGripLeft.toFixed(1)}%)` : '';
      gripDetailText = `오른손 악력(${gripRight > 0 ? '+' : ''}${gripRight.toFixed(1)}%)은 정상 범위이나, 왼손 악력이 평균 대비 ${gripLeft.toFixed(1)}%${dailyLeftInfo} 하락하여 좌측 상지(어깨·팔꿈치·손목)의 국소 신경근 피로 및 과부하가 감지되었습니다.`;
    }
  }

  // ACWR 보조 문구
  let acwrText = '';
  if (acwrStatus === 'warning') {
    const acwrVal = acwr.toFixed(2);
    acwrText = `최근 훈련 부하 증가로 ACWR 지표가 ${acwrVal}를 기록하여 피로 누적 주의 단계입니다. 엑스트라 훈련을 자제하고 회복에 집중해 주세요.`;
  } else if (acwrStatus === 'danger') {
    const acwrVal = acwr.toFixed(2);
    acwrText = `최근 급격한 훈련량 증가로 ACWR 지표가 ${acwrVal}를 기록하며 근골격계 부상 위험이 극대화된 상태입니다.`;
  }

  // 4. 수면(시간·취침시각)과 악력(신경계)의 연관 교차 브리핑
  const hasGripIssue = gripStatus === 'warning' || gripStatus === 'danger';
  const hasAcwrIssue = acwrStatus === 'warning' || acwrStatus === 'danger';

  if (hasGripIssue) {
    let crossText = '';
    if (sleep >= 7.0 && !isLateBedtime && !isSlightlyLateBedtime) {
      // Case A: 수면 시간 충분(7h+) & 취침 시각 양호(01시 이전) + 악력 하락(주의/위험)
      const timeRangePart = sleepStart && sleepEnd ? `, ${sleepStart}~${sleepEnd}` : '';
      crossText = `적정 시간의 수면(${sleep.toFixed(1)}h${timeRangePart})과 안정적인 취침 타이밍을 통해 기본적인 전신·호르몬 회복은 양호하게 이루어졌으나, ${gripDetailText} 수면 부족이 아닌 전날 훈련/경기로 인한 직접적인 데미지이므로 ${isPitcher ? '불펜 피칭·캐치볼 강도 및 웨이트 볼륨 조절을 권장합니다.' : '웨이트 중량 및 기술 훈련 볼륨 조절을 권장합니다.'}`;
    } else if (sleep >= 7.0 && (isLateBedtime || isSlightlyLateBedtime)) {
      // Case B: 수면 시간은 충분(7h+)하나 늦은 취침(01시~02시 이후) + 악력 하락(주의/위험)
      crossText = `총 수면 시간(${sleep.toFixed(1)}h)은 확보되었으나 늦은 취침(${sleepStart} 취침)으로 인해 성장호르몬 분비 및 깊은 수면(서파 수면) 골든타임을 놓쳐 신경계 회복 효율이 저하되었습니다. 이로 인해 ${gripDetailText} 오늘 훈련 강도 조절과 함께 금일 밤에는 자정 이전 취침을 통한 수면 리듬 회복이 필수적입니다.`;
    } else if (sleep > 0 && sleep < 7.0) {
      // Case C: 절대적 수면 시간 부족(7h 미만) + 악력 하락(주의/위험)
      crossText = `수면 시간 부족(${sleep.toFixed(1)}h${isLateBedtime && sleepStart ? `, ${sleepStart} 늦은 취침` : ''})으로 인한 신체 및 중추신경계 회복 지연이 직접적인 원인이 되어, ${gripDetailText} 부상 방지를 위해 고강도 훈련을 자제하고 수면 부채 해소에 집중해야 합니다.`;
    } else {
      // 수면 미입력 상태에서 악력 하락만 있는 경우
      const actionAdvice = gripStatus === 'danger'
        ? (isPitcher
          ? '투구 밸런스 붕괴 및 어깨·팔꿈치 부상 위험이 높으므로 고강도 피칭 및 기술 훈련의 즉각적인 조절이 필요합니다.'
          : '배트 스피드 저하 및 타격·송구 밸런스 붕괴가 우려되므로 고강도 기술 훈련의 즉각적인 조절이 필요합니다.')
        : (isPitcher
          ? '피칭 강도 및 웨이트 볼륨 조절을 권장합니다.'
          : '웨이트 중량 및 기술 훈련 볼륨 조절을 권장합니다.');
      crossText = `${gripDetailText} ${actionAdvice}`;
    }

    return hasAcwrIssue ? `${crossText} ${acwrText}`.trim() : crossText.trim();
  }

  // Case D: 악력 및 ACWR은 정상이나 늦은 취침(02시 이후)만 발생한 경우
  if (!hasGripIssue && !hasAcwrIssue && sleep >= 7.0 && isLateBedtime) {
    return `총 수면 시간(${sleep.toFixed(1)}h)과 현재 악력 지표는 양호하나, 늦은 취침(${sleepStart})으로 인해 성장호르몬 분비 등 심부 회복의 질이 저하된 상태입니다. 피로가 누적되지 않도록 규칙적인 취침 시간 확보를 권장합니다.`;
  }

  // 그 외: 악력은 정상이지만 수면 시간 부족 또는 ACWR 이슈가 있는 경우
  let sleepOnlyOrCombinedText = '';
  if (sleepStatus === 'normal' && sleep > 0) {
    if (hasAcwrIssue) {
      sleepOnlyOrCombinedText = `수면(${sleep.toFixed(1)}h${sleepRangeLabel})을 통한 기본적인 육체 회복은 정상 범위이나, `;
    }
  } else if (sleepStatus === 'warning') {
    if (sleep >= 7.0 && isLateBedtime) {
      sleepOnlyOrCombinedText = `총 수면 시간(${sleep.toFixed(1)}h)은 확보되었으나 늦은 취침(${sleepStart})으로 인해 심부 회복의 질이 저하된 상태이며, `;
    } else if (hasAcwrIssue) {
      sleepOnlyOrCombinedText = `최근 수면 시간이 ${sleep.toFixed(1)}h${isLateBedtime && sleepStart ? `(${sleepStart} 늦은 취침)` : ''}로 다소 부족하여 회복에 주의가 필요하며, `;
    } else {
      sleepOnlyOrCombinedText = `최근 수면 시간이 ${sleep.toFixed(1)}h${isLateBedtime && sleepStart ? `(${sleepStart} 늦은 취침)` : ''}로 다소 부족하여 신체 회복이 지연될 수 있으므로 수면 시간 확보 및 컨디션 조절을 권장합니다.`;
    }
  } else if (sleepStatus === 'danger') {
    if (hasAcwrIssue) {
      sleepOnlyOrCombinedText = `최근 수면 시간이 ${sleep.toFixed(1)}h${isLateBedtime && sleepStart ? `(${sleepStart} 늦은 취침)` : ''}로 부족하여 신체 회복이 심각하게 지연되고 있으며, `;
    } else {
      sleepOnlyOrCombinedText = `최근 수면 시간이 ${sleep.toFixed(1)}h${isLateBedtime && sleepStart ? `(${sleepStart} 늦은 취침)` : ''}로 부족하여 신체 회복이 심각하게 지연되고 있어 충전 및 수면 관리가 필요합니다.`;
    }
  }

  const fullText = `${sleepOnlyOrCombinedText}${acwrText}`.trim();

  return fullText || '선수 컨디션 지표를 정밀 분석 중입니다.';
};

export const getComprehensiveStatus = (
  acwr: number,
  sleep: number,
  gripLeft: number,
  gripRight: number,
  isEmpty: boolean,
  isAcwrSufficient: boolean = true,
  isGripEmptyProp?: boolean,
  dailyGripLeft: number = 0,
  dailyGripRight: number = 0,
  sleepStart: string = '',
  sleepEnd: string = '',
  position: string = ''
) => {
  // 1. Evaluate individual indicator statuses
  const isAcwrAnalyzing = !isAcwrSufficient || acwr === 0;
  const acwrStatus = isAcwrAnalyzing ? 'analyzing' : acwr >= 1.5 ? 'danger' : acwr >= 1.3 ? 'warning' : 'normal';

  const minGripChange = Math.min(gripLeft, gripRight);
  const minDailyGripChange = Math.min(dailyGripLeft, dailyGripRight);
  const isGripEmpty = isGripEmptyProp !== undefined ? isGripEmptyProp : (gripLeft === 0 && gripRight === 0 && dailyGripLeft === 0 && dailyGripRight === 0);
  const gripStatus = isGripEmpty
    ? 'empty'
    : minGripChange <= -10.0
      ? 'danger'
      : (minGripChange < -5.0 || minDailyGripChange <= -8.0)
        ? 'warning'
        : 'normal';

  const isSleepEmpty = sleep === 0;
  const { isLateBedtime } = isSleepEmpty ? { isLateBedtime: false } : evaluateBedtime(sleepStart);
  const sleepStatus = isSleepEmpty
    ? 'empty'
    : sleep < 6.0
      ? 'danger'
      : (sleep < 7.0 || isLateBedtime)
        ? 'warning'
        : 'normal';

  // 2. Determine overall level & badge based on priority rules
  let level = 4;
  let badgeColor = '';
  let badgeText = '';
  let borderColor = '';
  let icon = '';

  const isAcwrDanger = acwrStatus === 'danger';
  const isGripDanger = gripStatus === 'danger';
  const isSleepDanger = sleepStatus === 'danger';

  const isAcwrWarning = acwrStatus === 'warning';
  const isGripWarning = gripStatus === 'warning';
  const isSleepWarning = sleepStatus === 'warning';

  if (isEmpty) {
    level = 0;
    badgeText = '측정값 없음';
    badgeColor = 'bg-gray-500/20 text-gray-500';
    borderColor = 'border-gray-500/50';
    icon = 'info';
  } else if (isAcwrDanger && isGripDanger) {
    // 🔴 치명적 위험 (Red): ACWR과 악력이 모두 '위험' 상태일 때. (또는 3개 지표 모두 위험)
    level = 1;
    badgeText = '치명적 위험';
    badgeColor = 'bg-black text-red-500';
    borderColor = 'border-red-900';
    icon = 'warning';
  } else if (isAcwrDanger || isGripDanger) {
    // 🟠 경고 (Orange): 수면 상태와 무관하게, ACWR 또는 악력 중 단 하나만 '위험' 상태일 때.
    level = 2;
    badgeText = '경고';
    badgeColor = 'bg-orange-500/20 text-orange-500';
    borderColor = 'border-orange-500/50';
    icon = 'error';
  } else if (isAcwrWarning || isGripWarning || isSleepWarning || isSleepDanger) {
    // 🟡 주의 (Yellow): ACWR/악력에 '위험'은 없지만 1개 이상 지표가 '주의'이거나, 오직 '수면'만 '위험'일 때.
    level = 3;
    badgeText = '주의';
    badgeColor = 'bg-yellow-500/20 text-yellow-500';
    borderColor = 'border-yellow-500/50';
    icon = 'warning_amber';
  } else if (acwrStatus === 'analyzing') {
    // ⚪ 분석 중 (Gray): ACWR이 데이터 수집 중(21일 미만)이고 나머지 지표가 정상일 때.
    level = 5;
    badgeText = '기준 부하량 분석 중';
    badgeColor = 'bg-gray-500/20 text-gray-400';
    borderColor = 'border-gray-500/30';
    icon = 'analytics';
  } else {
    // 🟢 최적 (Green): 모든 지표가 '정상' 범위일 때.
    level = 4;
    badgeText = '최적';
    badgeColor = 'bg-[#4ade80]/20 text-[#4ade80]';
    borderColor = 'border-[#4ade80]/50';
    icon = 'check_circle';
  }

  // 3. Dynamic text briefing
  const briefing = generateConditionAnalysis({
    acwr,
    sleep,
    sleepStart,
    sleepEnd,
    gripLeft,
    gripRight,
    dailyGripLeft,
    dailyGripRight,
    isEmpty,
    isAcwrSufficient,
    isGripEmpty,
    position
  });

  return { level, badgeColor, badgeText, borderColor, icon, briefing };
};

export const getPlayerComprehensiveStatus = (player: any) => {
  if (!player) {
    return getComprehensiveStatus(0, 0, 0, 0, true, false, true, 0, 0, '', '', '');
  }

  const isAcwrSufficientData = isAcwrSufficient(player.schedules);
  const latestAcwr = isAcwrSufficientData ? (player.metrics?.acwr ?? 0) : 0;
  const isAcwrEmpty = latestAcwr === 0 || !isAcwrSufficientData;

  const rawLatestSleep = player.sleepChartData?.length 
    ? player.sleepChartData[player.sleepChartData.length - 1].sleepDuration 
    : 0;
  const latestSleep = rawLatestSleep !== null && rawLatestSleep !== undefined && Number(rawLatestSleep) > 0 ? Number(rawLatestSleep) : 0;
  const isSleepEmpty = latestSleep === 0;

  let latestSleepStart = '';
  let latestSleepEnd = '';
  if (!isSleepEmpty && player?.schedules && Array.isArray(player.schedules)) {
    const now = new Date();
    const todayStr = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
    const todaySleepEntries = player.schedules.filter((s: any) => s.date === todayStr && Number(s.sleep) > 0);
    if (todaySleepEntries.length > 0) {
      const condEntry = todaySleepEntries.find((s: any) => s.title?.includes('[컨디셔닝]')) || todaySleepEntries[todaySleepEntries.length - 1];
      latestSleepStart = condEntry.sleepStart || '';
      latestSleepEnd = condEntry.sleepEnd || '';
    } else {
      const anySleepEntries = player.schedules.filter((s: any) => Number(s.sleep) > 0 && (s.sleepStart || s.sleepEnd));
      if (anySleepEntries.length > 0) {
        const lastSleepEntry = anySleepEntries[anySleepEntries.length - 1];
        latestSleepStart = lastSleepEntry.sleepStart || '';
        latestSleepEnd = lastSleepEntry.sleepEnd || '';
      }
    }
  }

  const leftValues = player.gripChartData?.leftValues || [];
  const gripLeftToday = leftValues[leftValues.length - 1] || 0;
  const rightValues = player.gripChartData?.rightValues || [];
  const gripRightToday = rightValues[rightValues.length - 1] || 0;

  const getYesterdayGripFromPlayer = (side: 'left' | 'right') => {
    const values = side === 'left' ? leftValues : rightValues;
    if (values && values.length >= 2) {
      const yesterdayVal = Number(values[values.length - 2]);
      if (!isNaN(yesterdayVal) && yesterdayVal > 0) {
        return yesterdayVal;
      }
    }
    if (player?.schedules && Array.isArray(player.schedules)) {
      const now = new Date();
      const yObj = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
      const yDateStr = `${String(yObj.getMonth() + 1).padStart(2, '0')}/${String(yObj.getDate()).padStart(2, '0')}`;
      const prop = side === 'left' ? 'gripLeft' : 'gripRight';
      const yesterdayEntries = player.schedules.filter((s: any) => s.date === yDateStr && Number(s[prop]) > 0);
      if (yesterdayEntries.length > 0) {
        const condEntry = yesterdayEntries.find((s: any) => s.title?.includes('[컨디셔닝]'));
        return Number((condEntry || yesterdayEntries[yesterdayEntries.length - 1])[prop]) || 0;
      }
    }
    return 0;
  };

  const yesterdayLeft = getYesterdayGripFromPlayer('left');
  const yesterdayRight = getYesterdayGripFromPlayer('right');

  const avgLeft = calculateGripBaselineAvg(player?.schedules || [], 'left', gripLeftToday);
  const avgRight = calculateGripBaselineAvg(player?.schedules || [], 'right', gripRightToday);

  const getGripChange = (base: number, today: number) => {
    if (base === 0 || today === 0) return 0;
    return ((today - base) / base) * 100;
  };

  const isLeftEmpty = avgLeft === 0 || gripLeftToday === 0;
  const isRightEmpty = avgRight === 0 || gripRightToday === 0;
  const isGripEmpty = isLeftEmpty && isRightEmpty;

  const leftChange = (avgLeft > 0 && gripLeftToday > 0) ? getGripChange(avgLeft, gripLeftToday) : 0;
  const rightChange = (avgRight > 0 && gripRightToday > 0) ? getGripChange(avgRight, gripRightToday) : 0;

  const dailyLeftChange = (yesterdayLeft > 0 && gripLeftToday > 0) ? getGripChange(yesterdayLeft, gripLeftToday) : 0;
  const dailyRightChange = (yesterdayRight > 0 && gripRightToday > 0) ? getGripChange(yesterdayRight, gripRightToday) : 0;

  const isEmpty = isAcwrEmpty && isSleepEmpty && isGripEmpty;

  return getComprehensiveStatus(
    latestAcwr,
    latestSleep,
    leftChange,
    rightChange,
    isEmpty,
    isAcwrSufficientData,
    isGripEmpty,
    dailyLeftChange,
    dailyRightChange,
    latestSleepStart,
    latestSleepEnd,
    player?.position || player?.playerPosition || ''
  );
};

export default function ComprehensiveStatusDashboard({
  acwr,
  sleep,
  sleepStart = '',
  sleepEnd = '',
  gripLeft,
  gripRight,
  dailyGripLeft = 0,
  dailyGripRight = 0,
  isEmpty = false,
  isAcwrSufficient = true,
  isGripEmpty: isGripEmptyProp,
  position = ''
}: ComprehensiveStatusDashboardProps) {
  const [showHelpModal, setShowHelpModal] = React.useState(false);
  const isGripEmpty = isGripEmptyProp !== undefined ? isGripEmptyProp : (gripLeft === 0 && gripRight === 0 && dailyGripLeft === 0 && dailyGripRight === 0);
  const normalizedSleep = sleep && Number(sleep) > 0 ? Number(sleep) : 0;
  const { isLateBedtime } = normalizedSleep > 0 ? evaluateBedtime(sleepStart) : { isLateBedtime: false };
  const status = getComprehensiveStatus(
    acwr,
    normalizedSleep,
    gripLeft,
    gripRight,
    isEmpty,
    isAcwrSufficient,
    isGripEmpty,
    dailyGripLeft,
    dailyGripRight,
    sleepStart,
    sleepEnd,
    position
  );
  const { badgeColor, badgeText, borderColor, icon, briefing } = status;
  
  const asymmetry = !isEmpty && !isGripEmpty && Math.abs(gripLeft - gripRight) >= 15;

  const getStatusItem = (type: 'load' | 'recovery' | 'nerve') => {
    if (isEmpty) {
      const labels = { load: '부하 (ACWR)', recovery: '회복 (수면)', nerve: '신경계 (악력)' };
      return { label: labels[type], status: '측정 안됨', color: 'text-gray-500', icon: 'info' };
    }
    if (type === 'load') {
      if (!isAcwrSufficient || acwr === 0) return { label: '부하 (ACWR)', status: '기준 부하량 분석 중', color: 'text-gray-400', icon: 'analytics' };
      if (acwr >= 1.5) return { label: '부하 (ACWR)', status: '위험', color: 'text-red-500', icon: 'warning' };
      if (acwr >= 1.3) return { label: '부하 (ACWR)', status: '주의', color: 'text-yellow-500', icon: 'warning_amber' };
      return { label: '부하 (ACWR)', status: '정상', color: 'text-[#4ade80]', icon: 'check_circle' };
    }
    if (type === 'recovery') {
      if (!normalizedSleep || normalizedSleep <= 0) return { label: '회복 (수면)', status: '측정 안됨', color: 'text-gray-500', icon: 'info' };
      if (normalizedSleep < 6.0) return { label: '회복 (수면)', status: '위험', color: 'text-red-500', icon: 'warning' };
      if (normalizedSleep < 7.0 || isLateBedtime) return { label: '회복 (수면)', status: '주의', color: 'text-yellow-500', icon: 'warning_amber' };
      return { label: '회복 (수면)', status: '정상', color: 'text-[#4ade80]', icon: 'check_circle' };
    }
    if (type === 'nerve') {
      if (isGripEmpty) return { label: '신경계 (악력)', status: '측정 안됨', color: 'text-gray-500', icon: 'info' };
      const minGrip = Math.min(gripLeft, gripRight);
      const minDailyGrip = Math.min(dailyGripLeft, dailyGripRight);
      if (minGrip <= -10.0) return { label: '신경계 (악력)', status: '위험', color: 'text-red-500', icon: 'warning' };
      if (minGrip < -5.0 || minDailyGrip <= -8.0) return { label: '신경계 (악력)', status: '주의', color: 'text-yellow-500', icon: 'warning_amber' };
      return { label: '신경계 (악력)', status: '정상', color: 'text-[#4ade80]', icon: 'check_circle' };
    }
    return { label: '', status: '', color: '', icon: '' };
  };

  const loadStatus = getStatusItem('load');
  const recoveryStatus = getStatusItem('recovery');
  const nerveStatus = getStatusItem('nerve');

  return (
    <div className={`card-chart shadow-lg relative overflow-hidden ${borderColor}`} style={{ marginBottom: '12px' }}>
      {/* Asymmetry Banner */}
      {asymmetry && (
        <div className="bg-red-600 text-white text-sm font-bold p-3 flex items-center justify-center gap-2 mx-[-16px] mt-[-16px] mb-5">
          <span className="material-icons-round">notification_important</span>
          <span>🚨 좌우 악력 불균형(15%p이상) 심화! 국소 부위(어깨/옆구리) 구조적 손상 의심 - 메디컬 크로스체크 요망</span>
        </div>
      )}

      <div className="flex flex-col gap-5">
        {/* Top: Square Badge & Briefing */}
        <div className="flex flex-col gap-[5px]">
          <div className={`flex flex-col items-center justify-center w-full py-6 rounded-lg border-2 ${borderColor} ${badgeColor} shadow-lg`}>
            <span className="material-icons-round text-4xl mb-2">{icon}</span>
            <span className="text-xl font-black">{badgeText}</span>
          </div>
          <div className="mt-2">
            <div className="flex items-center justify-center gap-1.5 mb-2">
              <h4 className="text-white font-bold text-sm text-center">종합 피로도 및 컨디션 분석</h4>
              <button
                type="button"
                onClick={() => setShowHelpModal(true)}
                className="w-4 h-4 rounded-full bg-yellow-500/20 hover:bg-yellow-500/35 text-yellow-400 hover:text-yellow-300 border border-yellow-500/40 flex items-center justify-center transition-all text-[11px] font-extrabold shrink-0 cursor-pointer shadow-sm"
                title="종합 피로도 및 컨디션 분석 설명"
              >
                !
              </button>
            </div>
            <p className="text-gray-300 leading-relaxed text-[13px] bg-black/20 p-3.5 rounded-lg border border-white/5">
              {briefing}
            </p>
          </div>
        </div>

        {/* Middle: 3-Split Card */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="bg-black/30 border border-white/5 rounded-lg p-2 sm:p-4 flex flex-col items-center justify-center gap-1 sm:gap-2">
            <span className="text-[13px] text-gray-400 font-medium text-center">{loadStatus.label}</span>
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className={`material-icons-round text-[14px] sm:text-[18px] ${loadStatus.color}`}>{loadStatus.icon}</span>
              <span className={`text-[13px] font-bold ${loadStatus.color}`}>{loadStatus.status}</span>
            </div>
          </div>
          <div className="bg-black/30 border border-white/5 rounded-lg p-2 sm:p-4 flex flex-col items-center justify-center gap-1 sm:gap-2">
            <span className="text-[13px] text-gray-400 font-medium text-center">{recoveryStatus.label}</span>
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className={`material-icons-round text-[14px] sm:text-[18px] ${recoveryStatus.color}`}>{recoveryStatus.icon}</span>
              <span className={`text-[13px] font-bold ${recoveryStatus.color}`}>{recoveryStatus.status}</span>
            </div>
          </div>
          <div className="bg-black/30 border border-white/5 rounded-lg p-2 sm:p-4 flex flex-col items-center justify-center gap-1 sm:gap-2">
            <span className="text-[13px] text-gray-400 font-medium text-center">{nerveStatus.label}</span>
            <div className="flex items-center gap-1 sm:gap-1.5">
              <span className={`material-icons-round text-[14px] sm:text-[18px] ${nerveStatus.color}`}>{nerveStatus.icon}</span>
              <span className={`text-[13px] font-bold ${nerveStatus.color}`}>{nerveStatus.status}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Explanation Modal */}
      {showHelpModal && (
        <div 
          className="fixed inset-0 z-[1200] overflow-y-auto bg-black/60 backdrop-blur-sm p-4 flex justify-center items-center"
          onClick={() => setShowHelpModal(false)}
        >
          <div 
            className="card-chart bg-[var(--card-bg)] w-full max-w-lg rounded-[24px] shadow-[0_8px_32px_rgba(0,0,0,0.25)] overflow-hidden border border-[var(--card-border)] flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-[rgba(255,255,255,0.05)] flex justify-between items-center shrink-0">
              <h4 className="text-[15px] font-bold text-white flex items-center gap-2">
                <span className="material-icons-round text-[var(--primary-color)] text-lg">info</span>
                최종 컨디션 상태 판별 기준
              </h4>
              <span
                onClick={() => setShowHelpModal(false)}
                className="material-icons-round text-gray-400 hover:text-white cursor-pointer transition-colors"
              >
                close
              </span>
            </div>

            <div className="p-6 overflow-y-auto space-y-5 text-sm text-gray-200 leading-relaxed text-left">
              <div className="space-y-3">
                <h4 className="font-bold text-white text-sm">컨디션 상태별 판별 조건</h4>

                <div className="space-y-1">
                  <div className="font-bold text-red-400 text-xs sm:text-sm flex items-center gap-1.5">
                    <span>🔴</span> 치명적 위험 (Red)
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed pl-5">
                    - ACWR 부하 및 악력(신경계) 지표가 모두 &apos;위험&apos; 상태일 때
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-orange-400 text-xs sm:text-sm flex items-center gap-1.5">
                    <span>🟠</span> 경고 (Orange)
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed pl-5">
                    - 수면 상태와 무관하게 ACWR 또는 악력 중 단 하나만 &apos;위험&apos; 상태일 때 (예: 수면이 정상이어도 악력만 위험이면 &apos;경고&apos;)
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-yellow-400 text-xs sm:text-sm flex items-center gap-1.5">
                    <span>🟡</span> 주의 (Yellow)
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed pl-5">
                    - 핵심 지표(ACWR/악력)에 위험은 없으나 1개 이상 지표가 &apos;주의&apos;(악력의 경우 평균 대비 -5% ~ -10% 하락 또는 어제 대비 -8% 이상 급락 (일일 급성 피로))이거나, <strong className="text-yellow-300 font-semibold">오직 수면만 &apos;위험&apos;</strong>일 때
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-gray-400 text-xs sm:text-sm flex items-center gap-1.5">
                    <span>⚪</span> 기준 부하량 분석 중 (Gray)
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed pl-5">
                    - ACWR 누적 기간이 21일 미만이고 수면 및 악력이 정상일 때 (단, 수면/악력에 위험·주의가 발생하면 해당 상태를 우선 반영)
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="font-bold text-green-400 text-xs sm:text-sm flex items-center gap-1.5">
                    <span>🟢</span> 최적 (Green)
                  </div>
                  <p className="text-xs text-gray-300 leading-relaxed pl-5">
                    - 모든 지표가 &apos;정상&apos; 범위에 도달했을 때
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

