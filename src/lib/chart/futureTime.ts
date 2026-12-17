import {Candle, CandleInterval, TimeUnit} from "./types.ts";

// 마지막 캔들 뒤(미래 구간)의 칸이 어느 시각인지 어림한다. 십자선·수직선의 시각 라벨과, 미래 구간에 그린 점의 자리 찾기에 쓴다.
// 시장 정보를 따로 받지 않고 받아 둔 캔들에서 읽어 낸다.
// - 주말에 캔들이 있었으면 주말에도 열리는 시장(코인), 없었으면 주말을 건너뛴다.
// - 분봉은 지난 며칠 동안 캔들이 있었던 시각으로 하루의 칸 시각표를 만들고(장 시작·끝, 동시호가처럼 쉬는 시간),
//   장이 끝나면 다음 날 장 시작으로 넘어간다. 칸 간격은 받은 분봉 단위를 쓴다.
// 공휴일은 알 수 없어 평일로 본다.

const SAMPLE_SIZE = 400;        // 규칙을 읽어 낼 최근 캔들 수
const MINUTE_SAMPLE_SIZE = 2000;    // 분봉은 이틀 이상이 들어가야 장 시작을 읽을 수 있어 더 많이 본다 (1분봉 코인도 하루가 넘는 수)
const MULTI_DAY_GAP_MS = 3 * 24 * 60 * 60 * 1000;   // 캔들 간격이 이보다 길면 주봉
const DAY_MINUTES = 24 * 60;
const MINUTE_MS = 60_000;
// 분봉에서 지난 며칠 내내 캔들이 없던 시간이 이보다 길면 장이 쉬는 시간으로 보고 미래 칸을 두지 않는다 (분).
// 국내 마감 동시호가(15:20~15:30)는 넘고, 거래가 드문 종목에서 몇 분씩 빠진 칸은 채우는 길이
const MIN_BREAK_MINUTES = 5;
// 미래 구간에서 한 칸씩 시각을 구하는 칸 수의 상한. 캔들이 바뀔 때마다 다시 구하므로 크게 잡지 않는다.
// 이보다 먼 칸은 분봉이면 하루 시각표로 하루씩 건너뛰어 정확히 구하고(분봉에서 몇 달 뒤 날짜를 볼 때 등),
// 그 밖의 주기(일봉 기준 약 20년 너머)는 마지막 몇 칸의 평균 간격으로 늘려 계산한다
const MAX_FUTURE_STEPS = 5_000;
const AVERAGE_SPAN_STEPS = 1_000;   // 상한 너머를 늘릴 때 평균 간격을 잴 칸 수 (장이 쉬는 시간이 고르게 섞이도록 넉넉히)

/** 마지막 캔들 뒤의 칸과 시각 사이의 변환. 캔들이 2개보다 적어 어림할 수 없으면 둘 다 null */
export interface FutureTimeline {
    /** 마지막 캔들에서 steps 칸 뒤(1 이상)의 캔들 시각 */
    timeAt: (steps: number) => number | null,
    /**
     * 시각 time 이 마지막 캔들에서 몇 칸 뒤인지. 그 시각을 담은 칸(시작 시각이 time 이하인 마지막 칸)이고,
     * 그 칸이 다른 날이면 같은 날의 첫 칸(장이 쉬는 0시 등을 다음 장 시작에 둔다). 첫 칸보다 앞이면 0(마지막 캔들).
     * timeAt 과 서로 반대라, timeAt 으로 구한 시각은 같은 칸으로 돌아온다
     */
    stepsAt: (time: number) => number | null,
}

const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();
const isWeekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6;
const dayKey = (date: Date) => date.getFullYear() * 10_000 + date.getMonth() * 100 + date.getDate();

/** 캔들 간격의 중간값 (ms) */
const medianGap = (candles: Candle[]): number => {
    const gaps = candles.slice(1).map((candle, order) => candle.time - candles[order].time).sort((a, b) => a - b);
    return gaps[Math.floor(gaps.length / 2)];
};

/** date 다음 날(주말에 쉬는 시장이면 다음 평일)의 0시 */
const nextTradingDay = (date: Date, weekendOpen: boolean): Date => {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    while (!weekendOpen && isWeekend(next)) next.setDate(next.getDate() + 1);
    return next;
};

/** 한 칸의 시각에서 다음 칸의 시각을 구하는 함수 */
type Step = (date: Date) => Date;

