import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import CardContent from "@mui/material/CardContent";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Card from "@mui/material/Card";
import Skeleton from "@mui/material/Skeleton";
import {ReactElement, useEffect, useMemo, useState} from "react";
import {Slider, Tooltip} from "@mui/material";
import {CryptoDetailLineChartProps} from "../../components/CryptoDetailLineChart.tsx";
import AssetChart from "../detail/AssetChart.tsx";
import {cryptoCandles as toCandles} from "../detail/chartCandles.ts";
import {candleDecimalsOf, decimalsOf} from "../../lib/chart/scale.ts";
import {fetchCryptoDetail, fetchCryptoStream} from "../../api/crypto/CryptoApi.ts";
import {useRealtimeWebSocket} from "../detail/useRealtimeWebSocket.ts";
import {CryptoChart, CryptoChartType, CryptoDetailReq, CryptoDetailRes} from "../../type/CryptoType.ts";
import {useParams} from "react-router-dom";
import {formatCoinPrice, formatMarketPrice, renderChangeAmount} from "../../components/CustomRender.tsx";
import Alert from "@mui/material/Alert";
import {NO_COIN_MARKET_MESSAGE} from "../../hooks/useOpenCryptoDetail.ts";
import {getServerNow} from "../../lib/serverTime.ts";
import IconButton from "@mui/material/IconButton";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import PriceTargetDialog from "../../components/PriceTargetDialog.tsx";
import FreshnessIndicator from "../../components/FreshnessIndicator.tsx";
import {usePollingQuery} from "../../lib/pollingQuery.ts";
import {parseTradeStamp} from "../../lib/tradeStamp.ts";

interface CryptoTickerData {
    market: string;
    tradePrice: number;
    change: string;
    signedChangeRate: number;
    signedChangePrice: number;
    changeRate: number;
    changePrice: number;
    accTradePrice24h: number;
    accTradeVolume24h: number;
    tradeDateTimeKst: string;
}

interface CryptoRangeProps {
    value: number;
    label: ReactElement;
}

interface CryptoInfoProps {
    // 시가·고가·저가는 오늘 거래가 없으면 null
    openingPrice: number | null;
    highPrice: number | null;
    lowPrice: number | null;
    tradePrice: number;
    prevClosingPrice: number;
    accTradeVolume24h: number;
    accTradePrice24h: number;
}

// 순수 헬퍼들 — 모듈 레벨로 끌어올려 useMemo 의 TDZ 회피.
const trendColor = (change: string): 'up' | 'down' | 'neutral' => {
    if (change === 'RISE') return 'up';
    if (change === 'FALL') return 'down';
    return 'neutral';
};

const chartColor = (change: string) => {
    if (change === 'RISE') return 'red';
    if (change === 'FALL') return 'blue';
    return 'grey';
};

const cryptoDateFormat = (dateTime: string, showTime: boolean) => {
    if (!dateTime) return '';
    // "2026-03-17T14:30:00" 포맷
    if (dateTime.includes('T')) {
        const formatted = dateTime.replace(/-/g, '.').replace('T', ' ');
        return showTime ? formatted.substring(0, 16) : formatted.substring(0, 10);
    }
    // WebSocket "20260318 143000" 포맷
    const cleaned = dateTime.replace(/\s+/g, '');
    if (cleaned.length >= 8) {
        const date = `${cleaned.substring(0, 4)}.${cleaned.substring(4, 6)}.${cleaned.substring(6, 8)}`;
        if (showTime && cleaned.length >= 12) {
            return `${date} ${cleaned.substring(8, 10)}:${cleaned.substring(10, 12)}`;
        }
        return date;
    }
    return dateTime;
};

const DAY_MS = 86_400_000;

/** 업비트의 하루(UTC 자정 = 한국 시각 09:00 시작)로 오늘인지 */
const isUpbitToday = (stamp: number) => Math.floor(stamp / DAY_MS) === Math.floor(getServerNow() / DAY_MS);

// 캔들 하나의 길이. 월봉·연봉은 길이가 일정하지 않아 candleEnd 에서 따로 구한다
const CANDLE_MS: Partial<Record<CryptoChartType, number>> = {
    [CryptoChartType.MINUTE_1]: 60_000,
    [CryptoChartType.MINUTE_3]: 3 * 60_000,
    [CryptoChartType.MINUTE_5]: 5 * 60_000,
    [CryptoChartType.MINUTE_10]: 10 * 60_000,
    [CryptoChartType.MINUTE_30]: 30 * 60_000,
    [CryptoChartType.DAY]: DAY_MS,
    [CryptoChartType.WEEK]: 7 * DAY_MS,
};

