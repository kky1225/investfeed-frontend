import {ReactNode, useEffect, useMemo, useRef, useState} from "react";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import InputBase from "@mui/material/InputBase";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Tooltip from "@mui/material/Tooltip";
import SettingsIcon from "@mui/icons-material/Settings";
import SaveIcon from "@mui/icons-material/Save";
import FullscreenIcon from "@mui/icons-material/Fullscreen";
import FullscreenExitIcon from "@mui/icons-material/FullscreenExit";
import KeyboardDoubleArrowRightIcon from "@mui/icons-material/KeyboardDoubleArrowRight";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import LayersOutlinedIcon from "@mui/icons-material/LayersOutlined";
import ChartDateJumpDialog, {DateJumpInitial} from "./ChartDateJumpDialog.tsx";
import ChartDrawingListDialog from "./ChartDrawingListDialog.tsx";
import {earliestDrawingTime} from "../../lib/chart/drawingLayer.ts";
import ChartDrawingStylePanel from "./ChartDrawingStylePanel.tsx";
import ChartDrawingCoordinatesDialog from "./ChartDrawingCoordinatesDialog.tsx";
import {CoordinateChange, coordinatePointsOf} from "./chartInput.ts";
import {useChartDateJump} from "./useChartDateJump.ts";
import ChartSettingsDialog, {ChartIndicatorOption} from "./ChartSettingsDialog.tsx";
import {INDICATORS, IndicatorShape, resolveIndicator} from "../../lib/chart/indicatorPanes.ts";
import {chartColorVars, LINE_COLOR_VARS} from "./chartColors.ts";
import ChartDrawingToolbar from "./ChartDrawingToolbar.tsx";
import {ChartToolbarButton} from "./ChartToolbarControls.tsx";
import {useChartStorage} from "./useChartStorage.ts";
import {ChartComparisonSource, comparisonKey, MAX_COMPARISONS, useChartComparisons} from "./useChartComparisons.ts";
import {useColorScheme} from "@mui/material/styles";
import {
    CandleChartEngine, INDICATOR_HEIGHT_LIMIT, INDICATOR_PANE_HEIGHT, MAIN_HEIGHT_LIMIT, VOLUME_RATIO_LIMIT,
} from "../../lib/chart/CandleChart.ts";
import {
    Anchor, Candle, CandleInterval, CHART_TYPES, ChartType, ContextMenuRequest, Drawing, DrawingState, DrawingStyle,
    FIBONACCI_DEFAULT_LEVELS, DrawingTool, IndicatorConfig, IndicatorType, InvestorFlows,
    MAGNET_MODES, MagnetMode, MAX_DRAWING_TEXT_LENGTH, MAX_DRAWINGS, PaneResize, PriceLine, SeriesStroke, TextRequest, TimeUnit,
    SignalMarker, TradeMarker,
} from "../../lib/chart/types.ts";
import type {SessionDay} from "../../lib/chart/timeAxis.ts";
import type {ChartCrosshairLink} from "../../lib/chart/crosshairLink.ts";
import type {ChartViewLink} from "../../lib/chart/viewLink.ts";
import ChartTypeSelect from "./ChartTypeSelect.tsx";
import type {AssetType} from "../../type/NotificationType.ts";
import {useAlert} from "../../context/AlertContext.tsx";

export interface CandleChartProps {
    candles: Candle[],      // 오래된 순
    timeUnit: TimeUnit,
    // 캔들 한 개가 담는 기간. 분봉이면 미래 구간의 칸 간격으로 쓴다(주지 않으면 캔들 간격에서 어림한다).
    // 그릴 때마다 새로 만든 객체가 아니라 주기별로 정해 둔 값을 넘길 것
    interval?: CandleInterval,
    // 분봉이면 현재가 라벨 아래에 캔들 마감까지 남은 시간을 적을지. 기본은 적지 않는다
    countdown?: boolean,
    // 분봉의 날짜 경계선을 몇 시에 그을지. 코인(업비트, 오전 9시에 하루 시작)은 'nineAm'. 기본은 날짜 눈금과 같은 'midnight'
    sessionDay?: SessionDay,
    // 캔들 가격을 적는 소수 자릿수의 상한. 주지 않으면 캔들 가격의 자릿수를 그대로 따른다
    maxPriceDecimals?: number,
    // 최고·최저 표시의 가격 앞에 붙일 통화 기호 ($ 등). 주지 않으면 숫자만 적는다. 축과 다른 라벨에는 붙이지 않는다
    extremePrefix?: string,
    seriesKey?: string,    // 종목·주기처럼 다른 차트로 바뀌는 기준. 바뀌면 드래그·확대 상태를 기본 보기로 되돌린다
    // 그린 선을 계정에 저장하는 기준. 주기를 바꿔도 같은 선을 보여 준다. 둘 다 주지 않으면 저장하지 않는다
    assetType?: AssetType,
    assetCode?: string,
    movingAverages?: number[],  // 이동평균선의 기본 기간(설정 창에서 바꿀 수 있다). 색은 순서대로 success·warning·secondary·grey
    indicators?: IndicatorType[],   // 이 차트에서 쓸 수 있는 보조지표. 기본은 등록된 전부이고, 켜고 끄는 것은 설정 창에서 한다
    // 설정 창에는 두되 이 차트에는 그리지 않는 지표(국내 종목이 아닌 차트의 수급 지표). 켜 두어도 영역을 만들지 않고
    // '지표 영역 순서'에도 넣지 않는다. 설정 창의 목록이 어느 차트에서 열어도 같게 하려는 것이다
    inactiveIndicators?: IndicatorType[],
    priceLines?: PriceLine[],   // 특정 가격에 긋는 가로선 (목표가 등)
    // id 가 있는 가격선을 끌어 다른 가격에 놓으면 부른다. 받아들이려면 바뀐 priceLines 를 넘겨야 한다(넘기지 않으면 선은 제자리로 돌아간다)
    onPriceLineMove?: (id: string, price: number) => void,
    // 우클릭 메뉴의 "이 가격에 목표가 알림"을 누르면 그 가격으로 부른다. 넘기지 않으면(목표가 알림이 없는 화면) 메뉴에 없다
    onPriceTarget?: (price: number) => void,
    // 그 가격으로 목표가 알림을 만들 수 있는지. false 면 메뉴에 띄우지 않는다(원 단위 목표가에 소수 가격 등). 비우면 늘 띄운다
    canPriceTarget?: (price: number) => boolean,
    tradeMarkers?: TradeMarker[],   // 내 매매 표시. 캔들의 time 에 맞춰 넘길 것
    // 설정 창의 "내 매매 표시" 스위치를 바꾸면 부른다. 주면 설정 창에 그 스위치가 생긴다
    // (설정 창 목록이 어느 차트에서든 같도록 모든 차트가 준다. 내 매매를 조회할 수 없는 차트는 설정만 바뀐다)
    onTradesChange?: (visible: boolean) => void,
    tradesNotice?: string,          // 내 매매 스위치 아래에 적을 알림 (일부 증권사의 조회 실패 등)
    signalMarkers?: SignalMarker[], // 캔들 위·아래 글자 표시 (추천 등급). 캔들의 time 에 맞춰 넘길 것
    // 주면 설정 창에 "추천 등급 표시" 스위치가 생긴다(추천 권한이 있는 회원이면 어느 차트에서든 준다).
    // 켜고 끈 것은 차트 설정에 저장하고, 조회는 화면이 useChartGradesSetting 으로 따라간다. notice: 스위치 아래에 적을 알림
    grades?: { notice?: string },
    // 수급 지표(외국인·연기금 순매수)가 쓰는 일별 순매수 금액. 수급 지표를 그리는 차트(국내 종목)만 준다
    investorFlows?: InvestorFlows | null,
    indicatorNotices?: Partial<Record<IndicatorType, string>>,  // 지표 스위치 아래에 적을 알림 (수급 조회 실패 등)
    // 화면 왼쪽 끝이 받아 둔 캔들의 처음에 가까워지면 부른다. 가까운 동안 여러 번 부르므로
    // 받는 쪽에서 요청 중이거나 더 받을 것이 없으면 무시해야 한다 (useCandleHistory 의 loadOlder)
    // 돌려주는 값은 한 페이지를 받았는지다. 날짜로 이동이 과거 구간을 이어 받을 때 다음 요청 시점을 정하는 데 쓴다
    onLoadOlder?: () => Promise<boolean>,
    // 더 받을 과거 구간이 남아 있는지. 남아 있으면 받아 둔 캔들보다 앞선 자리에 그린 선은 그 구간을 받을 때까지
    // 보이지 않고, 없으면 첫 캔들 자리에 놓는다.
    hasOlder?: boolean,
    // 종목 비교에 쓸 검색·캔들 조회. 주면 설정 창에 종목 비교 칸이 생긴다. 주기가 바뀔 때만 바뀌는 값을 넘길 것
    comparison?: ChartComparisonSource,
    toolbarStart?: ReactNode,   // 위쪽 줄 맨 앞에 놓을 화면별 버튼 (주기, 차트 종류 등)
    // 가격+거래량 영역의 기본 높이. 보조지표 영역은 이 아래에 더해진다. 사용자가 경계를 끌어 바꿔 두었으면 그 높이를 쓴다
    height?: number,
    // 다른 차트와 십자선을 연동하는 통로(멀티 화면). 주지 않으면 연동하지 않는다. 그릴 때마다 새로 만들지 말 것
    crosshairLink?: ChartCrosshairLink,
    // 다른 차트와 보는 구간(확대·이동)을 연동하는 통로(멀티 화면의 기간 연동). 주지 않으면 연동하지 않는다. 그릴 때마다 새로 만들지 말 것
    viewLink?: ChartViewLink,
}

