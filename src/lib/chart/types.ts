/** 캔들 한 개. 가로축은 time 이 아니라 배열 순번으로 배치한다(휴장일·장 사이 공백 없음). */
export interface Candle {
    time: number,   // epoch ms. 눈금 라벨 표시에만 사용
    open: number,
    high: number,
    low: number,
    close: number,
    volume: number,
}

/** 날짜 눈금 표기 단위. minute=HH:mm, day=YYYY.MM.DD, month=YYYY.MM, year=YYYY */
export type TimeUnit = 'minute' | 'day' | 'month' | 'year';

/** 특정 가격에 긋는 가로선 (목표가 등) */
export interface PriceLine {
    price: number,
    title: string,                      // 선 왼쪽에 적는 이름
    tone: 'up' | 'down' | 'neutral',    // 색: 상승색 / 하락색 / 글자색
    // 주면 선을 위아래로 끌어 옮길 수 있다. 끌어 놓으면 엔진이 onPriceLineMove 로 이 값과 새 가격을 알린다
    id?: string,
}

/**
 * 내 매매 표시. 캔들 하나에 매수·매도를 각각 하나씩만 그린다(같은 캔들의 여러 체결은 넘기는 쪽에서 합친다).
 * 매수는 캔들 아래, 매도는 캔들 위에 세모로 그리고, 십자선이 그 캔들에 오면 lines 를 적는다.
 */
export interface TradeMarker {
    time: number,           // 표시할 캔들의 time. 그 시각의 캔들이 없으면 그리지 않는다
    side: 'buy' | 'sell',
    lines: string[],        // 십자선이 그 캔들에 왔을 때 적는 줄
}

/**
 * 캔들 위·아래에 적는 짧은 글자 표시(추천 등급 등).
 * buy 는 캔들 아래에 상승색, sell 은 캔들 위에 하락색, neutral 은 캔들 아래에 글자색으로 적는다.
 * 같은 쪽에 내 매매 화살표가 있으면 화살표 바깥에 적는다.
 */
export interface SignalMarker {
    time: number,           // 표시할 캔들의 time. 그 시각의 캔들이 없으면 그리지 않는다
    side: 'buy' | 'sell' | 'neutral',
    text: string,           // 캔들 옆에 적는 글자
    lines: string[],        // 십자선이 그 캔들에 왔을 때 적는 줄
}

/**
 * 비교 종목 하나. 주 종목과 같은 주기의 캔들을 주면, 가격 영역에 등락률로 맞춘 선으로 겹쳐 그린다.
 * 비교 종목이 하나라도 있으면 가격축은 퍼센트 축이 된다.
 */
export interface Comparison {
    key: string,        // 종목 코드처럼 비교 종목을 가리는 값
    name: string,       // 값 표시에 적는 이름
    candles: Candle[],  // 오래된 순
    color: number,      // style.lineColors 안에서의 순번
}

/** 그린 도형이 붙는 자리. 화면 좌표가 아니라 캔들 시각과 가격에 고정된다. */
export interface Anchor {
    // 캔들 시각 (epoch ms). 마지막 캔들보다 오른쪽(미래 구간)에 놓은 점은 그 칸의 어림 시각이라, 주기를 바꿔도 같은 날에 놓인다
    time: number,
    price: number,
    // 예전 방식으로 저장된 미래 구간의 점: time 의 캔들에서 뒤로 몇 칸인지(주기를 바꾸면 어긋난다).
    // 새로 그리거나 옮긴 점에는 넣지 않는다. 어림할 수 없을 때(캔들이 2개 미만)만 이 방식으로 적는다
    offset?: number | null,
}

/** 도형의 꾸미기. 비워 두면 기본값(흰색 계열, 굵기 1, 실선) */
export interface DrawingStyle {
    color?: number | null,      // style.lineColors 안에서의 순번
    lineWidth?: number | null,  // 1~3. 글자 도형에서는 글자 크기의 단계
    dashed?: boolean | null,
}

