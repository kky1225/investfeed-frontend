export interface StockGridRow {
    id: string;
    rank: string;
    stkNm: string;
    fluRt: string;
    curPrc: string;
    trdePrica: string;
    mrktNm?: string; // 시장명
}

export interface StockDetailReq {
    chartType: StockChartType
}

export enum StockChartType {
    MINUTE_1 = "MINUTE_1",
    MINUTE_3 = "MINUTE_3",
    MINUTE_5 = "MINUTE_5",
    MINUTE_10 = "MINUTE_10",
    MINUTE_15 = "MINUTE_15",
    MINUTE_30 = "MINUTE_30",
    MINUTE_60 = "MINUTE_60",
    DAY = "DAY",
    WEEK = "WEEK",
    MONTH = "MONTH",
    YEAR = "YEAR"
}

export interface StockCandleReq {
    chartType: StockChartType,
    cursor?: string,    // 앞선 응답의 nextCursor. 없으면 가장 최근 구간부터
}

/** 하루의 순매수 금액(원). 순매수 수량 × 그날 종가. 순매도면 음수 */
export interface StockInvestorFlow {
    dt: string,             // yyyyMMdd
    frgnrInvsrAmt: number,  // 외국인
    penfndEtcAmt: number,   // 연기금등
}

/** 차트 수급 지표의 일별 순매수 금액 한 페이지. 최신→과거 순 */
export interface StockInvestorFlowRes {
    flows: StockInvestorFlow[],
    nextCursor: string | null,  // 이 값으로 다시 조회하면 그 이전 구간. null 이면 더 받을 과거가 없다
}

/** 차트의 과거 구간 한 페이지. 최신→과거 순 */
export interface StockCandleRes {
    candles: StockChart[],
    nextCursor: string | null,  // null 이면 더 받을 과거가 없다
}

export interface StockStreamReq {
    items: Array<string>
}

export interface StockStreamRes {
    type: string,
    name: string,
    item: string,
    values: Record<string, string>
}

export interface StockStream {
    code: string,
    value: string,
    fluRt: string,
    predPre: string,
    trend: string,
}

export interface StockDividendItem {
    dvdnBasDt: string,
    stckDvdnRcdNm: string,
    stckGenrDvdnAmt: string,
    cashDvdnPayDt: string,
}

export interface StockInfo {
    stkCd: string,
    stkNm: string,
    per: string,
    eps: string,
    roe: string,
    pbr: string,
    mac: string,
    macWght: string,
    forExhRt: string,
    _250hgst: string,
    _250lwst: string,
    highPric: string,
    openPric: string,
    lowPric: string,
    curPrc: string,
    preSig: string,
    predPre: string,
    fluRt: string,
    trdeQty: string,
    tm: string,
    trdePrica: string,
    nxtEnable: string,
    orderWarning: string,
    auditInfo: string,
    state: string,
    marketCode: string,
    marketName: string,
    upName: string,
    disptyRt: string | null,     // ETF 괴리율 (시장가 vs NAV, %, 부호 포함). ETF만, 그 외 null
    expCntrPric: string,
    expCntrFluRt: string,
    expCntrPreSig: string,
}

export interface StockChart {
    dt: string,
    curPrc: string,
    openPric: string,
    highPric: string,
    lowPric: string,
    trdeQty: string,
    trdePrica: string,
}

export interface StockInvestor {
    dt: string,
    indInvsr: string,
    frgnrInvsr: string,
    orgn: string,
    etcFnnc: string,
    fnncInvt: string,
    insrnc: string,
    invtrt: string,
    samoFund: string,
    penfndEtc: string,
    bank: string,
    natn: string,
    etcCorp: string,
    natfor: string,
}

export interface StockInvestorChart {
    tm: string,
    frgnrInvsr: string,
    orgn: string,
    penfnd_etc: string,
}

export interface StockProgram {
    dt: string,
    prmSellQty: string,
    prmBuyQty: string,
    prmNetprpsQty: string,
    prmNetprpsQtyIrds: string,
}

export interface StockShortSelling {
    dt: string,
    trdeQty: string,
    shrtsQty: string,
    trdeWght: string,
    shrtsTrdePrica: string,
    shrtsAvgPric: string,
}

export interface StockDailyPrice {
    dt: string,
    curPrc: string,
    predPreSig: string,
    predPre: string,
    fluRt: string,
    accTrdeQty: string,
}

export interface StockVi {
    motnPric: string,           // 발동가격
    motnTime: string,           // 발동시각 (HHmmss)
    relisTime: string,          // 해제시각 (HHmmss)
    viType: string,             // 적용구분 (정적/동적/동적+정적)
    dynmDisptyRt: string,       // 동적괴리율
    staticDisptyRt: string,     // 정적괴리율
    openPricPreFluRt: string,   // 시가대비등락률
    vimotnCnt: string,          // 발동횟수
    direction: string,          // 발동방향 (상승/하락)
    active: boolean,            // 현재 발동중 여부
}

export interface StockDetailRes {
    stockInfo: StockInfo,
    stockChartList: StockChart[],
    stockInvestorChartList: StockInvestorChart[],
    stockInvestorList: StockInvestor[],
    stockProgramList: StockProgram[],
    stockProgramChartList: unknown[],
    stockShortSellingList: StockShortSelling[],
    dailyPriceList: StockDailyPrice[],
    dividendList: StockDividendItem[],
    viList?: StockVi[],
    watchlistGroupIds?: number[],   // 이 종목이 들어 있는 내 관심 그룹
}