/** 업비트 캔들이 끝나는 시각. 월봉·연봉도 업비트의 하루처럼 UTC 로 나뉜다 */
const candleEnd = (start: number, chartType: CryptoChartType) => {
    const length = CANDLE_MS[chartType];
    if (length !== undefined) return start + length;
    const date = new Date(start);
    return chartType === CryptoChartType.MONTH
        ? Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
        : Date.UTC(date.getUTCFullYear() + 1, 0, 1);
};

/** BTC·USDT 가격을 원화로 환산한 추산 금액. 추산이라 100원 이상은 원 단위로 적는다 */
const formatKrwEstimate = (price: number) => price >= 100 ? Math.round(price).toLocaleString() : formatCoinPrice(price);

const formatTradePrice = (price: number, currency: string) => {
    if (currency !== 'KRW') {
        return `${price.toLocaleString(undefined, {maximumFractionDigits: currency === 'BTC' ? 8 : 2})} ${currency}`;
    }
    if (price >= 1_000_000_000_000) {
        return (price / 1_000_000_000_000).toFixed(1) + '조';
    } else if (price >= 100_000_000) {
        return (price / 100_000_000).toFixed(0) + '억';
    } else if (price >= 10_000) {
        return (price / 10_000).toFixed(0) + '만';
    }
    return price.toLocaleString();
};

const INITIAL_CHART_DATA: CryptoDetailLineChartProps = {
    id: '-',
    title: '-',
    value: '-',
    changeRate: '0',
    changePrice: 0,
    interval: '-',
    trend: 'neutral',
    seriesData: [
        {
            id: 'crypto',
            showMark: false,
            curve: 'linear',
            area: true,
            stackOrder: 'ascending',
            color: 'grey',
            data: []
        }
    ],
    barDataList: [],
    dateList: []
};

const INITIAL_INFO: CryptoInfoProps = {
    openingPrice: 0,
    highPrice: 0,
    lowPrice: 0,
    tradePrice: 0,
    prevClosingPrice: 0,
    accTradeVolume24h: 0,
    accTradePrice24h: 0,
};

/** 최저가~최고가 사이의 현재가 위치. 둘이 같으면(하루 한 번 거래 등) 위치를 정할 수 없어 값만 적는다 */
const PriceRange = ({range, value}: {range: CryptoRangeProps[], value: number}) => (
    range[0].value === range[1].value ? (
        <Stack direction="row" sx={{justifyContent: 'space-between', typography: 'body2', color: 'text.secondary'}}>
            {range.map((item, index) => <Box key={index}>{item.label}</Box>)}
        </Stack>
    ) : (
        <Slider
            aria-label="Custom marks"
            track={false}
            value={value}
            valueLabelDisplay="auto"
            disabled
            max={range[1].value}
            min={range[0].value}
            marks={range}
        />
    )
);