/** 분봉의 하루 칸 시각표. 날마다 같은 칸이 되풀이되므로 상한 너머도 하루씩 건너뛰어 정확히 구한다 */
interface DayPlan {
    slots: number[],        // 하루 중 칸이 시작하는 시각 (몇 분째), 오름차순
    weekendOpen: boolean,
}

interface Schedule {
    step: Step,
    plan: DayPlan | null,   // 분봉만. 나머지는 상한 너머를 평균 간격으로 늘린다
}

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * candles 로 미래 구간의 칸과 시각 사이 변환을 만든다. 구한 시각은 모아 두고 다시 쓴다.
 * 캔들의 시각 구성(개수·마지막 시각·주기)이 바뀌면 다시 만든다
 */
export const createFutureTimeline = (
    candles: Candle[], timeUnit: TimeUnit, interval: CandleInterval | null,
): FutureTimeline => {
    if (candles.length < 2) return {timeAt: () => null, stepsAt: () => null};
    const {step, plan} = stepOf(candles, timeUnit, interval?.unit === 'minute' ? interval.count : null);
    const times: number[] = [];     // times[n] = 마지막 캔들에서 n+1 칸 뒤의 시각
    const lastTime = candles[candles.length - 1].time;
    let date = new Date(lastTime);
    const extendTo = (count: number) => {
        while (times.length < Math.min(count, MAX_FUTURE_STEPS)) {
            date = step(date);
            times.push(date.getTime());
        }
    };
    // 상한 너머의 한 칸 길이: 상한 앞 칸들의 평균 간격
    const averageGap = () => {
        extendTo(MAX_FUTURE_STEPS);
        const from = times[MAX_FUTURE_STEPS - 1 - AVERAGE_SPAN_STEPS];
        return (times[MAX_FUTURE_STEPS - 1] - from) / AVERAGE_SPAN_STEPS;
    };
    // 분봉의 상한 너머: 상한 칸이 하루 시각표의 몇 번째 칸인지(한 번 구해 두고 다시 쓴다). 시각표 밖이면 평균 간격으로 늘린다.
    // 서머타임이 있는 시간대에서 없는 시각(봄 02시대)이 끼면 그날의 칸 수가 하루 시각표와 달라 상한 너머가 몇 칸 어긋날 수 있다
    let far: { day: Date, slot: number } | null | undefined;
    const farFrom = () => {
        if (far !== undefined) return far;
        if (!plan) return far = null;
        extendTo(MAX_FUTURE_STEPS);
        const last = new Date(times[MAX_FUTURE_STEPS - 1]);
        const slot = plan.slots.indexOf(minuteOfDay(last));
        return far = slot < 0 ? null : {day: startOfDay(last), slot};
    };
    return {
        timeAt: steps => {
            if (steps < 1) return null;
            if (steps > MAX_FUTURE_STEPS) {
                const from = farFrom();
                if (plan && from) return farTimeAt(plan, from.day, from.slot + steps - MAX_FUTURE_STEPS);
                return Math.round(times[MAX_FUTURE_STEPS - 1] + (steps - MAX_FUTURE_STEPS) * averageGap());
            }
            extendTo(steps);
            return times[steps - 1];
        },
        stepsAt: time => {
            // time 보다 늦은 칸이 나올 때까지 늘린다.
            while (times.length < MAX_FUTURE_STEPS && (times.length === 0 || times[times.length - 1] <= time)) {
                extendTo(times.length + 1);
            }
            if (times.length === MAX_FUTURE_STEPS && time >= times[MAX_FUTURE_STEPS - 1]) {
                const from = farFrom();
                if (plan && from) return MAX_FUTURE_STEPS + farStepsAt(plan, from.day, from.slot, time);
                return MAX_FUTURE_STEPS + Math.floor((time - times[MAX_FUTURE_STEPS - 1]) / averageGap() + 1e-9);
            }
            // 시작 시각이 time 이하인 칸의 수
            let low = 0;
            let high = times.length;
            while (low < high) {
                const middle = (low + high) >> 1;
                if (times[middle] <= time) low = middle + 1;
                else high = middle;
            }
            // 그 칸이 다른 날이고 다음 칸이 time 과 같은 날이면 다음 칸으로 한다. 일봉에서 그은 월요일 0시 선이 분봉에서
            // 금요일 마지막 캔들이 아니라 월요일 첫 캔들에 놓이게 한다.
            const before = low === 0 ? lastTime : times[low - 1];
            const sameDay = (other: number) => dayKey(new Date(other)) === dayKey(new Date(time));
            if (low < times.length && !sameDay(before) && sameDay(times[low])) return low + 1;
            return low;
        },
    };
};