const DEFAULT_MOVING_AVERAGES = [5, 20, 60, 120];
const DEFAULT_INDICATORS = Object.keys(INDICATORS) as IndicatorType[];
const NO_PRICE_LINES: PriceLine[] = [];
const NO_TRADE_MARKERS: TradeMarker[] = [];
const NO_SIGNAL_MARKERS: SignalMarker[] = [];
const NO_INDICATOR_TYPES: IndicatorType[] = [];
const NO_MOVING_AVERAGES: { periods: number[], colors: number[], strokes: SeriesStroke[] } = {
    periods: [], colors: [], strokes: [],
};

// 설정에 저장하는 이동평균선의 key. 선 전체를 한 번에 켜고 끄며, 설정값은 선마다의 기간이다. 보조지표의 key 는 종류 이름(둘째는 SECOND_SUFFIX 를 붙인다)
const AVERAGE_KEY = 'average';
const AVERAGE_PERIOD_MAX = 500;
const AVERAGE_LINES = {min: 1, max: 8};     // 이동평균선의 수

// 차트 아래에 따로 영역을 차지하는 지표는 하나 더 추가할 수 있다. 둘째는 종류 이름에 이것을 붙인 key 로 저장한다(rsi#2).
// 둘째는 켜짐(on: true)으로 저장되어 있을 때만 있는 것으로 보고, 지우면 저장된 것을 모두 없앤다.
const SECOND_SUFFIX = '#2';

/** 설정 창에 보이는 지표 한 줄의 정의: 이동평균선 + 보조지표들 */
interface IndicatorEntry {
    key: string,
    label: string,
    defaultOn: boolean,
    shape: IndicatorShape,  // 바꿀 수 있는 것: 설정값 칸, 색, 선 개수
    type?: IndicatorType,   // 보조지표의 종류. 이동평균선은 없다
    secondKey?: string,     // 하나 더 추가할 수 있는 지표면 그 둘째의 key
    second?: boolean,       // 하나 더 추가한 둘째인지
}

/** 엔진에 넘길 지표 하나. 래퍼는 key 를 늘 채워 넘긴다 */
type PaneConfig = IndicatorConfig & { key: string };

/** 저장된 크기가 숫자면 끌어서 바꿀 수 있는 범위 안으로 맞춰 돌려주고, 아니면 undefined */
const sizeWithin = (value: number | null | undefined, limit: { min: number, max: number }): number | undefined => (
    typeof value === 'number' && Number.isFinite(value) ? Math.min(limit.max, Math.max(limit.min, value)) : undefined
);

const sameValues = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((value, order) => value === b[order]);

// Alt 와 함께 누르는 그리기 단축키 (KeyboardEvent.code)
const TOOL_SHORTCUTS: Record<string, DrawingTool | undefined> = {
    KeyT: 'trend', KeyH: 'horizontal', KeyV: 'vertical', KeyR: 'rectangle', KeyF: 'fibonacci',
};

// 그리기 도구를 고른 뒤 차트 위에 보여 주는 안내
const TOOL_HINTS: Record<DrawingTool, string> = {
    trend: '추세선: 차트에서 시작점을 누른 채 끌었다가 놓으세요.',
    ray: '반직선: 시작점을 누른 채 뻗을 방향으로 끌었다가 놓으세요.',
    horizontal: '수평선: 차트에서 원하는 가격을 누르세요.',
    vertical: '수직선: 차트에서 원하는 날짜를 누르세요.',
    rectangle: '사각형: 한 모서리를 누른 채 맞은편 모서리까지 끌었다가 놓으세요.',
    channel: '평행 채널: 선을 끌어 긋고, 맞은편 선이 지날 자리를 한 번 더 누르세요.',
    fibonacci: '피보나치 되돌림: 움직임이 시작된 곳을 누른 채 끝난 곳까지 끌었다가 놓으세요.',
    measure: '가격 범위 측정: 잴 구간의 시작을 누른 채 끝까지 끌었다가 놓으세요.',
    text: '글자: 차트에서 글자를 놓을 자리를 누르세요.',
};
const TEXT_INPUT_WIDTH = 200;   // 글자 입력 칸의 너비 (px)

// 단축키를 받을 차트. 한 화면에 차트가 여럿이면(멀티뷰) 떠 있는 차트 중 가장 최근에 누른 차트(누른 적이 없으면
// 가장 나중에 뜬 차트)만 받는다. 선 지우기(Delete)가 누른 차트에서 동작하는 것과 같은 기준이다.
// recentCharts 는 떠 있는 차트를 뜨거나 누른 순서대로 둔 것으로, 마지막이 가장 최근이다.
let recentCharts: symbol[] = [];
const markRecent = (chart: symbol) => {
    recentCharts = [...recentCharts.filter(other => other !== chart), chart];
};
const receivesShortcut = (chart: symbol) => recentCharts.at(-1) === chart;

const MAX_UNDO = 50;   // 되돌릴 수 있는 그리기 변경의 수

interface DrawingHistory {
    undo: Drawing[][],  // 되돌릴 수 있는 이전 상태들. 맨 뒤가 가장 최근
    redo: Drawing[][],  // 되돌린 것을 다시 실행할 상태들
}

