export interface CryptoListItem {
    market: string,
    koreanName: string,
    englishName: string,
    tradePrice: number,
    change: string,
    changeRate: number,
    changePrice: number,
    signedChangeRate: number,
    signedChangePrice: number,
    accTradePrice24h: number,
    accTradeVolume24h: number,
    highest52WeekPrice: number,
    highest52WeekDate: string,
    lowest52WeekPrice: number,
    lowest52WeekDate: string,
    tradeDateTimeKst: string,
    chartMinuteList: Array<CryptoChartMinute>,
}

export interface CryptoChartMinute {
    tradePrice: number,
    candleDateTimeKst: string,
    // 카드를 캔들로 그릴 때 쓴다
    openingPrice?: number | null,
    highPrice?: number | null,
    lowPrice?: number | null,
}

export interface CryptoDetailReq {
    chartType: CryptoChartType,
}

export enum CryptoChartType {
    MINUTE_1 = "MINUTE_1",
    MINUTE_3 = "MINUTE_3",
    MINUTE_5 = "MINUTE_5",
    MINUTE_10 = "MINUTE_10",
    MINUTE_30 = "MINUTE_30",
    DAY = "DAY",
    WEEK = "WEEK",
    MONTH = "MONTH",
    YEAR = "YEAR",
}

export interface CryptoChart {
    dt: string,
    tradePrice: number,
    openingPrice: number,
    highPrice: number,
    lowPrice: number,
    candleAccTradeVolume: number,
    candleAccTradePrice: number,
}

export interface CryptoRankItem {
    market: string,
    koreanName: string,
    englishName: string,
    tradePrice: number,
    signedChangePrice: number,
    signedChangeRate: number,
    change: string,
    accTradePrice24h: number,
    accTradeVolume24h: number,
    highPrice: number,
    lowPrice: number,
    prevClosingPrice: number,
    warning: boolean,
}

/** 코인 검색 결과 하나 */
export interface CryptoSearchItem {
    market: string,         // 저장·이동에 쓰는 코드. 원화 마켓에 없는 코인도 KRW-XXX
    tradeMarket: string,    // 실제로 거래되는 마켓(화면에 보이는 코드). 원화 마켓에 없는 코인은 BTC-XXX·USDT-XXX
    koreanName: string,
    englishName: string,
}

export interface FearGreedItem {
    value: number,
    classification: string,
    date: string,
}

/** useCryptoHoldingStream 훅의 buffer entry — stream 으로 들어오는 부분 갱신값. */
export interface CryptoHoldingBuffer {
    curPrc?: string;
}

/** 가격은 모두 market 의 거래 화폐(KRW·BTC·USDT) 단위 */
export interface CryptoDetailInfo {
    market: string | null,      // 실제로 조회한 마켓. 원화 마켓에 없는 코인은 요청한 KRW-XXX 대신 BTC-XXX·USDT-XXX
    koreanName: string | null,
    englishName: string | null,
    tradePrice: number | null,  // null 이면 어느 마켓에도 없는 코인
    openingPrice: number,
    highPrice: number,
    lowPrice: number,
    prevClosingPrice: number,
    change: string,
    signedChangeRate: number,
    signedChangePrice: number,
    accTradePrice24h: number,
    accTradeVolume24h: number,
    highest52WeekPrice: number,
    highest52WeekDate: string | null,
    lowest52WeekPrice: number,
    lowest52WeekDate: string | null,
    tradeDateTimeKst: string,
    krwRate?: number | null,    // 거래 화폐 1개의 원화 가격 (원화 추산용). BTC·USDT 마켓만 값 존재
}

export interface FearGreedRes {
    current: FearGreedItem,
    history: FearGreedItem[],
}

export interface CryptoListRes {
    cryptoList: CryptoListItem[],
    fearGreed: FearGreedRes,
}

export interface CryptoDetailRes {
    cryptoInfo: CryptoDetailInfo,
    chartList: CryptoChart[],
}