/** 거래일 day 에서 count 거래일 뒤의 0시. 한 주(7일)에는 거래일이 늘 같은 수라 주 단위로 먼저 건너뛴다 */
const addTradingDays = (day: Date, count: number, weekendOpen: boolean): Date => {
    const perWeek = weekendOpen ? 7 : 5;
    const weeks = Math.floor(count / perWeek);
    let result = new Date(day.getFullYear(), day.getMonth(), day.getDate() + weeks * 7);
    for (let rest = count - weeks * perWeek; rest > 0; rest--) result = nextTradingDay(result, weekendOpen);
    return result;
};

/** 거래일 day 뒤로 target 날(0시)까지 거래일이 몇 날인지와, target 이하의 마지막 거래일 */
const tradingDaysUntil = (day: Date, target: Date, weekendOpen: boolean): { count: number, last: Date } => {
    const perWeek = weekendOpen ? 7 : 5;
    const weeks = Math.max(0, Math.floor(Math.round((target.getTime() - day.getTime()) / (DAY_MINUTES * MINUTE_MS)) / 7) - 1);
    let last = new Date(day.getFullYear(), day.getMonth(), day.getDate() + weeks * 7);
    let count = weeks * perWeek;
    for (let next = nextTradingDay(last, weekendOpen); next.getTime() <= target.getTime(); next = nextTradingDay(next, weekendOpen)) {
        last = next;
        count++;
    }
    return {count, last};
};

/** 분봉 상한 너머의 칸 시각: day 의 시각표 첫 칸에서 position 칸 뒤 */
const farTimeAt = (plan: DayPlan, day: Date, position: number): number => {
    const size = plan.slots.length;
    const date = addTradingDays(day, Math.floor(position / size), plan.weekendOpen);
    const slot = plan.slots[position % size];
    return new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(slot / 60), slot % 60).getTime();
};

/**
 * 분봉 상한 너머에서 time 이 day 의 slot 번째 칸(상한 칸)보다 몇 칸 뒤인지. stepsAt 과 같은 규칙으로,
 * 그 시각을 담은 칸이고 장 시작 전 시각은 그날 첫 칸, 거래일이 아닌 날은 그 전 거래일의 마지막 칸이다
 */
const farStepsAt = (plan: DayPlan, day: Date, slot: number, time: number): number => {
    const size = plan.slots.length;
    const target = new Date(time);
    const {count, last} = tradingDaysUntil(day, startOfDay(target), plan.weekendOpen);
    const minute = minuteOfDay(target);
    let slotsUpTo = size;
    if (last.getTime() === startOfDay(target).getTime()) {
        // 시작 시각이 minute 이하인 칸의 수 (이진 탐색)
        let low = 0;
        let high = size;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (plan.slots[middle] <= minute) low = middle + 1;
            else high = middle;
        }
        slotsUpTo = low;
    }
    return count * size + Math.max(slotsUpTo, 1) - 1 - slot;
};

const stepOf = (candles: Candle[], timeUnit: TimeUnit, minutes: number | null): Schedule => {
    const recent = candles.slice(-SAMPLE_SIZE);
    switch (timeUnit) {
        case 'year':
            return {step: date => new Date(date.getFullYear() + 1, 0, 1), plan: null};
        case 'month':
            return {step: date => new Date(date.getFullYear(), date.getMonth() + 1, 1), plan: null};
        case 'day': {
            if (medianGap(recent) > MULTI_DAY_GAP_MS) {
                // 주봉: 한 주씩
                return {step: date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7), plan: null};
            }
            const weekendOpen = recent.some(candle => isWeekend(new Date(candle.time)));
            return {step: date => nextTradingDay(date, weekendOpen), plan: null};
        }
        case 'minute':
            return minuteStep(candles.slice(-MINUTE_SAMPLE_SIZE), minutes);
    }
};

/**
 * 분봉: 하루의 칸 시각표(장 시간표)를 받아 둔 캔들에서 읽어 내고, 그 시각표를 따라 나아간다.
 * 장 마지막 칸 뒤면 다음 거래일의 첫 칸으로 넘어간다.
 * minutes: 분봉 단위. null 이면 캔들 간격의 중간값으로 어림한다.
 */
