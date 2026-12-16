import type {SignalMarker} from "../../lib/chart/types.ts";
import type {RecommendGrade, RecommendType} from "../../type/RecommendType.ts";
import {parseChartTime} from "./chartCandles.ts";

// 추천 등급을 차트의 글자 표시로 바꾼다. 등급을 산출한 날(T)의 일봉 캔들에 찍는다.

const GRADE_LABELS: Record<RecommendType, string> = {
    STRONG_BUY: '강매수', BUY: '매수', HOLD: '중립', SELL: '매도', STRONG_SELL: '강매도',
};
const GRADE_SIDES: Record<RecommendType, SignalMarker['side']> = {
    STRONG_BUY: 'buy', BUY: 'buy', HOLD: 'neutral', SELL: 'sell', STRONG_SELL: 'sell',
};

/**
 * 추천 등급 이력을 일봉 캔들의 글자 표시로 바꾼다. 매수 쪽은 캔들 아래, 매도 쪽은 캔들 위, 중립은 캔들 아래에 적는다.
 * 모르는 등급과 날짜를 읽을 수 없는 것은 뺀다. 차트에 그날 캔들이 없으면 차트가 그리지 않는다.
 */
export const gradeMarkersOf = (grades: RecommendGrade[]): SignalMarker[] => grades.flatMap(({date, type}) => {
    const label = GRADE_LABELS[type];
    const time = parseChartTime(date);
    if (!label || !Number.isFinite(time)) return [];
    return [{time, side: GRADE_SIDES[type], text: label, lines: [`추천 등급 ${label}`]}];
});
