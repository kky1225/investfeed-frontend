import type {ComparisonAlign} from "../../lib/chart/comparison.ts";
import type {
    ChartComparisonSource, ComparisonMarket, ComparisonTarget,
} from "../../components/chart/useChartComparisons.ts";
import type {CandlePage} from "../../components/chart/useCandleHistory.ts";
import {fetchStockCandles, fetchStockSearch} from "../../api/stock/StockApi.ts";
import {fetchUsStockDetail, fetchUsStockSearch} from "../../api/usStock/UsStockApi.ts";
import {fetchCryptoDetail, fetchCryptoSearch} from "../../api/crypto/CryptoApi.ts";
import type {StockCandleRes, StockChartType} from "../../type/StockType.ts";
import type {UsStockChartType, UsStockDetailRes} from "../../type/UsStockType.ts";
import type {CryptoChartType, CryptoDetailRes, CryptoSearchItem} from "../../type/CryptoType.ts";
import {fetchIndexDetail, fetchIndexList} from "../../api/index/IndexApi.ts";
import type {IndexChartType, IndexDetailRes, IndexListRes} from "../../type/IndexType.ts";
import {fetchCommodityCandles, fetchCommodityList} from "../../api/commodity/CommodityApi.ts";
import type {CommodityListRes} from "../../type/CommodityType.ts";
import {requireOk} from "../../lib/apiResponse.ts";
import {cryptoCandles, indexCandles, kiwoomCandles, type KiwoomChartRow} from "./chartCandles.ts";

// 종목 비교에 쓰는 검색과 캔들 조회. 국내 주식·미국 주식·코인·지수·원자재의 주기 이름이 같아(DAY, WEEK …) 그대로 넘긴다.

// 주기 → 캔들을 맞추는 기준. 여기에 없는 주기(분봉)는 캔들 시각으로 맞춘다
const ALIGN_BY: Record<string, ComparisonAlign | undefined> = {
    DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year',
};

type ListedMarket = 'INDEX' | 'COMMODITY';

const loadList = async (market: ListedMarket): Promise<ComparisonTarget[]> => {
    if (market === 'INDEX') {
        const found = requireOk<IndexListRes | null>(await fetchIndexList({skipGlobalError: true}), '지수 목록 조회');
        return (found?.indexList ?? []).map(item => ({market, code: item.indsCd, name: item.indsNm}));
    }
    const found = requireOk<CommodityListRes | null>(
        await fetchCommodityList({skipGlobalError: true}), '원자재 목록 조회',
    );
    return (found?.commodityList ?? []).map(item => ({market, code: item.stkCd, name: item.stkNm}));
};

// 지수·원자재 목록(이름·코드). 목록 조회는 시세까지 함께 받아 무거워서, 비교 칸이 열릴 때마다 받지 않고
// 페이지를 새로 열기 전까지 한 번 받은 것을 쓴다. 실패했거나 빈 목록이면 두지 않고 다음에 다시 받는다
const listCache: Partial<Record<ListedMarket, Promise<ComparisonTarget[]>>> = {};

const cachedList = (market: ListedMarket): Promise<ComparisonTarget[]> => {
    const cached = listCache[market];
    if (cached) return cached;
    const loading = loadList(market).then(
        list => {
            if (!list.length && listCache[market] === loading) delete listCache[market];
            return list;
        },
        error => {
            if (listCache[market] === loading) delete listCache[market];
            throw error;
        },
    );
    listCache[market] = loading;
    return loading;
};

const search = async (market: ComparisonMarket, keyword: string): Promise<ComparisonTarget[]> => {
    if (market === 'STOCK') {
        const found = requireOk<{ stkCd: string, stkNm: string }[] | null>(await fetchStockSearch(keyword), '종목 검색');
        return (found ?? []).map(item => ({market, code: item.stkCd, name: item.stkNm}));
    }
    if (market === 'US_STOCK') {
        const found = requireOk<{ stkCd: string, stkNm: string, stexTp?: string }[] | null>(
            await fetchUsStockSearch(keyword), '미국 종목 검색',
        );
        return (found ?? []).map(item => ({market, code: item.stkCd, name: item.stkNm, exchange: item.stexTp}));
    }
    if (market === 'INDEX' || market === 'COMMODITY') {
        // 지수·원자재는 수가 적어 전체 목록에서 고른다. 검색어가 있으면 이름·코드로 거른다.
        return (await cachedList(market))
            .filter(target => !keyword || target.name.includes(keyword) || target.code.includes(keyword));
    }
    // 원화 마켓에 없는 코인은 상세 차트처럼 BTC·USDT 가격 그대로 비교하므로, 코드도 그 마켓으로 두고 이름에 밝힌다
    const found = requireOk<CryptoSearchItem[] | null>(await fetchCryptoSearch(keyword), '코인 검색');
    return (found ?? []).map(item => ({
        market,
        code: item.tradeMarket,
        name: item.tradeMarket === item.market
            ? item.koreanName : `${item.koreanName} · ${item.tradeMarket.split('-')[0]} 마켓`,
    }));
};

