export type RecommendType = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';

export type TodayDirection = 'MATCH' | 'MISMATCH';

/** 한 종목의 하루 추천 등급. 그날 22시 추천 배치가 산출한 등급에 회원의 보정 지표 설정을 적용한 값 */
export interface RecommendGrade {
    date: string,           // 등급을 산출한 거래일 (yyyyMMdd)
    type: RecommendType,
}

/** 한 종목의 추천 등급 이력. 추천 후보에 든 날만 있다(오래된 순) */
export interface RecommendGradeHistoryRes {
    grades: RecommendGrade[],
}

export interface RecommendListItem {
    type: RecommendType, // 추천 등급
    stkCd: string, // 종목코드
    stkNm: string, // 종목명
    fluRt: string, // 등락률
    curPrc: string, // 현재가
    preSig: string, // 대비기호
    predPre: string, // 전일대비
    todayDirection?: TodayDirection | null, // 당일 매매 동향 (보조 지표)
    isHolding?: boolean, // 사용자가 키움증권에 보유 중인 종목인지
    streakDays?: number, // 같은 진영(매수/매도)으로 연속 추천된 일수
}

export interface RecommendListStreamReq {
    items: Array<string>
}

export interface RecommendListStreamRes {
    type: string,
    name: string,
    item: string,
    values: Record<string, string>
}

export interface RecommendListStream {
    code: string,
    value: string,
    change: string,
    fluRt: string,
    trend: string,
}

export interface RecommendListRes {
    recommendList: RecommendListItem[],
    avoidList: RecommendListItem[],
    holdList: RecommendListItem[],
    pickedDate: string | null,   // 마지막으로 산출한 추천의 기준일 (YYYY-MM-DD)
    stale: boolean,              // 직전 거래일 22:00 이후 추천 산출이 없음 (지난 추천)
}

export type RiskPreset = 'AGGRESSIVE' | 'NORMAL' | 'CONSERVATIVE';

export interface RecommendSettingReq {
    riskPreset: RiskPreset,
    priceVolatilityEnabled: boolean,
    movingAverageEnabled: boolean,
    marketIndexEnabled: boolean,
    volumePriceEnabled: boolean,
    rsiEnabled: boolean,
    highLow52wEnabled: boolean,
    breakoutEnabled: boolean,
}

export interface RecommendSettingRes {
    riskPreset: RiskPreset,
    priceVolatilityEnabled: boolean,
    movingAverageEnabled: boolean,
    marketIndexEnabled: boolean,
    volumePriceEnabled: boolean,
    rsiEnabled: boolean,
    highLow52wEnabled: boolean,
    breakoutEnabled: boolean,
}