const CryptoDetail = () => {
    const { id } = useParams();
    const market = id || "";

    const [req, setReq] = useState<CryptoDetailReq>({
        chartType: CryptoChartType.DAY
    });

    // 목표가 알림 창. price: 차트 우클릭으로 연 경우 미리 채울 가격, 머리의 종 버튼으로 열면 null
    const [priceTarget, setPriceTarget] = useState<{price: number | null} | null>(null);

    const {data: result, isLoading, lastUpdated, pollError, refetch} = usePollingQuery<CryptoDetailRes>(
        ['cryptoDetail', market, req.chartType],
        (config) => fetchCryptoDetail(market, req, config),
    );
    const loading = isLoading;
    // 어느 마켓에도 없는 코인은 가격 없이 온다
    const detail = result?.cryptoInfo?.tradePrice != null ? result : null;
    const noMarket = Boolean(result) && !detail;

    type LivePrice = {
        tradePrice: number;
        signedChangeRate: number;
        signedChangePrice: number;
        change: string;
        accTradeVolume24h: number;
        accTradePrice24h: number;
        tradeDateTimeKst: string;
        stamp: number;
    };
    const [livePrice, setLivePrice] = useState<LivePrice | null>(null);
    const updateIfNewer = (incoming: LivePrice) =>
        setLivePrice(prev => (!prev || incoming.stamp > prev.stamp) ? incoming : prev);

    // BTC·USDT 1개의 원화 가격 (원화 추산용). 원화 마켓이면 null
    const [krwRate, setKrwRate] = useState<number | null>(null);

    // 실제로 거래되는 마켓. 원화 마켓에 없는 코인은 KRW-XXX 로 열어도 서버가 BTC-XXX·USDT-XXX 를 찾아 준다.
    // 주기를 바꿔 다시 조회하는 동안에도 실시간 연결과 차트가 이어지게 들고 있는다.
    const [tradeMarket, setTradeMarket] = useState(market);
    // 첫 응답으로 거래 마켓이 확정됐는지. 그 전에는 원화 마켓에 없는 코인인지 알 수 없다
    const [marketReady, setMarketReady] = useState(false);
    // 마켓이 확정되기 전에 조회가 실패한 적이 있는지. pollError 는 다시 조회할 때마다 풀려서 따로 기억한다
    const [firstLoadFailed, setFirstLoadFailed] = useState(false);
    const [prevMarket, setPrevMarket] = useState(market);
    if (market !== prevMarket) {
        setPrevMarket(market);
        setTradeMarket(market);
        setMarketReady(false);
        setFirstLoadFailed(false);
        setLivePrice(null);
        setKrwRate(null);
        setPriceTarget(null);
    } else if (detail?.cryptoInfo.market && detail.cryptoInfo.market !== tradeMarket) {
        setTradeMarket(detail.cryptoInfo.market);
        setMarketReady(true);
        setLivePrice(null);
        setPriceTarget(null);
    } else if (detail && !marketReady) {
        setMarketReady(true);
    } else if (pollError && !result && !marketReady && !firstLoadFailed) {
        setFirstLoadFailed(true);
        setPriceTarget(null);
    }
    const currency = tradeMarket.split('-')[0];
    const krwMarket = currency === 'KRW';

    useEffect(() => {
        if (!detail || detail.cryptoInfo.tradePrice === null) return;
        const c = detail.cryptoInfo;
        setKrwRate(c.krwRate ?? null);
        updateIfNewer({
            tradePrice: detail.cryptoInfo.tradePrice,
            signedChangeRate: c.signedChangeRate,
            signedChangePrice: c.signedChangePrice,
            change: c.change,
            accTradeVolume24h: c.accTradeVolume24h,
            accTradePrice24h: c.accTradePrice24h,
            tradeDateTimeKst: c.tradeDateTimeKst,
            stamp: parseTradeStamp(c.tradeDateTimeKst),
        });
        // 새 거래가 없어도 24시간 거래량·거래대금은 시간이 지나며 줄어든다. 거래가 뜸한 BTC·USDT 마켓은 조회한 값으로 맞춘다.
        if (!krwMarket) {
            // 조회하는 사이 실시간으로 더 새로운 체결을 받았으면 그 값을 그대로 둔다
            const stamp = parseTradeStamp(c.tradeDateTimeKst);
            setLivePrice(prev => prev && stamp >= prev.stamp ? {
                ...prev,
                accTradeVolume24h: c.accTradeVolume24h,
                accTradePrice24h: c.accTradePrice24h,
            } : prev);
        }
    }, [detail]);

    // 폴링 결과 → base chartData (useMemo)
    const baseChartData = useMemo<CryptoDetailLineChartProps>(() => {
        if (!detail) return INITIAL_CHART_DATA;
        try {
            const {cryptoInfo, chartList} = detail;

            let dateList: string[];
            let lineData: number[];
            let barDataList: number[];

            switch (req.chartType) {
                case CryptoChartType.MINUTE_1:
                case CryptoChartType.MINUTE_3:
                case CryptoChartType.MINUTE_5:
                case CryptoChartType.MINUTE_10:
                case CryptoChartType.MINUTE_30: {
                    dateList = chartList.map((item: CryptoChart) => cryptoDateFormat(item.dt, true));
                    lineData = chartList.map((item: CryptoChart) => item.tradePrice);
                    barDataList = chartList.map((item: CryptoChart) => item.candleAccTradeVolume);
                    break;
                }
                case CryptoChartType.DAY:
                case CryptoChartType.WEEK:
                case CryptoChartType.MONTH:
                case CryptoChartType.YEAR: {
                    dateList = chartList.map((item: CryptoChart) => cryptoDateFormat(item.dt, false));
                    lineData = chartList.map((item: CryptoChart) => item.tradePrice);
                    barDataList = chartList.map((item: CryptoChart) => item.candleAccTradeVolume);
                    break;
                }
                default:
                    return INITIAL_CHART_DATA;
            }

            const today = cryptoDateFormat(cryptoInfo.tradeDateTimeKst, true);

            return {
                id: cryptoInfo.market,
                title: cryptoInfo.koreanName,
                value: formatMarketPrice(cryptoInfo.tradePrice ?? 0, currency),
                changeRate: (cryptoInfo.signedChangeRate * 100).toFixed(2),
                changePrice: cryptoInfo.signedChangePrice,
                interval: today,
                trend: trendColor(cryptoInfo.change),
                seriesData: [
                    {
                        id: cryptoInfo.market,
                        showMark: false,
                        curve: 'linear',
                        area: true,
                        stackOrder: 'ascending',
                        color: chartColor(cryptoInfo.change),
                        data: lineData,
                    }
                ],
                barDataList: barDataList,
                dateList: dateList
            } as CryptoDetailLineChartProps;
        } catch (error) {
            console.error(error);
            return INITIAL_CHART_DATA;
        }
    }, [detail, req.chartType, currency]);

    // BTC·USDT 마켓은 며칠씩 거래가 없는 코인이 많다. 그때 업비트는 마지막 거래일의 등락률·시가·고가·저가를 그대로 주므로,
    // 오늘 값으로 보이지 않게 등락은 0%, 시가·고가·저가는 없는 것으로 본다. 전일 종가는 마지막 거래가와 같다.
    const infoToday = krwMarket || !detail || isUpbitToday(parseTradeStamp(detail.cryptoInfo.tradeDateTimeKst));
    const priceToday = krwMarket || !livePrice || isUpbitToday(livePrice.stamp);

    // 며칠 만의 첫 체결이 실시간으로 오면, 시가·고가·저가와 새 캔들도 1분 주기를 기다리지 않고 바로 받는다
    const firstTradeToday = livePrice !== null && priceToday && !infoToday;
    useEffect(() => {
        if (firstTradeToday) refetch();
    }, [firstTradeToday, refetch]);

    // 폴링 결과 → base info
    const baseInfo = useMemo<CryptoInfoProps>(() => {
        if (!detail) return INITIAL_INFO;
        const {cryptoInfo} = detail;
        const tradePrice = cryptoInfo.tradePrice ?? 0;
        return {
            openingPrice: infoToday ? cryptoInfo.openingPrice : null,
            highPrice: infoToday ? cryptoInfo.highPrice : null,
            lowPrice: infoToday ? cryptoInfo.lowPrice : null,
            tradePrice,
            prevClosingPrice: infoToday ? cryptoInfo.prevClosingPrice : tradePrice,
            accTradeVolume24h: cryptoInfo.accTradeVolume24h,
            accTradePrice24h: cryptoInfo.accTradePrice24h,
        };
    }, [detail, infoToday]);

    // dayRange — WS 갱신 없음, 단순 useMemo
    const dayRange = useMemo<CryptoRangeProps[]>(() => {
        if (!detail) {
            return [
                {value: 0, label: <p>당일 최저가 <br />0</p>},
                {value: 0, label: <p>당일 최고가 <br />0</p>},
            ];
        }
        const {cryptoInfo} = detail;
        return [
            {
                value: cryptoInfo.lowPrice,
                label: <p>당일 최저가 <br />{formatMarketPrice(cryptoInfo.lowPrice, currency)}</p>
            },
            {
                value: cryptoInfo.highPrice,
                label: <p>당일 최고가 <br />{formatMarketPrice(cryptoInfo.highPrice, currency)}</p>
            }
        ];
    }, [detail, currency]);

    // yearRange — WS 갱신 없음, 단순 useMemo
    const yearRange = useMemo<CryptoRangeProps[]>(() => {
        if (!detail) {
            return [
                {value: 0, label: <p>52주 최저가 <br />0</p>},
                {value: 0, label: <p>52주 최고가 <br />0</p>},
            ];
        }
        const {cryptoInfo} = detail;
        return [
            {
                value: cryptoInfo.lowest52WeekPrice,
                label: <p>52주 최저가 <br />{formatMarketPrice(cryptoInfo.lowest52WeekPrice, currency)}</p>
            },
            {
                value: cryptoInfo.highest52WeekPrice,
                label: <p>52주 최고가 <br />{formatMarketPrice(cryptoInfo.highest52WeekPrice, currency)}</p>
            }
        ];
    }, [detail, currency]);

    // 최종 chartData / info = base (chart series 등) + livePrice (실시간 헤더 필드) 머지
    const chartData = useMemo<CryptoDetailLineChartProps>(() => {
        if (!livePrice) return baseChartData;
        return {
            ...baseChartData,
            value: formatMarketPrice(livePrice.tradePrice, currency),
            changeRate: priceToday ? (livePrice.signedChangeRate * 100).toFixed(2) : '0.00',
            changePrice: priceToday ? livePrice.signedChangePrice : 0,
            trend: priceToday ? trendColor(livePrice.change) : 'neutral',
            interval: cryptoDateFormat(livePrice.tradeDateTimeKst, true),
        };
    }, [baseChartData, livePrice, currency, priceToday]);

    const info = useMemo<CryptoInfoProps>(() => {
        if (!livePrice) return baseInfo;
        return {
            ...baseInfo,
            tradePrice: livePrice.tradePrice,
            accTradeVolume24h: livePrice.accTradeVolume24h,
            accTradePrice24h: livePrice.accTradePrice24h,
        };
    }, [baseInfo, livePrice]);

    // WebSocket 라이프사이클 — 24시간 거래라 시장 시간 체크 불필요. useRealtimeWebSocket 훅이 연결/정리 처리.
    useRealtimeWebSocket({
        subscriptionKey: tradeMarket,
        // 서버의 업비트 연결은 하나라, 없는 마켓을 구독하면 다른 화면의 코인 실시간까지 멈춘다. 그래서 마켓이 확정된 뒤 구독한다.
        // 첫 조회가 실패했을 때는 전처럼 주소의 마켓으로 구독하고, 조회가 되면 확정된 마켓으로 바꾼다.
        enabled: !noMarket && (marketReady || firstLoadFailed),
        // BTC·USDT 마켓은 원화 추산도 따라 움직이게 그 화폐의 원화 시세를 함께 받는다
        streamFn: () => fetchCryptoStream(krwMarket ? [tradeMarket] : [tradeMarket, `KRW-${currency}`]),
        onMessage: (event) => {
            const data = JSON.parse(event.data);
            if (data.type !== "CRYPTO_TICKER" || !data.data) return;

            const ticker: CryptoTickerData = data.data;
            if (!krwMarket && ticker.market === `KRW-${currency}`) {
                setKrwRate(ticker.tradePrice);
                return;
            }
            // 현재 상세 페이지의 코인만 업데이트
            if (ticker.market !== tradeMarket) return;

            updateIfNewer({
                tradePrice: ticker.tradePrice,
                signedChangeRate: ticker.signedChangeRate,
                signedChangePrice: ticker.signedChangePrice,
                change: ticker.change,
                accTradeVolume24h: ticker.accTradeVolume24h,
                accTradePrice24h: ticker.accTradePrice24h,
                tradeDateTimeKst: ticker.tradeDateTimeKst,
                stamp: parseTradeStamp(ticker.tradeDateTimeKst),
            });
        },
    });

    // 차트 캔들. 실시간 체결가는 차트(AssetChart)가 마지막 캔들에만 반영하고, 새 캔들은 주기적 조회로 받는다.
    // (코인 캔들은 거래소가 정한 시각에 나뉘므로, 화면에서 새 캔들을 직접 만들지 않는다.)
    const candleList = useMemo(() => toCandles(detail?.chartList ?? []), [detail]);
    // 거래가 뜸한 BTC·USDT 마켓은 마지막 캔들이 며칠 전일 수 있다. 그 뒤의 새 체결을 지난 캔들에 넣으면 그날 고가·저가가 틀어지므로,
    // 마지막 캔들의 기간 안에 있는 체결만 반영한다. 새 캔들은 다음 조회(1분 안)에서 받는다.
    const lastCandleTime = candleList[candleList.length - 1]?.time;
    const liveInLastCandle = krwMarket || !livePrice || lastCandleTime === undefined
        || livePrice.stamp < candleEnd(lastCandleTime, req.chartType);
    // 목표가 알림 창이 받을 소수 자릿수: 차트에 적히는 가격 자릿수(최근 캔들과 실시간 체결가)와 같게 둔다.
    const livePriceValue = livePrice?.tradePrice;
    const targetDecimals = useMemo(
        () => Math.max(candleDecimalsOf(candleList), livePriceValue === undefined ? 0 : decimalsOf(livePriceValue)),
        [candleList, livePriceValue],
    );

    const labelColors = {
        up: 'error' as const,
        down: 'info' as const,
        neutral: 'default' as const,
    };

    const color = labelColors[chartData.trend];
    const trendValues = {
        up: `+${chartData.changeRate}%`,
        down: `${chartData.changeRate}%`,
        neutral: `${chartData.changeRate}%`
    };
    const priceText = (price: number | null) => price === null ? '-' : formatMarketPrice(price, currency);

    if (noMarket) {
        return (
            <Box sx={{ width: '100%', maxWidth: { sm: '100%', md: 'var(--page-max-width)' } }}>
                <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
                    암호화폐 상세
                </Typography>
                <Alert severity="info">{NO_COIN_MARKET_MESSAGE}</Alert>
            </Box>
        );
    }

    return (
        <Box sx={{ width: '100%', maxWidth: { sm: '100%', md: 'var(--page-max-width)' } }}>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 2, gap: 2 }}>
                <Typography component="h2" variant="h6">
                    암호화폐 상세
                </Typography>
                <Box sx={{ flex: 1 }}/>
                {/* 날짜·시각은 여기 한 곳에만 표시한다. 마지막 체결 시각 + "기준" */}
                <FreshnessIndicator
                    lastUpdated={lastUpdated}
                    error={pollError}
                    label={loading || !chartData.interval || chartData.interval === '-' ? undefined : chartData.interval}
                />
            </Box>
            <Grid
                container
                spacing={2}
                columns={12}
                sx={{ mb: (theme) => theme.spacing(2) }}
            >
                <Grid size={{ xs: 12, md: 12 }}>
                    <Card variant="outlined" sx={{ width: '100%' }}>
                        <CardContent>
                            <Box sx={{display: 'flex', alignItems: 'center', justifyContent: 'space-between'}}>
                                <Typography component="h2" variant="subtitle2" gutterBottom>
                                    {loading ? <Skeleton width={120}/> : krwMarket ? chartData.title : `${chartData.title} · ${currency} 마켓`}
                                </Typography>
                                {/* 목표가 알림은 원화 마켓만 확인하므로, BTC·USDT 마켓에서는 등록하지 못하게 숨긴다.
                                    첫 조회가 실패해 어느 마켓인지 모를 때도 조회가 될 때까지 숨긴다 */}
                                {krwMarket && (marketReady || !firstLoadFailed) && (
                                    <Tooltip title="목표가 알림">
                                        <IconButton size="small" onClick={() => setPriceTarget({price: null})} sx={{mb: "3px"}}>
                                            <NotificationsActiveIcon fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                )}
                            </Box>
                            <Stack sx={{ justifyContent: 'space-between' }}>
                                <Stack
                                    direction="row"
                                    sx={{
                                        alignContent: { xs: 'center', sm: 'flex-start' },
                                        alignItems: 'center',
                                        gap: 1,
                                    }}
                                >
                                    <Typography variant="h4" component="p">
                                        {loading ? <Skeleton width={160}/> : chartData.value}
                                    </Typography>
                                    {krwMarket && (loading ? <Skeleton width={80}/> : renderChangeAmount(chartData.changePrice, '원', true))}
                                    {loading
                                        ? <Skeleton variant="rounded" width={60} height={24}/>
                                        : <Chip size="small" color={color} label={trendValues[chartData.trend]} />}
                                    {!krwMarket && !loading && (
                                        <Typography variant="caption" sx={{color: 'text.secondary'}}>{currency} 기준</Typography>
                                    )}
                                </Stack>
                                {!krwMarket && (
                                    <Typography variant="body2" sx={{color: 'text.secondary', mt: 0.5}}>
                                        {loading ? <Skeleton width={120}/>
                                            : krwRate === null ? '-' : `약 ${formatKrwEstimate(info.tradePrice * krwRate)}원 (추산)`}
                                    </Typography>
                                )}
                            </Stack>
                        </CardContent>
                        <AssetChart
                            market="CRYPTO"
                            code={tradeMarket}
                            chartType={req.chartType}
                            onChartTypeChange={chartType => setReq({...req, chartType: chartType as CryptoChartType})}
                            candles={candleList}
                            livePrice={liveInLastCandle ? livePrice?.tradePrice : undefined}
                            liveStamp={livePrice?.stamp}
                            loading={loading}
                            onPriceTarget={krwMarket ? price => setPriceTarget({price}) : undefined}
                        />
                    </Card>
                </Grid>
            </Grid>
            <Grid
                container
                spacing={2}
                columns={12}
                sx={{ mb: (theme) => theme.spacing(2) }}
            >
                <Grid size={{ xs: 12, md: 8 }}>
                    <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
                        상세 정보
                    </Typography>
                    <Card variant="outlined" sx={{ width: '100%' }}>
                        <CardContent>
                            <Grid container spacing={2}>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        시가
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : priceText(info.openingPrice)}
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        현재가
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : priceText(info.tradePrice)}
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        고가
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : priceText(info.highPrice)}
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        저가
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : priceText(info.lowPrice)}
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        전일 종가
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : priceText(info.prevClosingPrice)}
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        거래량 (24h)
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : info.accTradeVolume24h.toLocaleString()}
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h2" variant="subtitle2" gutterBottom fontWeight={600}>
                                        거래대금 (24h)
                                    </Typography>
                                </Grid>
                                <Grid size={{xs: 12, md: 3}}>
                                    <Typography component="h3" variant="subtitle2" gutterBottom>
                                        {loading ? <Skeleton width={100}/> : formatTradePrice(info.accTradePrice24h, currency)}
                                    </Typography>
                                </Grid>
                            </Grid>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid size={{ xs: 12, md: 4 }}>
                    <Typography component="h2" variant="h6" sx={{ mb: 2 }}>
                        시세 범위
                    </Typography>
                    <Card variant="outlined" sx={{ width: '100%', overflow: 'visible' }}>
                        {loading ? (
                            <>
                                <CardContent sx={{ px: 5, height: 100 }}>
                                    <Skeleton variant="rectangular" height={40} sx={{mt: 3, borderRadius: 1}}/>
                                </CardContent>
                                <CardContent sx={{ px: 5, height: 100 }}>
                                    <Skeleton variant="rectangular" height={40} sx={{mt: 3, borderRadius: 1}}/>
                                </CardContent>
                            </>
                        ) : (
                            <>
                                <CardContent sx={{ overflow: 'visible', px: 5, height: 100 }}>
                                    {infoToday
                                        ? <PriceRange range={dayRange} value={info.tradePrice}/>
                                        : <Typography variant="body2" color="text.secondary">오늘 거래 없음</Typography>}
                                </CardContent>
                                <CardContent sx={{ overflow: 'visible', px: 5, height: 100 }}>
                                    <PriceRange range={yearRange} value={info.tradePrice}/>
                                </CardContent>
                            </>
                        )}
                    </Card>
                </Grid>
            </Grid>
            <PriceTargetDialog
                // 마켓이 확정되기 전에 누르면, 원화 마켓으로 확인된 뒤에 연다
                open={marketReady && krwMarket && priceTarget !== null}
                onClose={() => setPriceTarget(null)}
                initialPrice={priceTarget?.price}
                // 차트 우클릭 가격이 이 화면의 캔들보다 자릿수가 많으면(이어 받은 과거 구간 등) 그 자릿수까지 받아 반올림하지 않는다.
                priceDecimals={Math.max(targetDecimals, priceTarget?.price == null ? 0 : decimalsOf(priceTarget.price))}
                assetType="CRYPTO"
                assetCode={tradeMarket}
                assetName={chartData.title}
                // 머리의 현재가 표기(chartData.value)는 쉼표가 들어가고 소수 자릿수를 줄인 글자라, 체결가를 그대로 넘긴다.
                currentPrice={String(livePrice?.tradePrice ?? result?.cryptoInfo?.tradePrice ?? '')}
            />
        </Box>
    )
}

export default CryptoDetail;