const CandleChart = ({
    candles, timeUnit, interval, countdown = false, sessionDay = 'midnight', maxPriceDecimals, extremePrefix = '', seriesKey, assetType, assetCode, toolbarStart, onLoadOlder, hasOlder = false, comparison, onPriceLineMove,
    onPriceTarget, canPriceTarget,
    movingAverages = DEFAULT_MOVING_AVERAGES, indicators = DEFAULT_INDICATORS, inactiveIndicators = NO_INDICATOR_TYPES,
    priceLines = NO_PRICE_LINES,
    tradeMarkers = NO_TRADE_MARKERS, onTradesChange, tradesNotice, signalMarkers = NO_SIGNAL_MARKERS, grades: gradesOption,
    investorFlows = null, indicatorNotices,
    height = 400, crosshairLink, viewLink,
}: CandleChartProps) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<CandleChartEngine | null>(null);
    const {mode, systemMode} = useColorScheme();
    const showAlert = useAlert();

    // 그린 선과 차트 설정(꺼 둔 지표)은 계정에 저장한다.
    const {
        drawings, updateDrawings, drawingsReady,
        indicators: indicatorSettings, setIndicatorOn, setIndicatorValues, removeIndicator,
        chartType: savedChartType, setChartType,
        logScale, setLogScale,
        percentScale, setPercentScale,
        drawingToolbar: toolbarVisible, setDrawingToolbar,
        flatByPrevClose, setFlatByPrevClose,
        magnet: savedMagnet, setMagnet,
        magnetIndicators, setMagnetIndicators,
        grid, setGrid,
        trades, setTrades,
        grades, setGrades,
        volumeRatio: savedVolumeRatio, setVolumeRatio,
        mainHeight: savedMainHeight, setMainHeight,
        setIndicatorHeight,
        paneOrder: savedPaneOrder, setPaneOrder,
        unsaved, saveFailed, saveNow,
    } = useChartStorage(assetType, assetCode);
    // 비교 종목. 저장하지 않고 화면을 여는 동안만 들고 있으며, 종목이 바뀌면 비운다.
    const {
        items: comparisonItems, add: addComparison, remove: removeComparison, comparisons,
    } = useChartComparisons(`${assetType}-${assetCode}`, seriesKey ?? '', comparison, candles[0]?.time ?? null);
    const comparisonAlign = comparison?.align ?? 'time';
    // "날짜로 이동" 창 (도구 줄의 달력 버튼, Alt+G, 우클릭 메뉴). dateJumpFrom 은 창을 열 때 채울 시각(지금 화면의 캔들)이고,
    // null 이면 창이 닫혀 있다
    const [dateJumpFrom, setDateJumpFrom] = useState<{ initial: DateJumpInitial | null } | null>(null);
    const openDateJump = () => setDateJumpFrom({initial: engineRef.current?.viewTimes() ?? null});
    // 저장된 값이 이 버전이 모르는 것이면 자석을 끈 것으로 본다.
    const magnet: MagnetMode = MAGNET_MODES.find(mode => mode === savedMagnet) ?? 'off';
    // 저장된 값이 이 버전이 모르는 종류면 캔들로 그린다.
    const chartType: ChartType = CHART_TYPES.find(type => type === savedChartType) ?? 'candle';
    const [tool, setTool] = useState<DrawingTool | null>(null);
    const [lastTool, setLastTool] = useState<DrawingTool>('trend');     // 도형 버튼이 보여 줄, 마지막에 쓴 도형
    const [newStyle, setNewStyle] = useState<DrawingStyle>({});         // 새로 그리는 도형에 입힐 꾸미기(마지막에 고른 것)
    // 새로 그리는 피보나치 되돌림에 쓸 비율(마지막에 고른 것). null 이면 기본 비율
    const [newLevels, setNewLevels] = useState<number[] | null>(null);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const selectedDrawing = drawings.find(drawing => drawing.id === selectedId);

    const selectTool = (next: DrawingTool | null) => {
        setTool(next);
        if (next) setLastTool(next);
    };

    // 그리기 변경(추가·옮기기·지우기·꾸미기)은 모두 changeDrawings 를 거쳐, 되돌릴 수 있게 이전 상태를 남긴다.
    // 이 화면을 여는 동안만 기억하고, 종목이 바뀌면 비운다.
    // 저장된 선의 조회가 끝나 목록이 서버 것으로 바뀔 때도 비운다. 조회 전에 그은 선은 화면에만 있던 것이라,
    // 그때의 이력(빈 목록)으로 되돌리면 서버에 있던 선이 모두 지워진 채 저장된다.
    const history = useRef<DrawingHistory>({undo: [], redo: []});
    const drawingsRef = useRef(drawings);
    useEffect(() => {
        history.current = {undo: [], redo: []};
    }, [assetType, assetCode, drawingsReady]);
    // 같은 종목을 다른 차트(멀티뷰 패널과 자세히 보기 창)에서 함께 열면 선 목록을 같이 쓴다. 다른 차트가 목록을
    // 바꾸면 이 차트의 이력은 그 전 목록이라, 되돌리면 다른 차트에서 그은 선이 지워진다. 그때도 이력을 비운다.
    const ownDrawings = useRef<Drawing[] | null>(null);     // 이 차트가 마지막으로 바꿔 넣은 목록
    useEffect(() => {
        if (drawings !== ownDrawings.current) history.current = {undo: [], redo: []};
    }, [drawings]);

    const changeDrawings = (next: Drawing[]) => {
        const {undo} = history.current;
        undo.push(drawingsRef.current);
        if (undo.length > MAX_UNDO) undo.shift();
        history.current.redo = [];
        ownDrawings.current = updateDrawings(next);
    };

    /** 한 단계 되돌리거나(undo) 되돌린 것을 다시 실행한다(redo). */
    const stepHistory = (direction: keyof DrawingHistory) => {
        const previous = history.current[direction].pop();
        if (!previous) return;
        history.current[direction === 'undo' ? 'redo' : 'undo'].push(drawingsRef.current);
        ownDrawings.current = updateDrawings(previous);
    };

    /**
     * 선택한 피보나치 되돌림의 비율을 바꾼다. 다음에 그리는 것도 같은 비율을 따른다.
     * 기본 비율과 같으면 저장하지 않는다(비워 둔다).
     */
    const changeSelectedLevels = (levels: number[]) => {
        const stored = sameValues(levels, FIBONACCI_DEFAULT_LEVELS) ? null : levels;
        setNewLevels(stored);
        changeDrawings(drawings.map(drawing => (
            drawing.id === selectedId && drawing.type === 'fibonacci' ? {...drawing, levels: stored} : drawing
        )));
    };

    /** 도형 하나의 상태(잠금·숨김)를 바꾼다. */
    const changeDrawing = (id: string, change: DrawingState) => {
        changeDrawings(drawings.map(drawing => drawing.id === id ? {...drawing, ...change} : drawing));
    };

    // 좌표 입력 창 (꾸미기 패널의 "좌표" 버튼, 도형 우클릭 메뉴). 고칠 도형의 id 이고, null 이면 닫혀 있다.
    // 그사이 도형이 지워지면(다른 차트에서 지움 등) 창을 닫는다. 같은 id 가 되살아나도(실행 취소) 저절로 다시 뜨지 않게 비운다.
    const [coordinatesId, setCoordinatesId] = useState<string | null>(null);
    const coordinatesDrawing = drawings.find(drawing => drawing.id === coordinatesId);
    if (coordinatesId !== null && !coordinatesDrawing) setCoordinatesId(null);
    // 칸에 채울 시각은 그린 선 목록과 같은 값(엔진의 timeOfSpot)이다. 셀 수 없는 예전 방식의 점은 저장된 시각을 보인다.
    const coordinatePoints = coordinatesDrawing
        ? coordinatePointsOf(coordinatesDrawing, spot => engineRef.current?.timeOfSpot(spot) ?? spot.time)
        : [];
    // 창이 떠 있는 동안에는 차트 단축키(실행 취소 등)를 받지 않는다. 창의 버튼에 포커스가 있으면 입력 칸 예외에 걸리지 않는다
    const coordinatesOpenRef = useRef(false);
    useEffect(() => {
        coordinatesOpenRef.current = coordinatesId !== null;
    }, [coordinatesId]);
    /**
     * 좌표 입력 창의 "적용". 고친 점만 옮겨 한 번에 바꾼다(실행 취소 한 번으로 되돌린다).
     * 날짜는 그 시각을 담은 캔들(없는 날이면 이전 캔들, 미래면 그 칸)에, 가격은 차트 가격 라벨의 자릿수로 맞춘다.
     * 잠긴 도형은 옮기지 않고 알린다. 창은 그대로 두어 잠금을 풀고 다시 적용할 수 있게 한다.
     */
    const applyCoordinates = (changes: CoordinateChange[]) => {
        const engine = engineRef.current;
        const current = drawingsRef.current.find(drawing => drawing.id === coordinatesId);
        // 고친 칸이 없으면 바꿀 것이 없으므로(잠긴 도형도) 닫기만 한다.
        if (!engine || !current || changes.every(change => change.time === null && change.price === null)) {
            setCoordinatesId(null);
            return;
        }
        if (current.locked) {
            showAlert('잠긴 선이라 위치를 바꿀 수 없습니다. 잠금을 풀고 다시 적용해 주세요.', 'info');
            return;
        }
        // 가격은 차트 가격 라벨의 자릿수로 맞추는데, 그 자릿수보다 작은 값은 0 이 된다. 수평선 가격 칸처럼 받지 않는다.
        if (changes.some(change => change.price !== null && engine.roundPrice(change.price) <= 0)) {
            showAlert(`가격이 너무 작습니다. ${engine.formatPriceText(0)}보다 큰 가격을 입력해 주세요.`, 'info');
            return;
        }
        // 날짜를 고친 점은 새 시각으로 적고 예전 방식의 칸 수(offset)는 뺀다. 새로 그린 점과 같은 모양이다.
        const place = <T extends { time: number, offset?: number | null }>(spot: T, change: CoordinateChange | undefined): T => {
            if (!change || change.time === null) return spot;
            const placed: T = {...spot, time: engine.anchorTimeFor(change.time)};
            delete placed.offset;
            return placed;
        };
        const move = (anchor: Anchor, change: CoordinateChange | undefined): Anchor => {
            const placed = place(anchor, change);
            return change?.price == null ? placed : {...placed, price: engine.roundPrice(change.price)};
        };
        const next: Drawing = current.type === 'horizontal' ? current
            : current.type === 'vertical' ? place(current, changes[0])
            : current.type === 'text' ? {...current, from: move(current.from, changes[0])}
            : current.type === 'channel'
                ? {...current, from: move(current.from, changes[0]), to: move(current.to, changes[1]), third: move(current.third, changes[2])}
                : {...current, from: move(current.from, changes[0]), to: move(current.to, changes[1])};
        setCoordinatesId(null);
        if (JSON.stringify(next) === JSON.stringify(current)) return;
        changeDrawings(drawingsRef.current.map(drawing => drawing.id === current.id ? next : drawing));
    };

    // 그린 선 목록 창 (도구 줄의 버튼). 줄 이름을 눌러 선으로 옮겼으면 창이 다 닫힌 뒤 차트에 포커스를 준다
    // (Delete 키로 바로 지울 수 있게. 창은 닫히며 포커스를 버튼에 돌려주므로 그 뒤에 준다)
    const [drawingListOpen, setDrawingListOpen] = useState(false);
    const focusChartAfterList = useRef(false);

    /** 선택한 도형의 꾸미기를 바꾼다. 다음에 그리는 도형도 같은 꾸미기를 따른다. */
    const changeSelectedStyle = (change: DrawingStyle) => {
        setNewStyle(previous => ({...previous, ...change}));
        changeDrawings(drawings.map(drawing => drawing.id === selectedId ? {...drawing, ...change} : drawing));
    };

    // 글자 도형의 입력. 엔진이 요청하면 그 자리에 입력 칸을 띄운다.
    // Enter 나 바깥을 누르면 확정하고, Esc 나 빈 채로 닫으면 취소한다.
    const [textRequest, setTextRequest] = useState<TextRequest | null>(null);
    const textRequestRef = useRef<TextRequest | null>(null);
    const openTextInput = (request: TextRequest | null) => {
        textRequestRef.current = request;
        setTextRequest(request);
    };
    /** 입력 칸을 닫는다. text 를 주면 그 내용으로 확정한다. */
    const closeTextInput = (text?: string) => {
        // 확정하면서 입력 칸이 사라질 때 blur 가 한 번 더 들어오므로, 이미 닫았으면 아무것도 하지 않는다.
        const request = textRequestRef.current;
        if (!request) return;
        openTextInput(null);
        const trimmed = text?.trim();
        if (!trimmed) return;
        if (request.id === null) {
            engineRef.current?.addText(request.anchor, trimmed);
        } else if (trimmed !== request.text) {
            changeDrawings(drawingsRef.current.map(drawing => (
                drawing.id === request.id && drawing.type === 'text' ? {...drawing, text: trimmed} : drawing
            )));
        }
    };
    const [atLatest, setAtLatest] = useState(true);
    const [settingsOpen, setSettingsOpen] = useState(false);
    // 전체 화면: 차트를 창 가득 덮어 띄우고, 브라우저도 전체 화면으로 바꾼다. 브라우저가 거절해도(지원하지 않는 기기 등)
    // 창 가득 띄우는 것은 그대로 된다. 설정 창과 메뉴는 화면 다른 곳에 따로 그려지므로, 차트 요소만 브라우저의
    // 전체 화면으로 올리면 보이지 않는다. 그래서 페이지 전체를 올리고 차트는 그 위에 덮는다.
    const [fullscreen, setFullscreen] = useState(false);
    const changeFullscreen = (next: boolean) => {
        setFullscreen(next);
        if (next) document.documentElement.requestFullscreen?.().catch(() => undefined);
        else if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    };
    useEffect(() => {
        if (!fullscreen) return;
        // Esc 로 브라우저의 전체 화면에서 나오면 차트도 원래 자리로 돌린다.
        const handleChange = () => {
            if (!document.fullscreenElement) setFullscreen(false);
        };
        document.addEventListener('fullscreenchange', handleChange);
        // 덮여 있는 페이지가 뒤에서 스크롤되지 않게 한다. body 는 설정 창·메뉴가 열고 닫힐 때 같은 값을 바꿨다가
        // 되돌리므로(설정 창에서 전체 화면을 누르면 순서가 엇갈린다) 그 위의 html 에 건다.
        const root = document.documentElement;
        const overflow = root.style.overflow;
        root.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('fullscreenchange', handleChange);
            root.style.overflow = overflow;
            // 전체 화면인 채로 다른 화면으로 넘어가면 브라우저의 전체 화면도 끝낸다.
            if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        };
    }, [fullscreen]);
    // 우클릭 메뉴. 엔진이 누른 자리와 그 자리의 가격·도형을 알려 주면 그 자리에 띄운다.
    // 닫히는 동안에도 항목이 그대로 보이도록, 내용(contextMenu)은 남겨 두고 열림 여부만 따로 바꾼다.
    // canUndo·canRedo: 메뉴를 띄우는 순간에 되돌리거나 다시 실행할 그리기 변경이 있는지.
    const [contextMenu, setContextMenu] = useState<ContextMenuRequest & { canUndo: boolean, canRedo: boolean } | null>(null);
    const [menuOpen, setMenuOpen] = useState(false);
    const menuDrawing = drawings.find(drawing => drawing.id === contextMenu?.drawingId);    // 메뉴를 띄운 도형
    const openContextMenu = (request: ContextMenuRequest) => {
        const {undo, redo} = history.current;
        setContextMenu({...request, canUndo: undo.length > 0, canRedo: redo.length > 0});
        setMenuOpen(true);
    };
    // 메뉴를 띄운 뒤 선 목록이 밖에서 바뀌면(조회가 끝남, 다른 차트가 바꿈) 이력이 비워지므로 두 항목도 감춘다.
    useEffect(() => {
        if (drawings === ownDrawings.current) return;
        setContextMenu(menu => menu && (menu.canUndo || menu.canRedo) ? {...menu, canUndo: false, canRedo: false} : menu);
    }, [drawings]);
    // 메뉴가 닫힌 뒤 차트에 포커스를 돌려줄지. 메뉴에서 설정 창을 열 때는 그 창이 포커스를 가져가므로 돌려주지 않는다.
    const refocusAfterMenu = useRef(true);
    const closeContextMenu = (refocus = true) => {
        refocusAfterMenu.current = refocus;
        setMenuOpen(false);
        engineRef.current?.releaseCrosshair();
    };
    /** 메뉴를 닫고 고른 항목을 실행한다. */
    const runMenuAction = (action: () => void, refocus = true) => {
        closeContextMenu(refocus);
        action();
    };
    /** 지금 보이는 차트를 PNG 파일로 내려받는다. 파일 이름은 종목 코드와 저장한 시각이다. */
    const saveImage = () => {
        const image = engineRef.current?.toImage();
        if (!image) return;
        image.toBlob(blob => {
            if (!blob) return;
            const now = new Date();
            const pad = (value: number) => String(value).padStart(2, '0');
            const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
                + `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = ['chart', assetCode, stamp].filter(Boolean).join('-') + '.png';
            link.click();
            URL.revokeObjectURL(url);
        }, 'image/png');
    };
    // 이 차트에서 쓸 수 있는 지표들: 이동평균선(선마다 기간 하나) + 보조지표
    const entries = useMemo<IndicatorEntry[]>(() => [
        ...(movingAverages.length > 0 ? [{
            key: AVERAGE_KEY,
            label: '이동평균선',
            defaultOn: true,
            shape: {
                params: movingAverages.map((period, order) => (
                    {label: `선 ${order + 1}`, default: period, min: 1, max: AVERAGE_PERIOD_MAX, step: 1}
                )),
                colors: movingAverages.map((_period, order) => ({label: `선 ${order + 1}`, default: order})),
                lines: AVERAGE_LINES,
            },
        }] : []),
        ...indicators.flatMap((type): IndicatorEntry[] => {
            const {label, defaultOn, placement, single} = INDICATORS[type];
            const first = {key: type, label, defaultOn, shape: INDICATORS[type], type};
            if (placement !== 'pane' || single) return [first];
            const secondKey = `${type}${SECOND_SUFFIX}`;
            return [
                {...first, secondKey},
                {key: secondKey, label: `${label} 2`, defaultOn: false, shape: INDICATORS[type], type, second: true},
            ];
        }),
    ], [movingAverages, indicators]);

    // 저장된 설정을 입혀 설정 창에 보일 상태로 만든다. entries 와 같은 순서이고, 추가하지 않은 둘째도 꺼진 채로 들어 있다.
    const indicatorOptions = useMemo<ChartIndicatorOption[]>(() => entries.map(entry => {
        const saved = indicatorSettings[entry.key];
        const {lines} = entry.shape;
        const resolved = resolveIndicator(entry.shape, saved);
        const initial = resolveIndicator(entry.shape);
        const on = saved?.on ?? entry.defaultOn;
        return {
            key: entry.key,
            label: entry.label,
            on,
            below: entry.type !== undefined && INDICATORS[entry.type].placement === 'pane',
            // 켜 둔 지표에 둘째가 아직 없을 때만 하나 더 추가할 수 있다
            canDuplicate: on && entry.secondKey !== undefined && indicatorSettings[entry.secondKey]?.on !== true,
            duplicate: entry.second === true,
            params: resolved.paramSpecs.map((spec, order) => ({...spec, value: resolved.params[order]})),
            colors: resolved.colorSpecs.map((spec, order) => ({
                label: spec.label, value: resolved.colors[order], width: resolved.widths[order], dashed: resolved.dashes[order],
            })),
            lines: lines
                ? {canAdd: resolved.params.length < lines.max, canRemove: resolved.params.length > lines.min}
                : null,
            customized: !sameValues(resolved.params, initial.params) || !sameValues(resolved.colors, initial.colors)
                || !sameValues(resolved.widths, initial.widths) || !sameValues(resolved.dashes, initial.dashes),
            note: entry.type && !entry.second ? INDICATORS[entry.type].note : undefined,
            notice: entry.type && !entry.second ? indicatorNotices?.[entry.type] : undefined,
        };
    }), [entries, indicatorSettings, indicatorNotices]);

    // 엔진에 넘길 것: 켜 둔 이동평균선의 기간과 선 모양, 켜 둔 보조지표의 설정값과 선 모양
    const activeAverages = useMemo(() => {
        const option = indicatorOptions.find(item => item.key === AVERAGE_KEY);
        return option?.on
            ? {
                periods: option.params.map(param => param.value),
                colors: option.colors.map(color => color.value),
                strokes: option.colors.map(({width, dashed}) => ({width, dashed})),
            }
            : NO_MOVING_AVERAGES;
    }, [indicatorOptions]);
    // 별도 영역 지표는 저장해 둔 순서대로 놓는다. 그 순서에 없는 지표는 뒤에 정해진 순서로 놓인다.
    // 이 차트에 그리지 않는 지표는 켜 두었어도 넘기지 않는다(영역·순서 목록·높이에 들어가지 않는다).
    const activeIndicators = useMemo<PaneConfig[]>(() => {
        const configs = indicatorOptions.flatMap((option, order): PaneConfig[] => {
            const {type} = entries[order];
            return option.on && type && !inactiveIndicators.includes(type) ? [{
                key: option.key,
                type,
                params: option.params.map(param => param.value),
                colors: option.colors.map(color => color.value),
                widths: option.colors.map(color => color.width),
                dashes: option.colors.map(color => color.dashed),
            }] : [];
        });
        const isPane = (config: IndicatorConfig) => INDICATORS[config.type].placement === 'pane';
        const rank = (config: PaneConfig) => {
            const order = savedPaneOrder?.indexOf(config.key) ?? -1;
            return order < 0 ? Number.MAX_SAFE_INTEGER : order;
        };
        return [
            ...configs.filter(config => !isPane(config)),
            ...configs.filter(isPane).sort((a, b) => rank(a) - rank(b)),
        ];
    }, [entries, indicatorOptions, savedPaneOrder, inactiveIndicators]);
    // 켜 둔 별도 영역 지표. 차트에 놓인 순서대로
    const activePanes = activeIndicators.filter(config => INDICATORS[config.type].placement === 'pane');
    // 설정 창의 "지표 영역 순서"에 보일 것
    const paneItems = activePanes.map(config => ({
        key: config.key,
        label: entries.find(entry => entry.key === config.key)?.label ?? config.key,
    }));
    /** 지표 영역 하나를 한 칸 위나 아래로 옮긴다. 꺼 둔 지표의 순서는 뒤에 그대로 남긴다. */
    const movePane = (key: string, step: -1 | 1) => {
        const keys = paneItems.map(item => item.key);
        const from = keys.indexOf(key);
        const to = from + step;
        if (from < 0 || to < 0 || to >= keys.length) return;
        [keys[from], keys[to]] = [keys[to], keys[from]];
        setPaneOrder([...keys, ...(savedPaneOrder ?? []).filter(item => !keys.includes(item))]);
    };

    // 영역 크기: 저장된 값에, 지금 경계를 끌어 바꾸고 있는 값을 덮어쓴다. 끄는 동안에는 저장하지 않고 손을 뗄 때 저장한다.
    // (손을 뗀 뒤에도 그 값을 들고 있는다. 저장된 값이 뒤늦게 바뀌는 사이에 높이가 잠깐 되돌아가지 않게 하기 위함)
    const [resizing, setResizing] = useState<PaneResize | null>(null);
    const paneSizes = useMemo(() => {
        const saved = {
            // 전체 화면에서는 높이를 정해 주지 않는다. 엔진이 화면 높이에서 지표 영역을 뺀 나머지를 쓴다.
            mainHeight: fullscreen ? undefined : sizeWithin(savedMainHeight, MAIN_HEIGHT_LIMIT) ?? height,
            volumeRatio: sizeWithin(savedVolumeRatio, VOLUME_RATIO_LIMIT),
            indicators: Object.fromEntries(entries.filter(entry => entry.type).map(entry => (
                [entry.key, sizeWithin(indicatorSettings[entry.key]?.height, INDICATOR_HEIGHT_LIMIT)]
            ))) as Partial<Record<string, number>>,
        };
        if (resizing?.target === 'main') return fullscreen ? saved : {...saved, mainHeight: resizing.height ?? height};
        if (resizing?.target === 'volume') return {...saved, volumeRatio: resizing.ratio ?? undefined};
        if (resizing?.target === 'indicator') {
            return {...saved, indicators: {...saved.indicators, [resizing.key]: resizing.height ?? undefined}};
        }
        return saved;
    }, [savedMainHeight, savedVolumeRatio, indicatorSettings, entries, height, resizing, fullscreen]);
    // 차트 전체 높이: 가격+거래량 + 차트 아래에 따로 영역을 차지하는 지표들. 전체 화면에서는 남는 높이를 다 쓴다.
    const chartHeight = fullscreen ? '100%' : activePanes.reduce(
        (sum, config) => sum + (paneSizes.indicators[config.key] ?? INDICATOR_PANE_HEIGHT),
        paneSizes.mainHeight ?? height,
    );

    const resizePane = (change: PaneResize, done: boolean) => {
        setResizing(change);
        if (!done) return;
        if (change.target === 'main') setMainHeight(change.height);
        else if (change.target === 'volume') setVolumeRatio(change.ratio);
        else setIndicatorHeight(change.key, change.height);
    };

    const toggleIndicator = (key: string, on: boolean) => {
        setIndicatorOn(key, on, entries.find(entry => entry.key === key)?.defaultOn ?? true);
    };
    /** 같은 지표를 하나 더 추가한다. 둘째는 기본 설정값으로 시작한다. */
    const duplicateIndicator = (key: string) => {
        const secondKey = entries.find(entry => entry.key === key)?.secondKey;
        if (secondKey) setIndicatorOn(secondKey, true, false);
    };

    // 엔진은 한 번만 만들어지므로, 엔진이 부를 함수는 ref 로 최신 것을 가리키게 한다.
    const changeDrawingsRef = useRef(changeDrawings);
    const stepHistoryRef = useRef(stepHistory);
    const loadOlderRef = useRef(onLoadOlder);
    const resizePaneRef = useRef(resizePane);
    const priceLineMoveRef = useRef(onPriceLineMove);
    // Esc 로 전체 화면을 끝낼지 정할 때 본다: 그리기 도구를 고른 중이면 도구만 풀고, 브라우저가 전체 화면이면 브라우저가 끝낸다
    const leaveFullscreenRef = useRef<(() => void) | null>(null);
    useEffect(() => {
        leaveFullscreenRef.current = fullscreen && !tool ? () => changeFullscreen(false) : null;
        resizePaneRef.current = resizePane;
        priceLineMoveRef.current = onPriceLineMove;
        drawingsRef.current = drawings;
        changeDrawingsRef.current = changeDrawings;
        stepHistoryRef.current = stepHistory;
        loadOlderRef.current = onLoadOlder;
    });

    // 캔들이 하나도 없으면(장 시작 전의 분봉 등) 차트가 그려지지 않아 왼쪽 끝 감지도 안 되므로, 직접 과거 구간을 요청한다.
    useEffect(() => {
        if (candles.length === 0) loadOlderRef.current?.();
    }, [candles.length, seriesKey]);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;

        const engine = new CandleChartEngine(container);
        engineRef.current = engine;
        engine.onDrawingsChange = next => changeDrawingsRef.current(next);
        engine.onToolChange = setTool;
        engine.onSelectionChange = setSelectedId;
        engine.onTextRequest = request => {
            textRequestRef.current = request;
            setTextRequest(request);
        };
        engine.onDrawingLimit = () => showAlert(
            `선은 종목당 ${MAX_DRAWINGS}개까지 그릴 수 있습니다. 쓰지 않는 선을 지운 뒤 다시 그려주세요.`, 'warning',
        );
        engine.onDrawingBeforeRange = () => showAlert(
            '선의 일부가 불러온 차트보다 과거에 있어 복제할 수 없습니다. 차트를 과거로 옮겨 그 구간을 불러온 뒤 다시 해주세요.',
            'info',
        );
        engine.onPaneResize = (change, done) => resizePaneRef.current(change, done);
        engine.onContextMenu = openContextMenu;
        engine.onPriceLineMove = (id, price) => priceLineMoveRef.current?.(id, price);
        engine.onLatestChange = setAtLatest;
        engine.onNeedOlder = () => loadOlderRef.current?.();

        const observer = new ResizeObserver(entries => {
            const {width, height} = entries[0].contentRect;
            engine.resize(width, height);
        });
        observer.observe(container);

        return () => {
            observer.disconnect();
            engine.destroy();
            engineRef.current = null;
        };
    }, [showAlert]);    // showAlert 는 바뀌지 않는다

    // 십자선 연동: 이 차트의 십자선을 알리고, 다른 차트의 십자선을 받아 그린다. 차트가 내려가면 알린 십자선도 지운다.
    useEffect(() => {
        const engine = engineRef.current;
        if (!engine || !crosshairLink) return;
        engine.onCrosshairMove = crosshairLink.publish;
        const unsubscribe = crosshairLink.subscribe(point => engine.setLinkedCrosshair(point));
        return () => {
            unsubscribe();
            engine.onCrosshairMove = null;
            engine.setLinkedCrosshair(null);
            crosshairLink.publish(null);
        };
    }, [crosshairLink]);

    // 기간 연동: 사용자가 이 차트를 확대·이동하면 알리고, 다른 차트가 알린 구간을 받아 같은 기간을 보여 준다.
    useEffect(() => {
        const engine = engineRef.current;
        if (!engine || !viewLink) return;
        engine.onViewMove = viewLink.publish;
        // 옮겨 온 구간을 보던 중에 과거 캔들이 붙으면 그 구간을 새 캔들로 다시 맞춘다
        engine.onLinkedViewStale = viewLink.reapply;
        const unsubscribe = viewLink.subscribe(span => engine.setLinkedView(span));
        return () => {
            unsubscribe();
            engine.onViewMove = null;
            engine.onLinkedViewStale = null;
        };
    }, [viewLink]);

    useEffect(() => {
        engineRef.current?.resetView();
    }, [seriesKey]);

    useEffect(() => {
        engineRef.current?.setMovingAverages(activeAverages.periods, activeAverages.colors, activeAverages.strokes);
    }, [activeAverages]);

    useEffect(() => {
        engineRef.current?.setIndicators(activeIndicators);
    }, [activeIndicators]);

    useEffect(() => {
        engineRef.current?.setPaneSizes(paneSizes);
    }, [paneSizes]);

    useEffect(() => {
        engineRef.current?.setFlatByPrevClose(flatByPrevClose);
    }, [flatByPrevClose]);

    useEffect(() => {
        engineRef.current?.setGrid(grid);
    }, [grid]);

    useEffect(() => {
        engineRef.current?.setSessionDay(sessionDay);
    }, [sessionDay]);

    useEffect(() => {
        engineRef.current?.setChartType(chartType);
    }, [chartType]);

    useEffect(() => {
        engineRef.current?.setLogScale(logScale);
    }, [logScale]);

    useEffect(() => {
        engineRef.current?.setPercentScale(percentScale);
    }, [percentScale]);

    useEffect(() => {
        engineRef.current?.setPriceLines(priceLines);
    }, [priceLines]);

    useEffect(() => {
        engineRef.current?.setTradeMarkers(tradeMarkers);
    }, [tradeMarkers]);

    useEffect(() => {
        engineRef.current?.setSignalMarkers(signalMarkers);
    }, [signalMarkers]);

    useEffect(() => {
        engineRef.current?.setInvestorFlows(investorFlows);
    }, [investorFlows]);

    useEffect(() => {
        engineRef.current?.setComparisons(comparisons, comparisonAlign);
    }, [comparisons, comparisonAlign]);

    useEffect(() => {
        engineRef.current?.setDrawings(drawings);
    }, [drawings]);

    useEffect(() => {
        engineRef.current?.setTool(tool);
    }, [tool]);

    useEffect(() => {
        engineRef.current?.setDrawingStyle(newStyle);
    }, [newStyle]);

    useEffect(() => {
        engineRef.current?.setFibonacciLevels(newLevels);
    }, [newLevels]);

    useEffect(() => {
        engineRef.current?.setMagnet(magnet, magnetIndicators);
    }, [magnet, magnetIndicators]);

    // 다른 종목·주기로 바뀌면 띄워 둔 글자 입력 칸과 우클릭 메뉴는 자리가 맞지 않으므로 닫는다.
    useEffect(() => {
        textRequestRef.current = null;
        setTextRequest(null);
        setMenuOpen(false);
        engineRef.current?.releaseCrosshair();
    }, [seriesKey, assetType, assetCode]);

    useEffect(() => {
        engineRef.current?.setMaxDecimals(maxPriceDecimals ?? null);
    }, [maxPriceDecimals]);

    useEffect(() => {
        engineRef.current?.setExtremePrefix(extremePrefix);
    }, [extremePrefix]);

    // 기간은 캔들보다 먼저 넘긴다. 아래 날짜 이동 effect 가 새 캔들로 미래 칸 위치를 구할 때 새 기간을 쓰도록
    useEffect(() => {
        engineRef.current?.setCandleInterval(interval ?? null, countdown);
    }, [interval, countdown]);

    useEffect(() => {
        engineRef.current?.setData(candles, timeUnit);
    }, [candles, timeUnit]);

    useEffect(() => {
        engineRef.current?.setHasOlder(hasOlder);
    }, [hasOlder]);

    // 날짜로 이동. 받아 온 과거 구간을 엔진에 넘긴(setData) 뒤에 옮겨야 하므로, effect 가 그보다 나중에 돌도록 여기서 부른다.
    const {jumpTo, jumpToDrawing, jumping} = useChartDateJump(engineRef, candles, seriesKey, hasOlder, onLoadOlder);

    /** 그린 선 목록에서 고른 선으로 옮겨 선택한다. 숨긴 선이면 다시 보이게 한다. 받아 둔 캔들보다 과거면 그 구간을 받아 온다 */
    const goToDrawing = (drawing: Drawing) => {
        setDrawingListOpen(false);
        focusChartAfterList.current = true;
        selectTool(null);
        if (drawing.hidden) changeDrawing(drawing.id, {hidden: null});
        jumpToDrawing(drawing.id, earliestDrawingTime(drawing));
    };

    // 캔버스는 CSS 변수를 못 읽으므로 테마 색을 실제 값으로 풀어 엔진에 넘긴다.
    // 라이트/다크 전환은 상위 ThemeProvider 의 effect 에서 반영되므로 다음 프레임에 읽는다.
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            const container = containerRef.current;
            if (!container) return;
            const computed = getComputedStyle(container);
            const color = (name: string) => computed.getPropertyValue(name).trim();
            engineRef.current?.setStyle({
                upColor: color('--chart-up'),
                downColor: color('--chart-down'),
                upTextColor: color('--chart-up-text'),
                downTextColor: color('--chart-down-text'),
                textColor: color('--chart-text'),
                gridColor: color('--chart-grid'),
                backgroundColor: color('--chart-background'),
                lineColors: LINE_COLOR_VARS.map(color),
                fontFamily: computed.fontFamily,
            });
        });
        return () => cancelAnimationFrame(frame);
    }, [mode, systemMode]);

    // 단축키: Alt+T·H·V·R·F 도형, Alt+G 날짜로 이동, Esc 취소, Ctrl(⌘)+Z 실행 취소, Ctrl(⌘)+Shift+Z 다시 실행.
    // 글자를 입력하는 중에는 동작하지 않는다. 차트가 여럿이면 단축키를 받을 차트 하나에서만 동작한다
    // (Esc 는 어느 차트든 동작한다).
    const [chartId] = useState(() => Symbol('chart'));
    useEffect(() => {
        markRecent(chartId);
        return () => {
            recentCharts = recentCharts.filter(other => other !== chartId);
        };
    }, [chartId]);
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            const target = event.target instanceof HTMLElement ? event.target : null;
            if (target?.closest('input, textarea, select, [contenteditable="true"]')) return;
            if (coordinatesOpenRef.current) return;
            if (event.key === 'Escape') {
                if (!document.fullscreenElement) leaveFullscreenRef.current?.();
                setTool(null);
                return;
            }
            if (!receivesShortcut(chartId)) return;
            if ((event.ctrlKey || event.metaKey) && !event.altKey && event.code === 'KeyZ') {
                event.preventDefault();
                stepHistoryRef.current(event.shiftKey ? 'redo' : 'undo');
                return;
            }
            if (!event.altKey || event.ctrlKey || event.metaKey) return;
            if (event.code === 'KeyG') {
                // 날짜로 이동 창 (openDateJump 와 같다. 이 effect 는 한 번만 등록되므로 바뀌지 않는 것만 쓴다)
                event.preventDefault();
                setDateJumpFrom({initial: engineRef.current?.viewTimes() ?? null});
                return;
            }
            const next = TOOL_SHORTCUTS[event.code];
            if (!next) return;
            event.preventDefault();
            setTool(next);
            setLastTool(next);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [chartId]);

    return (
        <Box
            onPointerDown={() => markRecent(chartId)}
            onFocus={() => markRecent(chartId)}     // 키보드(Tab)로 들어온 경우
            sx={fullscreen ? {
                // 창 가득 덮는다. 설정 창·메뉴(modal)보다는 아래에 둔다.
                position: 'fixed',
                inset: 0,
                zIndex: theme => theme.zIndex.modal - 1,
                display: 'flex',
                flexDirection: 'column',
                pt: 1,
                backgroundColor: 'background.default',
            } : undefined}
        >
            {/* 위쪽 한 줄에 모든 버튼을 모은다: 화면별 버튼(주기 등) · 차트 종류 · 그리기 도구 모음 · 안내 … 최근으로 이동 · 차트 설정 */}
            <Stack direction="row" spacing={1} sx={{px: 2, pb: 1, alignItems: 'center', minHeight: 40}}>
                {toolbarStart}
                <ChartTypeSelect value={chartType} onChange={setChartType}/>
                {toolbarVisible && <Divider orientation="vertical" flexItem sx={{my: 1}}/>}
                {toolbarVisible && (
                    <ChartDrawingToolbar
                        tool={tool}
                        lastTool={lastTool}
                        onSelectTool={selectTool}
                        magnetIndicators={magnetIndicators}
                        onMagnetIndicatorsChange={setMagnetIndicators}
                        magnet={magnet}
                        onMagnetChange={setMagnet}
                    />
                )}
                {tool && (
                    <>
                        {/* 좁은 화면에서는 안내 문구를 생략해 버튼이 한 줄에 들어가게 한다. */}
                        <Typography variant="body2" noWrap sx={{color: 'text.secondary', display: {xs: 'none', sm: 'block'}}}>
                            {TOOL_HINTS[tool]}
                        </Typography>
                        {/* 도구 모음을 숨긴 채 단축키로 그릴 때는 취소할 버튼이 없으므로 따로 보여 준다. */}
                        {!toolbarVisible && <Button size="small" onClick={() => setTool(null)}>취소</Button>}
                    </>
                )}

                {/* 오른쪽: 날짜로 이동, 최근으로 이동(과거를 보고 있을 때만), 저장, 전체 화면, 차트 설정 */}
                <Box sx={{flexGrow: 1}}/>
                <Tooltip title="그린 선 목록">
                    <ChartToolbarButton aria-label="그린 선 목록" onClick={() => setDrawingListOpen(true)}>
                        <LayersOutlinedIcon/>
                    </ChartToolbarButton>
                </Tooltip>
                <Tooltip title="날짜로 이동 (Alt+G)">
                    <ChartToolbarButton aria-label="날짜로 이동" onClick={openDateJump}>
                        <CalendarMonthIcon/>
                    </ChartToolbarButton>
                </Tooltip>
                {!atLatest && (
                    <Tooltip title="최근으로 이동">
                        <ChartToolbarButton
                            aria-label="최근으로 이동"
                            onClick={() => engineRef.current?.scrollToLatest()}
                        >
                            <KeyboardDoubleArrowRightIcon/>
                        </ChartToolbarButton>
                    </Tooltip>
                )}
                {/* 바꾼 내용은 잠시 뒤 저절로 저장된다. 그 전에 저장하고 싶을 때 누른다. 저장할 것이 없으면 흐리게 보인다. */}
                {/* 저장에 실패하면 다시 보낼 때까지 실패로 보이고, 누르면 다시 보낸다. */}
                <Tooltip
                    title={saveFailed ? '저장 실패 (눌러서 다시 저장)' : unsaved ? '지금 저장 (잠시 뒤 자동 저장)' : '모두 저장됨'}
                >
                    <ChartToolbarButton aria-label="차트 저장" onClick={saveNow}>
                        {/* 버튼 색은 위쪽 줄 공통 모양이 정하므로 아이콘에 직접 입힌다 */}
                        <SaveIcon sx={{color: saveFailed ? 'error.main' : unsaved ? 'primary.main' : 'text.disabled'}}/>
                    </ChartToolbarButton>
                </Tooltip>
                {/* 같은 자리에서 들어가기와 나가기가 바뀐다. 터치 화면에는 Esc 와 우클릭이 없어 버튼이 필요하다. */}
                <Tooltip title={fullscreen ? '전체 화면 끝내기' : '전체 화면으로 보기'}>
                    <ChartToolbarButton
                        aria-label={fullscreen ? '전체 화면 끝내기' : '전체 화면으로 보기'}
                        onClick={() => changeFullscreen(!fullscreen)}
                    >
                        {fullscreen ? <FullscreenExitIcon/> : <FullscreenIcon/>}
                    </ChartToolbarButton>
                </Tooltip>
                <Tooltip title="차트 설정">
                    <ChartToolbarButton aria-label="차트 설정" onClick={() => setSettingsOpen(true)}>
                        <SettingsIcon/>
                    </ChartToolbarButton>
                </Tooltip>
            </Stack>
            <ChartSettingsDialog
                open={settingsOpen}
                onClose={() => {
                    setSettingsOpen(false);
                    saveNow();      // 창을 닫으면 다 바꾼 것으로 보고 기다리지 않고 저장한다
                }}
                // 추가하지 않은 둘째는 보이지 않는다
                indicatorOptions={indicatorOptions.filter(option => !option.duplicate || option.on)}
                onToggleIndicator={toggleIndicator}
                onIndicatorDuplicate={duplicateIndicator}
                onIndicatorRemove={removeIndicator}
                onIndicatorChange={setIndicatorValues}
                onIndicatorReset={key => setIndicatorValues(key, {params: null, colors: null, widths: null, dashes: null})}
                paneItems={paneItems}
                onPaneMove={movePane}
                drawingToolbar={toolbarVisible}
                onDrawingToolbarChange={setDrawingToolbar}
                logScale={logScale}
                onLogScaleChange={setLogScale}
                percentScale={percentScale}
                onPercentScaleChange={setPercentScale}
                flatByPrevClose={flatByPrevClose}
                onFlatByPrevCloseChange={setFlatByPrevClose}
                grid={grid}
                onGridChange={setGrid}
                trades={onTradesChange && {
                    visible: trades,
                    notice: tradesNotice,
                    onChange: visible => {
                        setTrades(visible);
                        onTradesChange(visible);
                    },
                }}
                grades={gradesOption && {visible: grades, notice: gradesOption.notice, onChange: setGrades}}
                onSaveImage={saveImage}
                comparison={comparison && {
                    items: comparisonItems,
                    max: MAX_COMPARISONS,
                    market: comparison.market,
                    mixed: comparison.mixed,
                    yearly: comparison.align === 'year',
                    selfKey: (comparison.selfCode ?? assetCode)
                        ? comparisonKey(comparison.market, (comparison.selfCode ?? assetCode) as string)
                        : undefined,
                    onSearch: comparison.search,
                    onAdd: addComparison,
                    onRemove: removeComparison,
                }}
                fullscreen={fullscreen}
                onFullscreenChange={changeFullscreen}
            />
            {/* 우클릭 메뉴. 도형 위에서는 그 도형의 메뉴, 빈 곳에서는 차트의 메뉴. 해당하지 않는 항목은 보이지 않는다. */}
            <Menu
                open={menuOpen && contextMenu !== null}
                onClose={() => closeContextMenu()}
                // 메뉴는 닫힐 때 그 전에 포커스가 있던 곳(차트)으로 포커스를 돌려주는데, 그러면 브라우저가 차트 전체가
                // 보이도록 페이지를 스크롤한다. 마우스는 그대로인데 차트가 움직여 십자선의 가격이 메뉴에 적힌 가격과
                // 달라지므로, 메뉴에 맡기지 않고 닫힌 뒤에 스크롤 없이 직접 돌려준다.
                disableRestoreFocus
                anchorReference="anchorPosition"
                anchorPosition={contextMenu ? {left: contextMenu.clientX, top: contextMenu.clientY} : undefined}
                // 메뉴가 떠 있는 동안 다시 우클릭하면 브라우저 메뉴가 겹쳐 뜨지 않게 닫기만 한다.
                onContextMenu={event => {
                    event.preventDefault();
                    closeContextMenu();
                }}
                slotProps={{
                    list: {dense: true},
                    transition: {
                        onExited: () => {
                            if (refocusAfterMenu.current) containerRef.current?.focus({preventScroll: true});
                        },
                    },
                }}
            >
                {/* 그리기 변경의 실행 취소·다시 실행. 되돌릴 것이 있을 때만 보인다. 단축키는 Ctrl(⌘)+Z, Ctrl(⌘)+Shift+Z */}
                {contextMenu?.canUndo && (
                    <MenuItem onClick={() => runMenuAction(() => stepHistory('undo'))}>그리기 실행 취소</MenuItem>
                )}
                {contextMenu?.canRedo && (
                    <MenuItem onClick={() => runMenuAction(() => stepHistory('redo'))}>그리기 다시 실행</MenuItem>
                )}
                {(contextMenu?.canUndo || contextMenu?.canRedo) && <Divider/>}
                {contextMenu?.drawingId ? [
                    <MenuItem
                        key="copy"
                        onClick={() => runMenuAction(() => engineRef.current?.duplicateDrawing(contextMenu.drawingId!))}
                    >
                        복제
                    </MenuItem>,
                    // 점이 있는 도형만. 수평선은 꾸미기 패널의 가격 칸으로 고친다
                    menuDrawing && menuDrawing.type !== 'horizontal' && (
                        <MenuItem
                            key="coordinates"
                            onClick={() => runMenuAction(() => setCoordinatesId(menuDrawing.id), false)}
                        >
                            좌표
                        </MenuItem>
                    ),
                    <MenuItem
                        key="lock"
                        onClick={() => runMenuAction(() => changeDrawing(contextMenu.drawingId!, {locked: !menuDrawing?.locked}))}
                    >
                        {menuDrawing?.locked ? '잠금 해제' : '잠금'}
                    </MenuItem>,
                    <MenuItem
                        key="hide"
                        onClick={() => runMenuAction(() => changeDrawing(contextMenu.drawingId!, {hidden: true}))}
                    >
                        숨기기
                    </MenuItem>,
                    <MenuItem
                        key="delete"
                        onClick={() => runMenuAction(() => changeDrawings(
                            drawings.filter(drawing => drawing.id !== contextMenu.drawingId),
                        ))}
                    >
                        삭제
                    </MenuItem>,
                ] : [
                    contextMenu?.price != null && (
                        <MenuItem
                            key="line"
                            onClick={() => runMenuAction(() => engineRef.current?.addHorizontalLine(contextMenu.price!))}
                        >
                            {contextMenu.priceText}에 수평선 긋기
                        </MenuItem>
                    ),
                    contextMenu?.price != null && onPriceTarget && (canPriceTarget?.(contextMenu.price) ?? true) && (
                        // 등록 창이 뜨므로 차트로 포커스를 되돌리지 않는다.
                        <MenuItem key="target" onClick={() => runMenuAction(() => onPriceTarget(contextMenu.price!), false)}>
                            {contextMenu.priceText}에 목표가 알림
                        </MenuItem>
                    ),
                    contextMenu?.price != null && (
                        <MenuItem
                            key="copy"
                            onClick={() => runMenuAction(() => {
                                navigator.clipboard?.writeText(String(contextMenu.price)).catch(console.error);
                            })}
                        >
                            가격 복사
                        </MenuItem>
                    ),
                    !atLatest && (
                        <MenuItem key="latest" onClick={() => runMenuAction(() => engineRef.current?.scrollToLatest())}>
                            최근으로 이동
                        </MenuItem>
                    ),
                    candles.length > 0 && (
                        // 입력 창이 포커스를 가져가므로 차트로 되돌리지 않는다.
                        <MenuItem
                            key="date"
                            onClick={() => runMenuAction(
                                openDateJump, false,
                            )}
                        >
                            날짜로 이동…
                        </MenuItem>
                    ),
                    contextMenu?.priceScaled && (
                        <MenuItem key="scale" onClick={() => runMenuAction(() => engineRef.current?.resetPriceScale())}>
                            가격축 원래대로
                        </MenuItem>
                    ),
                    <MenuItem key="image" onClick={() => runMenuAction(saveImage)}>
                        이미지로 저장
                    </MenuItem>,
                    <MenuItem key="fullscreen" onClick={() => runMenuAction(() => changeFullscreen(!fullscreen))}>
                        {fullscreen ? '전체 화면 끝내기' : '전체 화면으로 보기'}
                    </MenuItem>,
                    <MenuItem key="settings" onClick={() => runMenuAction(() => setSettingsOpen(true), false)}>
                        차트 설정
                    </MenuItem>,
                ]}
            </Menu>
            <ChartDrawingListDialog
                open={drawingListOpen}
                onClose={() => setDrawingListOpen(false)}
                onExited={() => {
                    if (!focusChartAfterList.current) return;
                    focusChartAfterList.current = false;
                    containerRef.current?.focus({preventScroll: true});
                }}
                drawings={drawings}
                timeUnit={timeUnit}
                formatPrice={price => engineRef.current?.formatPriceText(price) ?? String(price)}
                timeOfSpot={spot => engineRef.current ? engineRef.current.timeOfSpot(spot) : null}
                onChange={changeDrawing}
                onDelete={id => changeDrawings(drawings.filter(drawing => drawing.id !== id))}
                onDeleteAll={() => changeDrawings([])}
                onShowAll={() => changeDrawings(drawings.map(drawing => drawing.hidden ? {...drawing, hidden: null} : drawing))}
                onSelect={goToDrawing}
            />
            <ChartDrawingCoordinatesDialog
                drawingId={coordinatesId}
                points={coordinatePoints}
                withTime={timeUnit === 'minute'}
                formatPrice={price => engineRef.current?.formatPriceText(price) ?? String(price)}
                onApply={applyCoordinates}
                onClose={() => setCoordinatesId(null)}
            />
            <ChartDateJumpDialog
                open={dateJumpFrom !== null}
                withTime={timeUnit === 'minute'}
                initial={dateJumpFrom?.initial ?? null}
                onClose={() => setDateJumpFrom(null)}
                onSubmitDate={time => {
                    setDateJumpFrom(null);
                    jumpTo(time);
                }}
                onSubmitRange={(from, to) => {
                    setDateJumpFrom(null);
                    jumpTo(from, to);
                }}
            />
            <Stack direction="row" sx={fullscreen ? {flex: 1, minHeight: 0} : undefined}>
                {/* 차트 색은 CSS 변수로 둔다. 캔버스(엔진)와 꾸미기 패널의 색 단추가 같은 값을 쓴다. */}
                <Box
                    sx={(theme) => ({
                        position: 'relative',
                        flexGrow: 1,
                        minWidth: 0,
                        ...chartColorVars(theme),
                    })}
                >
                    {/* 도형을 선택하면 차트 위쪽 가운데에 그 도형의 꾸미기·삭제 패널이 뜬다. */}
                    {selectedDrawing && !tool && !textRequest && (
                        <ChartDrawingStylePanel
                            style={selectedDrawing}
                            colorCount={LINE_COLOR_VARS.length}
                            onChange={changeSelectedStyle}
                            onDelete={() => changeDrawings(drawings.filter(drawing => drawing.id !== selectedId))}
                            locked={selectedDrawing.locked ?? false}
                            onLockChange={locked => changeDrawing(selectedDrawing.id, {locked})}
                            levels={selectedDrawing.type === 'fibonacci'
                                ? (selectedDrawing.levels?.length ? selectedDrawing.levels : FIBONACCI_DEFAULT_LEVELS)
                                : undefined}
                            onLevelsChange={changeSelectedLevels}
                            onEditText={selectedDrawing.type === 'text'
                                ? () => engineRef.current?.editText(selectedDrawing.id)
                                : undefined}
                            onEditCoordinates={selectedDrawing.type !== 'horizontal'
                                ? () => setCoordinatesId(selectedDrawing.id)
                                : undefined}
                            price={selectedDrawing.type === 'horizontal' ? {
                                value: selectedDrawing.price,
                                text: engineRef.current?.formatPriceText(selectedDrawing.price) ?? String(selectedDrawing.price),
                                onCommit: price => {
                                    // 입력 칸이 사라지며 늦게 들어온 경우에도 맞게, 지금 목록에서 그 선을 다시 찾는다.
                                    // 그사이 지워졌으면(다른 차트에서 지움 등) 반영하지 않는다.
                                    const current = drawingsRef.current.find(drawing => drawing.id === selectedDrawing.id);
                                    if (!current || current.type !== 'horizontal') return;
                                    // 잠금은 "옮길 수 없음"이라 입력으로도 옮기지 않는다.
                                    if (current.locked) {
                                        showAlert('잠긴 선이라 가격을 바꿀 수 없습니다. 잠금을 풀고 다시 입력해 주세요.', 'info');
                                        return;
                                    }
                                    const rounded = engineRef.current?.roundPrice(price) ?? price;
                                    if (rounded <= 0 || rounded === current.price) return;
                                    changeDrawings(drawingsRef.current.map(drawing => (
                                        drawing.id === current.id && drawing.type === 'horizontal'
                                            ? {...drawing, price: rounded} : drawing
                                    )));
                                },
                            } : undefined}
                        />
                    )}
                    <Box
                        ref={containerRef}
                        sx={{position: 'relative', width: '100%', height: chartHeight}}
                    />
                    {jumping && (
                        // 날짜로 이동이 과거 구간을 이어 받는 동안의 로딩 표시. 차트 조작은 막지 않는다.
                        <Box
                            sx={{
                                position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                pointerEvents: 'none',
                            }}
                        >
                            <CircularProgress size={32}/>
                        </Box>
                    )}
                    {/* 글자 도형의 입력 칸. 글자가 놓일 자리에 띄우고, 오른쪽 끝에서는 차트 밖으로 나가지 않게 당긴다. */}
                    {textRequest && (
                        <InputBase
                            key={`${textRequest.id}-${textRequest.x}-${textRequest.y}`}
                            autoFocus
                            multiline
                            defaultValue={textRequest.text}
                            placeholder="글자 입력 (Shift+Enter 줄 바꿈)"
                            inputProps={{maxLength: MAX_DRAWING_TEXT_LENGTH, 'aria-label': '차트에 적을 글자'}}
                            onFocus={event => event.target.select()}
                            onBlur={event => closeTextInput(event.target.value)}
                            onKeyDown={event => {
                                if (event.nativeEvent.isComposing) return;     // 한글 조합 중의 Enter 는 확정이 아니다
                                // Enter 는 확정, Shift+Enter 는 줄 바꿈
                                if (event.key === 'Enter' && !event.shiftKey) {
                                    event.preventDefault();
                                    closeTextInput((event.target as HTMLTextAreaElement).value);
                                } else if (event.key === 'Escape') {
                                    closeTextInput();
                                }
                            }}
                            sx={{
                                position: 'absolute',
                                zIndex: 2,
                                left: `min(${textRequest.x}px, calc(100% - ${TEXT_INPUT_WIDTH}px))`,
                                top: textRequest.y,
                                transform: 'translateY(-50%)',
                                width: TEXT_INPUT_WIDTH,
                                px: 1,
                                typography: 'body2',
                                backgroundColor: 'background.paper',
                                border: 1,
                                borderColor: 'primary.main',
                                borderRadius: 1,
                            }}
                        />
                    )}
                </Box>
            </Stack>
        </Box>
    );
};

export default CandleChart;
