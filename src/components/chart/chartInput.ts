// 차트 창들의 입력 칸 규칙: "날짜로 이동" 창, 수평선 가격 칸, 좌표 입력 창이 같이 쓴다.
import type {Drawing} from "../../lib/chart/types.ts";

const pad2 = (value: number) => String(value).padStart(2, '0');

// 날짜·시각 칸의 값 형식 (브라우저 시간대 기준. 차트의 시간축 글자와 같다)
export const dateValue = (time: number) => {
    const date = new Date(time);
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
};
export const timeValue = (time: number) => {
    const date = new Date(time);
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

/**
 * 입력한 날짜(와 시각)의 시작(edge: 'start') 또는 끝('end') 시각. 날짜가 비었거나 잘못되었으면 null.
 * 시각 칸이 비었으면 그날의 처음·끝으로 본다.
 * 끝 시각은 그 날짜·분을 담은 캔들을 찾는 데 쓴다(일봉 캔들의 시각이 자정이 아닐 수 있고, 주·월봉은 기간의 첫날이다).
 */
export const timeOf = (date: string, time: string, withTime: boolean, edge: 'start' | 'end'): number | null => {
    const [year, month, day] = date.split('-').map(Number);
    if (!year || !month || !day) return null;
    const end = edge === 'end';
    const [hour, minute] = withTime && time ? time.split(':').map(Number) : end ? [23, 59] : [0, 0];
    const result = new Date(0);
    // new Date(연, …) 는 0~99년을 1900년대로 바꾸므로 setFullYear 로 그대로 넣는다
    result.setFullYear(year, month - 1, day);
    result.setHours(hour, minute, end ? 59 : 0, end ? 999 : 0);
    return result.getTime();
};

const PRICE_PATTERN = /^\d+(\.\d+)?$/;   // 가격 입력으로 받는 글자 (쉼표를 뺀 뒤). 1e3·0x10 같은 표기는 받지 않는다

/** 가격 칸의 글자를 가격으로 읽는다. 쉼표는 무시하고, 숫자가 아니거나 0 이하이면 null */
export const parsePriceInput = (text: string): number | null => {
    const plain = text.replace(/,/g, '').trim();
    if (!PRICE_PATTERN.test(plain)) return null;
    const price = Number(plain);
    return price > 0 ? price : null;
};

/** 좌표 입력 창에 보일 점 하나: 이름, 지금 놓인 자리의 시각, 가격(수직선은 없음) */
export interface CoordinatePoint {
    label: string,
    time: number,
    price: number | null,
}

/** 좌표 입력 창에서 점 하나에 바꾼 것. 칸의 글자를 고치지 않았으면 null(그대로 둔다) */
export interface CoordinateChange {
    time: number | null,
    price: number | null,
}

/**
 * 도형의 점들을 좌표 입력 창에 보일 순서로. 수평선은 꾸미기 패널의 가격 칸을 쓰므로 빈 목록이다.
 * spotTime 은 점이 지금 놓인 자리의 시각이다(엔진의 timeOfSpot. 셀 수 없으면 저장된 시각).
 */
export const coordinatePointsOf = (
    drawing: Drawing, spotTime: (spot: { time: number, offset?: number | null }) => number,
): CoordinatePoint[] => {
    const point = (label: string, anchor: { time: number, offset?: number | null, price: number }): CoordinatePoint => ({
        label, time: spotTime(anchor), price: anchor.price,
    });
    switch (drawing.type) {
        case 'horizontal':
            return [];
        case 'vertical':
            return [{label: '날짜', time: spotTime(drawing), price: null}];
        case 'text':
            return [point('위치', drawing.from)];
        case 'channel':
            return [point('시작점', drawing.from), point('끝점', drawing.to), point('평행선의 점', drawing.third)];
        default:
            return [point('시작점', drawing.from), point('끝점', drawing.to)];
    }
};