/**
 * 자석: 도형의 점을 놓거나 고칠 때 그 칸 캔들의 시가·고가·저가·종가에 붙인다.
 * weak 는 가까울 때만, strong 은 거리와 상관없이 항상 붙는다.
 * Ctrl(Mac 은 ⌘)을 누르는 동안은 반대로 동작한다(꺼져 있으면 weak, 켜져 있으면 꺼짐).
 */
export type MagnetMode = 'off' | 'weak' | 'strong';

export const MAGNET_MODES: MagnetMode[] = ['off', 'weak', 'strong'];

/** 피보나치 되돌림에서 고를 수 있는 비율. 앞의 것들은 기본으로 켜져 있고, 뒤의 확장 비율(1 초과)은 꺼져 있다 */
export const FIBONACCI_DEFAULT_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
export const FIBONACCI_LEVEL_CHOICES = [...FIBONACCI_DEFAULT_LEVELS, 1.272, 1.618, 2.618];
// 직접 넣을 수 있는 비율의 범위와, 피보나치 하나에 켜 둘 수 있는 비율의 수 (백엔드 검증과 같은 값)
export const FIBONACCI_LEVEL_LIMIT = {min: 0, max: 10};
export const MAX_FIBONACCI_LEVELS = 20;

/** 한 종목에 그릴 수 있는 도형의 수 (백엔드 검증과 같은 값) */
export const MAX_DRAWINGS = 200;

/** 글자 도형의 최대 길이. 줄 바꿈을 포함한다 */
export const MAX_DRAWING_TEXT_LENGTH = 300;

/**
 * 글자를 입력받아 달라는 요청. 엔진은 캔버스만 그리므로 입력 칸은 바깥(React)에서 띄운다.
 * 새 글자면 id 가 null 이고, 입력이 끝나면 엔진의 addText 로 넘긴다. 고치는 것이면 id 가 그 도형이다.
 */
export interface TextRequest {
    id: string | null,
    text: string,       // 지금 적혀 있는 내용. 새 글자면 빈 문자열
    anchor: Anchor,     // 글자가 놓일 자리
    x: number,          // 입력 칸을 띄울 화면 위치 (차트 영역 기준, CSS px). 글자의 왼쪽 가운데
    y: number,
}

/** 차트를 우클릭했을 때 엔진이 알리는 것. 받는 쪽이 이 자리에 메뉴를 띄운다. */
export interface ContextMenuRequest {
    clientX: number,            // 메뉴를 띄울 화면 위치 (브라우저 창 기준, CSS px)
    clientY: number,
    drawingId: string | null,   // 도형 위를 눌렀으면 그 도형. 엔진이 그 도형을 선택해 둔다
    // 가격 영역 안을 눌렀으면 그 높이의 가격(캔들 가격의 자릿수로 맞춘 것)과 표기. 그 밖이면 null
    price: number | null,
    priceText: string | null,
    priceScaled: boolean,       // 가격축을 끌어 세로 배율을 바꿔 둔 상태인지 (resetPriceScale 로 되돌릴 수 있는지)
}

/** 도형의 상태. 비워 두면 풀려 있고 보이는 상태 */
export interface DrawingState {
    locked?: boolean | null,    // 잠금: 끌어 옮기거나 점을 고칠 수 없고 Delete 키로 지워지지 않는다. 꾸미기는 바꿀 수 있다
    hidden?: boolean | null,    // 숨김: 그리지 않고 잡히지도 않는다. 지운 것은 아니다
}