const minuteStep = (recent: Candle[], minutes: number | null): Schedule => {
    const step = minutes ?? Math.max(1, Math.round(medianGap(recent) / MINUTE_MS));
    const last = new Date(recent[recent.length - 1].time);

    // 캔들이 있었던 시각(하루 중 몇 분째)을 모든 날에서 모은다. 최근 캔들만 보므로 맨 앞 날은 중간부터, 마지막 날은
    // 지금까지만 있을 수 있는데, 둘을 합치면 서로 빈 곳을 채운다(장중의 어제+오늘, 하루가 넘는 1분봉 코인).
    // 날마다 캔들이 없는 시간(동시호가)은 어느 날에도 없으므로 그대로 빈다.
    const firstDay = dayKey(new Date(recent[0].time));
    const singleDay = dayKey(last) === firstDay;
    const seen = new Set<number>();
    // 날마다 첫 캔들과 마지막 캔들의 시각. 빈 곳을 앞뒤로 감싼 날이 있어야 쉬는 시간으로 본다
    const daySpans = new Map<number, { first: number, last: number }>();
    recent.forEach(candle => {
        const date = new Date(candle.time);
        const minute = minuteOfDay(date);
        seen.add(minute);
        const span = daySpans.get(dayKey(date));
        if (span) span.last = minute;
        else daySpans.set(dayKey(date), {first: minute, last: minute});
    });
    const observed = [...seen].sort((a, b) => a - b);
    const open = observed[0];
    const close = observed[observed.length - 1];
    // 하루 내내 열리는 시장(0시부터 자정 직전까지 캔들이 있음)은 주말에도 연다. 분봉은 며칠치만 보므로 주말 캔들이
    // 받아 둔 범위에 없을 수 있어(평일 저녁의 1분봉 코인) 캔들로만 판단하지 않는다.
    const allDay = open === 0 && close >= DAY_MINUTES - step;
    const weekendOpen = allDay || recent.some(candle => isWeekend(new Date(candle.time)));

    // 하루치뿐이면 마지막 캔들이 장 끝인지 알 수 없어(장중일 수 있음) 시각표 없이 캔들 간격씩 나아가고,
    // 날짜가 바뀔 때만 다음 날 장 시작으로 넘어간다.
    if (singleDay) {
        // 다음 날부터는 장 시작에서 캔들 간격씩 자정 전까지가 하루의 칸이다
        const daySlots: number[] = [];
        for (let slot = open; slot < DAY_MINUTES; slot += step) daySlots.push(slot);
        return {
            step: date => {
                const next = new Date(date.getTime() + step * MINUTE_MS);
                if (dayKey(next) === dayKey(date)) return next;
                const day = nextTradingDay(date, weekendOpen);
                return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(open / 60), open % 60);
            },
            plan: {slots: daySlots, weekendOpen},
        };
    }

    // 시각표: 캔들이 있었던 시각 사이의 빈 곳 중 긴 것(국내 마감 동시호가 15:20~15:30 처럼 날마다 캔들이 없는 시간)은
    // 장이 쉬는 시간으로 보고 칸을 두지 않는다. 짧은 빈 곳(거래가 드물어 빠진 칸)과, 앞뒤를 감싼 날이 없어 받아 둔
    // 범위 밖이었을 뿐인 빈 곳(어제 오후+오늘 오전만 받은 경우의 점심 무렵)은 캔들 간격으로 채운다.
    // 하루 내내 열리는 시장은 빈 곳을 모두 채운다.
    const spans = [...daySpans.values()];
    const isBreak = (from: number, to: number) => to - from - step >= MIN_BREAK_MINUTES
        && spans.some(span => span.first <= from && span.last >= to);
    const slots: number[] = [];
    observed.forEach(minute => {
        const previous = slots[slots.length - 1];
        if (previous !== undefined && (allDay || !isBreak(previous, minute))) {
            for (let fill = previous + step; fill < minute; fill += step) slots.push(fill);
        }
        slots.push(minute);
    });
    if (allDay) {
        for (let fill = close + step; fill < DAY_MINUTES; fill += step) slots.push(fill);
    }

    const nextSlot: Step = date => {
        // 같은 날 시각표에서 다음 칸, 없으면 다음 거래일의 첫 칸
        // 칸 시각보다 늦은 첫 칸을 이진 탐색으로 찾는다 (하루 칸이 많은 1분봉 코인에서 먼 미래까지 구할 때)
        const minute = minuteOfDay(date);
        let low = 0;
        let high = slots.length;
        while (low < high) {
            const middle = (low + high) >> 1;
            if (slots[middle] <= minute) low = middle + 1;
            else high = middle;
        }
        const next = slots[low];
        if (next !== undefined) {
            return new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(next / 60), next % 60);
        }
        const day = nextTradingDay(date, weekendOpen);
        return new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(slots[0] / 60), slots[0] % 60);
    };
    return {step: nextSlot, plan: {slots, weekendOpen}};
};