/** 과거를 이어 받는 조회가 없는 종류는 상세 조회가 주는 구간이 전부다. */
const singlePage = (candles: CandlePage['candles']): CandlePage => ({candles, nextCursor: null});

const fetchPage = async (chartType: string, target: ComparisonTarget, cursor: string | null): Promise<CandlePage> => {
    if (target.market === 'STOCK') {
        const page = requireOk<StockCandleRes>(
            await fetchStockCandles(
                target.code, {chartType: chartType as StockChartType, cursor: cursor ?? undefined}, {skipGlobalError: true},
            ),
            '비교 종목 차트 조회',
        );
        return {candles: kiwoomCandles(page.candles), nextCursor: page.nextCursor ?? null};
    }
    if (target.market === 'US_STOCK') {
        const detail = requireOk<UsStockDetailRes>(
            await fetchUsStockDetail(
                target.code, {stexTp: target.exchange ?? '', chartType: chartType as UsStockChartType}, {skipGlobalError: true},
            ),
            '비교 종목 차트 조회',
        );
        return singlePage(kiwoomCandles(detail.chartList ?? []));
    }
    if (target.market === 'INDEX') {
        const detail = requireOk<IndexDetailRes>(
            await fetchIndexDetail(target.code, {chart_type: chartType as IndexChartType}, {skipGlobalError: true}),
            '비교 지수 차트 조회',
        );
        return singlePage(indexCandles(detail.chartList ?? []));
    }
    if (target.market === 'COMMODITY') {
        // 캔들만 받는 조회를 쓴다. 분봉은 당일 것만 있어 서버가 이어 받을 키를 주지 않는다
        const page = requireOk<{ candles: KiwoomChartRow[], nextCursor?: string | null }>(
            await fetchCommodityCandles(
                target.code, {chartType, cursor: cursor ?? undefined}, {skipGlobalError: true},
            ),
            '비교 원자재 차트 조회',
        );
        return {candles: kiwoomCandles(page.candles), nextCursor: page.nextCursor ?? null};
    }
    const detail = requireOk<CryptoDetailRes>(
        await fetchCryptoDetail(target.code, {chartType: chartType as CryptoChartType}, {skipGlobalError: true}),
        '비교 코인 차트 조회',
    );
    return singlePage(cryptoCandles(detail.chartList ?? []));
};

/**
 * 상세 화면의 차트에 넘길 종목 비교 조회.
 * market: 보고 있는 화면의 종류, chartType: 지금 주기(MINUTE_5, DAY …),
 * selfCode: 보고 있는 종목의 코드(차트의 저장 기준과 다를 때만),
 * blocked: 조회 권한이 없는 종류. 버튼은 그대로 두고 조회 없이 빈 목록을 준다
 * (권한 없는 조회는 서버가 403 으로 막고, 그러면 권한 없음 창이 떠 보던 화면을 벗어난다).
 * 일봉·주봉·월봉·연봉은 종류를 섞어 비교하고, 분봉은 거래 시간이 달라 같은 종류끼리만 비교한다.
 */
export const createComparisonSource = (
    market: ComparisonMarket, chartType: string, selfCode?: string, blocked: ComparisonMarket[] = [],
): ChartComparisonSource => {
    const align = ALIGN_BY[chartType] ?? 'time';
    return {
        market,
        selfCode,
        mixed: align !== 'time',
        align,
        search: async (target, keyword) => (blocked.includes(target) ? [] : search(target, keyword)),
        // 더해 둔 뒤에 권한이 빠진 경우에도 조회하지 않는다.
        fetchPage: async (target, cursor) => (
            blocked.includes(target.market) ? singlePage([]) : fetchPage(chartType, target, cursor)
        ),
    };
};