/** 사용자가 차트에 직접 그린 도형 */
export type Drawing = { id: string } & DrawingStyle & DrawingState & (
    | { type: 'trend', from: Anchor, to: Anchor }       // 추세선: 두 점을 잇는 선분
    | { type: 'ray', from: Anchor, to: Anchor }         // 반직선: from 에서 to 방향으로 끝없이
    | { type: 'rectangle', from: Anchor, to: Anchor }   // 사각형: 두 점이 대각선 모서리
    | { type: 'channel', from: Anchor, to: Anchor, third: Anchor }  // 평행 채널: from-to 선과, third 를 지나는 평행선
    // 피보나치 되돌림: from(1)에서 to(0)까지의 높이를 비율로 나눈 가로선들. levels 는 켜 둔 비율이고 비우면 기본 비율
    | { type: 'fibonacci', from: Anchor, to: Anchor, levels?: number[] | null }
    // 가격 범위 측정: from 에서 to 까지의 가격 차이·등락률·캔들 수를 적은 상자
    | { type: 'measure', from: Anchor, to: Anchor }
    | { type: 'text', from: Anchor, text: string }      // 글자. from 이 글자의 왼쪽 가운데
    | { type: 'horizontal', price: number }             // 수평선
    | { type: 'vertical', time: number, offset?: number | null }    // 수직선. offset 은 Anchor 의 것과 같다
);

export type DrawingTool = Drawing['type'];

/** 도구 목록에 보이는 순서 */
export const DRAWING_TOOLS: DrawingTool[] = [
    'trend', 'ray', 'horizontal', 'vertical', 'rectangle', 'channel', 'fibonacci', 'measure', 'text',
];

/**
 * 가격을 그리는 방식. 어느 것이든 거래량·지표·십자선·그리기는 똑같이 동작한다.
 * candle 캔들 / hollow 속 빈 캔들(색은 전 캔들 종가와 비교, 종가가 시가보다 높으면 몸통을 비움)
 * / bar 봉(세로선 + 왼쪽 시가·오른쪽 종가 눈금) / line 종가 선 / area 선 아래를 채움
 * / baseline 기준선(종가 선과 기준 가격 사이를 칠함. 위는 상승색, 아래는 하락색. 기준은 보이는 첫 캔들의 종가)
 * / heikinAshi 평균값으로 다시 만든 캔들(값 표시와 현재가 선은 실제 가격)
 */
export type ChartType = 'candle' | 'hollow' | 'bar' | 'line' | 'area' | 'baseline' | 'heikinAshi';

/** 차트 종류 목록에 보이는 순서 */
export const CHART_TYPES: ChartType[] = ['candle', 'hollow', 'bar', 'line', 'area', 'baseline', 'heikinAshi'];

/**
 * 보조지표. 그려지는 자리는 지표마다 정해져 있다(indicatorPanes.ts 의 INDICATORS):
 * 가격 영역에 겹침 / 거래량 영역에 겹침 / 차트 아래 별도 영역
 */
export type IndicatorType =
    | 'bollinger' | 'ichimoku' | 'ema' | 'vwap'     // 가격 영역
    | 'volumeAverage'                               // 거래량 영역
    | 'rsi' | 'macd' | 'stochastic' | 'obv' | 'atr' // 별도 영역
    | 'foreignFlow' | 'institutionFlow';            // 별도 영역. 캔들 말고 setInvestorFlows 로 받은 수급으로 그린다

/** 하루의 순매수 금액(원). 순매도면 음수 */
export interface InvestorFlow {
    time: number,       // 그날 0시 (epoch ms, 기기 현지 시각). 일봉 캔들의 time 과 같은 기준
    foreign: number,        // 외국인
    institution: number,    // 기관계
}

/** 수급 지표가 쓰는 일별 순매수 금액 */
export interface InvestorFlows {
    days: InvestorFlow[],   // 오래된 순
    complete: boolean,      // 더 받을 과거가 없는지. 가장 오래된 날이 든 주·달·해도 받은 날만으로 합을 적는다
}

/** 이동평균선·지표 선의 굵기 단계 (설정 창에서 고르는 값, 백엔드 검증과 같은 범위 안) */
export const SERIES_WIDTHS = [1, 2, 3];

/** 선 하나를 긋는 모양. 비운 항목은 굵기 1, 실선 */
export interface SeriesStroke {
    width?: number,     // SERIES_WIDTHS 중 하나
    dashed?: boolean,
}

/** 지표의 선 하나가 그려지는 모양: 색(style.lineColors 안에서의 순번) · 굵기 · 점선 */
export interface LineLook extends Required<SeriesStroke> {
    color: number,
}

/** 켜 둔 지표 하나와 그 설정값. params 의 순서와 뜻은 INDICATORS 의 params 를 따른다. 비우면 기본값 */
export interface IndicatorConfig {
    type: IndicatorType,
    // 이 지표를 가리키는 이름. 같은 종류를 둘 켤 때 서로를 구분하고, 영역 크기(PaneSizes·PaneResize)도 이 이름으로 주고받는다.
    // 비우면 type 을 쓴다
    key?: string,
    params?: number[],
    colors?: number[],  // 선마다의 색(style.lineColors 안에서의 순번). 순서와 뜻은 INDICATORS 의 colors 를 따른다. 비우면 기본 색
    widths?: number[],  // 선마다의 굵기. colors 와 같은 순서. 비우면 1
    dashes?: boolean[], // 선마다 점선인지. colors 와 같은 순서. 비우면 그 선의 기본 모양
}

/**
 * 세로로 쌓인 영역들의 크기. 비운 항목은 기본값을 쓴다.
 * 차트 전체 높이는 mainHeight + 별도 영역 지표들의 높이이고, 엔진을 담은 요소의 높이도 그와 같아야 한다.
 */
export interface PaneSizes {
    mainHeight?: number,    // 가격+거래량 영역의 높이(날짜축 포함, CSS px). 비우면 요소의 높이에서 지표 영역을 뺀 나머지
    volumeRatio?: number,   // 가격+거래량 높이 중 거래량 영역의 비율
    indicators?: Partial<Record<string, number>>,   // 별도 영역 지표의 영역 높이 (CSS px). 이름은 IndicatorConfig 의 key
}

/** 영역 사이의 경계를 끌어 바꾼 크기 하나. 값이 null 이면 기본 크기로 되돌린 것(경계를 더블클릭) */
export type PaneResize =
    | { target: 'volume', ratio: number | null }        // 가격과 거래량 사이: 거래량 영역의 비율
    | { target: 'main', height: number | null }         // 거래량 아래: 가격+거래량 영역의 높이
    | { target: 'indicator', key: string, height: number | null };  // 지표 영역 아래: 그 영역의 높이. key 는 IndicatorConfig 의 key

/** 캔들 한 개가 담는 기간. 실시간 체결이 어느 캔들에 들어갈지 정하는 데 쓴다. */
export type CandleInterval =
    | { unit: 'minute', count: number }     // count 분봉
    | { unit: 'day' | 'week' | 'month' | 'year' };

/** 실시간 체결 한 건 */
export interface Tick {
    time: number,       // epoch ms
    price: number,
    volume: number,     // 이 체결의 수량
}

/** 캔버스는 CSS 변수를 못 읽으므로, 테마에서 풀어낸 실제 색 문자열을 넘긴다. */
export interface ChartStyle {
    upColor: string,     // 상승 (종가 > 시가)
    downColor: string,   // 하락 (종가 < 시가)
    // 글자로 적을 때의 상승색·하락색. 어두운 배경에서 캔들 색이 글자로는 읽기 어려울 때 준다. 없으면 캔들 색을 쓴다
    upTextColor?: string,
    downTextColor?: string,
    textColor: string,   // 축 글자, 보합 캔들
    gridColor: string,   // 격자, 축 경계선
    backgroundColor: string,    // 십자선 라벨 글자, 값 표시 바탕
    lineColors: string[],       // 선 색. 이동평균선은 기간 순서대로, 지표는 정해진 순번의 색을 쓴다
    fontFamily: string,
}
