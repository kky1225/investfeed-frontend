// Kotlin domain/assistant DTO 와 1:1 (docs/assistant-spec.md 5.3)
import type {GoalType, InvestmentGoalRes} from './GoalType';
import type {RebalancingSettingRes, RebalancingStatusRes} from './RebalancingType';

export type MessageType = 'BRIEFING' | 'ALERT' | 'USER' | 'ASSISTANT' | 'SYSTEM';
export type HeadlineScope = 'PERSONAL' | 'MARKET';
/** LOCKED: 2차 인증 전 개인 섹션 껍데기 (제목만) */
export type SectionStatus = 'OK' | 'EMPTY' | 'FAILED' | 'LOCKED';

export interface Headline {
    text: string;
    scope: HeadlineScope;
    publicText?: string | null;
}

export interface Section {
    id: string;
    title: string;
    personal: boolean;
    status: SectionStatus;
    asOf?: string | null;
    /** 섹션 상단 지표 타일 (요약 줄과 같은 `라벨 값 (부가) · …` 형식). 개인 보유 섹션의 총 평가금액·일간 수익 등 */
    summary?: string | null;
    /** 개인 보유 섹션의 계좌 요약. 있으면 계좌 화면과 같은 카드로 그린다 (2026-09-18) */
    account?: AccountBlock | null;
    /** 마크다운 (GFM 부분집합) + 색 문법 {값|up} / {값|down} */
    text: string;
}

/** 칸 하나. value 는 서버가 서식·색 문법까지 완성한 문자열 */
export interface AccountStat {
    label: string;
    value: string;
}

export interface AccountBroker {
    name: string;
    /** 조회 실패면 null */
    total: string | null;
    /** 증권사가 하나면 빈 배열 (총액과 같은 숫자라서) */
    stats: AccountStat[];
    /** 종목 표 마크다운 */
    table: string;
    failed: boolean;
}

/** 총액 카드 + 증권사별 카드. 칸 순서는 총 수익 → 일간 수익 → 실현(이달) */
export interface AccountBlock {
    total: string;
    stats: AccountStat[];
    brokers: AccountBroker[];
    /** 총액 아래 안내: 추산해서 넣은 코인·합계에서 뺀 코인의 개수 (예전 메시지에는 없음) */
    note?: string | null;
}

export interface MessageBody {
    schemaVersion: number;
    type: MessageType;
    subtype?: string | null;
    asOf?: string | null;
    headline: Headline;
    summary: string;
    sections: Section[];
    cards: string[];
    refs: Record<string, number>;
    turnCards?: TurnCard[];
    /** 헤드라인 아래 안내 띠 (장 전 브리핑의 장 시각 변경 안내 등). 없으면 표시 안 함 */
    notice?: Notice | null;
}

/** 안내 띠 — title 한 줄 + 보조 설명. 백엔드 Notice */
export interface Notice {
    title: string;
    detail?: string | null;
}

export interface TurnCard {
    kind: string;
    personal?: boolean;
    status?: SectionStatus;
    ref?: string | null;
    asOf?: string | null;
    source?: string | null;
    error?: string | null;
    payload?: unknown;
    /** 조회 조건 (공개 데이터 카드의 도구 인자). 예: get_calendar {from, to, type, country} */
    args?: Record<string, unknown> | null;
    /** 확인 카드를 처리한 결과 — 있으면 버튼 없이 결과만. REPLACED=이어서 말해 새 카드로 바뀜, EXPIRED=그 사이 설정이 바뀌어 거절 (리밸런싱) */
    actionStatus?: 'CONFIRMED' | 'CANCELED' | 'REPLACED' | 'EXPIRED' | null;
}

export type StockMarket = 'KR' | 'US' | 'CRYPTO';

/**
 * similar: 정확히 일치하지 않아 제안하는 후보 ("이 종목이 맞나요?", 2026-10-27~)
 * tradeMarket: 코인만 — 화면에 보이는 실제 거래 마켓 (BTC-RPL). 고를 때 보내는 값은 code
 */
export interface StockCandidate { code: string; name: string; market: StockMarket; similar?: boolean; tradeMarket?: string | null; }
export interface StockChoicePayload { query: string; candidates: StockCandidate[]; }

export interface IndexSnapshot { name: string; close: number; changeRate: number | null; changeAmount: number | null; high: number | null; low: number | null; }
export interface MarketSummaryPayload {
    market: 'KOSPI' | 'KOSDAQ';
    index: IndexSnapshot;
    secondary: IndexSnapshot | null;
    flow: { foreignEok: number | null; institutionEok: number | null; individualEok: number | null } | null;
    tradingDay: string;
}

export interface FlowStock { code: string; name: string; netAmountEok: number; periodChangeRate: number | null; streakDays: number | null; }
export interface MarketInvestorFlowPayload {
    investor: 'FOREIGN' | 'INSTITUTION' | 'PENSION' | 'INDIVIDUAL';
    market?: 'KOSPI' | 'KOSDAQ' | null;
    days: number;
    side: 'BUY' | 'SELL';
    minStreakDays: number | null;
    stocks: FlowStock[];
    /** 집계 기간 "10/15(목)"·"10/13(월)~10/15(목)". 이전 카드에는 없음 */
    basis?: string | null;
    /** 장중 잠정치 (투자자별 목록 화면과 같은 ka10063, ETF 제외) */
    provisional?: boolean;
}

export interface RankStock { rank: number; code: string; name: string; link: string; changeRate: number | null; price: number | null; value: number | null; }
export interface TradingRankPayload {
    market: 'KR' | 'US' | 'CRYPTO';
    type: 'VALUE' | 'VOLUME' | 'SURGE';
    /** "10/17(금) 장중"·"10/17(금) 기준"·"현지 10/16(목) 기준" */
    basis: string;
    currency: string;
    /** 순위 기준 값 열 제목 (순위 화면과 같은 단위: 거래대금(백만)·거래대금(천 USD)·거래량·급증률) */
    valueLabel: string;
    stocks: RankStock[];
}

/** 업종 한 줄. tradeAmount(백만원)·rising·falling 은 국내만 */
export interface SectorRow {
    code: string; name: string; link: string; changeRate: number | null;
    tradeAmount: number | null; rising: number | null; falling: number | null;
}
export interface SectorStock { code: string; name: string; link: string; changeRate: number | null; price: number | null; volume: number | null; }
export interface SectorPerformancePayload {
    market: 'KR' | 'US';
    /** "10/23(금) 기준"·"10/23(금) 장중"·"10/23 정규장". 등락률은 당일만 */
    basis: string;
    currency: string;
    /** 정렬: RISE 등락률 높은 순, FALL 낮은 순, VALUE 업종 거래대금·종목 거래량 순 */
    sort: 'RISE' | 'FALL' | 'VALUE';
    /** 시장별 업종 (국내: 코스피·코스닥 중 요청한 시장, 미국: 미국). 업종 상세면 그 업종 한 행 + 그 시장 소속 종목(정렬됨) */
    groups: { label: string; sectors: SectorRow[]; stocks?: SectorStock[] | null }[];
    /** 업종 상세일 때만 */
    sectorName?: string | null;
    /** 별칭 안내("반도체 → 전기/전자")·기간 안내 */
    notice?: string | null;
}

export interface StockQuotePayload {
    code: string; name: string; market: StockMarket; link: string; currency: string;
    price: number; changeRate: number | null; changeAmount: number | null; volume: number | null;
    high: number | null; low: number | null; high52w: number | null; low52w: number | null;
    /**
     * 카드 제목(상세형). 미국은 풀네임 (ETF 도), 티커는 화면이 옆 칸으로 (2026-12-04).
     * 그 전에 저장된 미국 카드는 ETF "TLT (풀네임)"·개별주 "애플 (AAPL)", 더 예전 카드에는 없다 → stockCardTitle 이 처리
     */
    title?: string;
    /** 기준 표기 "10/15(목) 종가"·"10/17(금) 장중"·"현지 10/15(목) 종가". 원화 마켓 코인의 실시간·이전 카드는 없음 */
    basis?: string | null;
    /** 원화 마켓에 없는 코인의 원화 추산가. 이때 currency 는 BTC·USDT 이고 가격·등락·고저도 그 화폐 단위 */
    krwPrice?: number | null;
    /** 미국 데이·프리·애프터마켓 등락률 (토스 연동 회원만). 없으면 키움 값만 */
    session?: SessionQuotePayload | null;
    /** 종목 기본 정보 (현재 시세만). 날짜 지정 시세·코인·이전 카드는 없음 */
    profile?: StockProfilePayload | null;
}

/** 시가총액 단위: 국내 억원, 미국 천 USD. PER·PBR·EPS·ROE·배당은 국내만 */
export interface StockProfilePayload {
    sector: string | null; marketCap: number | null;
    per?: number | null; pbr?: number | null; eps?: number | null; roe?: number | null;
    /** 작년 주당 배당금 합 / 현재가 (%) — 국내 종목 상세 배당수익률과 같은 식 */
    dividendYield?: number | null;
    lastDividend?: { baseDate: string | null; kind: string | null; amount: number | null; payDate: string | null } | null;
    /** ETF 괴리율 (%, 부호 포함) — 국내 ETF 만. PER·PBR·EPS·ROE 는 ETF 면 비어 있다 */
    disparityRate?: number | null;
}

export interface SessionQuotePayload {
    label: string; regularClose: number; regularCloseDate: string; changeAmount: number; changeRate: number;
    /** 방금 끝난 정규장의 등락 (2026-12-27~). 애프터마켓부터 다음 데이마켓 전까지만. 이전 카드에는 없음 */
    regularChangeAmount?: number | null; regularChangeRate?: number | null;
}

/** 여러 종목 중 일부만 그날 조회할 수 없을 때 (예: 미국만 휴장) */
export interface StockQuoteAnswerPayload { quotes: StockQuotePayload[]; notice: string; }

export interface StockFlowDay { date: string; foreignEok: number | null; institutionEok: number | null; individualEok: number | null; close: number | null; changeRate: number | null; }
export interface StockInvestorFlowPayload { code: string; name: string; link: string; days: StockFlowDay[]; foreignStreak: number; institutionStreak: number; }

/** 보유 종목 급등락 알림 1종목 (2026-10-02~, 잠금 없음). 시세 카드 모양으로 그린다 */
export interface HoldingAlertPayload { name: string; link: string; price: number | null; currency: string; label: string; up: boolean; }

/** 시장 카드 (2026-10-01~): 브리핑과 같은 지수 타일(summary) + 섹션. get_market_summary·get_global_indexes·get_treasury_yields·get_exchange_rates */
export interface MarketBriefPayload { title: string; asOf: string; summary: string; sections: Section[]; }

export interface GlobalIndexPayload { type: string; name: string; price: string; changeAmount: string; changeRate: string; delayStatus: string; updatedAt: string; }

export interface CalendarItemPayload { date: string; name: string; country: string; type: string; value: string | null; }

export interface RecommendListPayload { label: string; pickDate: string | null; items: { code: string; name: string; grade: string }[]; }

export interface NewsRowPayload { title: string; link: string; pubDate: string; }

export interface BriefingPointerPayload { messageId: number; headline: string; createdAt: string; type: string; }

export interface HoldingRowPayload {
    code: string; name: string; link: string | null; broker: string; currency: string;
    eval: number | null; dayRate: number | null; dayChange: number | null; totalRate: number | null; evalProfit: number | null;
}
export interface ClassSummaryPayload {
    assetClass: StockMarket; currency: string; eval: number; dayChange: number | null; dayRate: number | null; totalRate: number | null;
    brokers: string[]; failedBrokers: string[];
}
export interface PortfolioPayload {
    asOf: string; totalEvalKrw: number | null; usdKrw: number | null;
    classes: ClassSummaryPayload[]; topGainers: HoldingRowPayload[]; topLosers: HoldingRowPayload[];
    filter: { dayRateLt: number | null; dayRateGt: number | null; totalRateLt: number | null; totalRateGt: number | null } | null;
    filtered: HoldingRowPayload[] | null;
    realizedMonthWon: number | null;
    /** 브리핑과 같은 계좌 섹션 (2026-10-01~). 없으면 이전 형식 */
    sections?: Section[];
}

export interface HoldingPayload {
    asOf: string; code: string; name: string; market: StockMarket; link: string; currency: string;
    curPrc: number | null; dayRate: number | null; dayChange: number | null;
    /** 카드 제목(상세형) — StockQuotePayload.title 과 같은 규칙 (예전 형식도 같음) */
    title?: string;
    /** 원화로 추산한 코인과 그 코인의 마지막 거래 시각(epoch ms) */
    estimated?: boolean; tradedAt?: number | null;
    /** purCurrency: BTC·USDT 로 산 코인의 매입 화폐. 있으면 totalRate 가 이 화폐 기준 */
    brokers: { broker: string; qty: number | null; purPrice: number | null; eval: number | null; evalProfit: number | null; totalRate: number | null; purCurrency?: string | null }[];
}

export interface PnlPayload {
    period: 'THIS_MONTH' | 'LAST_MONTH' | 'THIS_YEAR'; year: number; month: number | null; totalWon: number;
    byClass: Record<string, number>;
    rows: { broker: string; market: 'STOCK' | 'CRYPTO'; year: number; month: number; realizedPnl: number }[];
}

export interface PriceAlertPreviewPayload {
    asOf: string; code: string; name: string; market: StockMarket; assetCode: string;
    price: number; direction: 'ABOVE' | 'BELOW'; currency: string;
    confirmRef?: string | null;
}

export interface PriceAlertRowPayload {
    id: number; code: string; name: string; assetCode: string;
    price: number; direction: 'ABOVE' | 'BELOW'; currency: string;
}

export interface PriceAlertDeletePreviewPayload {
    asOf: string; alerts: PriceAlertRowPayload[];
    notice?: string | null;
    confirmRef?: string | null;
}

export interface GoalsPayload { asOf: string; goals: InvestmentGoalRes[]; }

export interface GoalUpdatePreviewPayload { asOf: string; type: GoalType; currentTarget: number | null; newTarget: number; }

/** status 가 null 이면 리밸런싱 설정이 없다 (웹 리밸런싱 화면과 같은 계산) */
export interface RebalancingPayload { asOf: string; status: RebalancingStatusRes | null; }

/** current 가 null 이면 새로 설정 */
export interface RebalancingUpdatePreviewPayload { asOf: string; current: RebalancingSettingRes | null; next: RebalancingSettingRes; }

export interface StoredCard { ref: string; memberId: number; kind: string; createdAt: string; payload: unknown; }

export interface StockPick { code: string; market: StockMarket; name: string; }
/** 관심종목 그룹 선택 (그룹 목록 카드 버튼) — 비서가 LLM 없이 그 그룹을 조회한다 */
export interface WatchlistGroupPick { groupId: number; kind: WatchlistKind; name: string; }
/** 선택 카드 버튼: 종목 후보 또는 관심종목 그룹 */
export type ChatPick = StockPick | WatchlistGroupPick;

export type WatchlistKind = 'STOCK' | 'CRYPTO';
export interface WatchlistGroupsPayload {
    groups: { groupId: number; kind: WatchlistKind; name: string; count: number }[];
    /** 질문한 그룹명이 없을 때 안내 */
    notice: string | null;
}
export interface WatchlistItemPayload {
    code: string; name: string; market: StockMarket;
    /** 국내 시장명(코스피 등) 또는 미국 거래소 코드(ND/NY/NA). 코인은 null */
    exchange: string | null;
    /** 업비트 어느 마켓에도 없는 코인은 상세 화면이 없어 null */
    link: string | null; currency: string; price: number | null; changeRate: number | null;
    /** 원화로 추산한 코인과 그 코인의 마지막 거래 시각(epoch ms) */
    estimated?: boolean; tradedAt?: number | null;
}
export interface WatchlistPayload {
    groupId: number; kind: WatchlistKind; groupName: string; link: string;
    items: WatchlistItemPayload[];
}

export interface CircuitBreakerAnswerPayload {
    market: 'KR' | 'US';
    tradeDate: string;
    reply: string | null;
    alerts: { alertId: number; asOf: string; body: MessageBody }[];
}

export interface TimelineMessage {
    id: number;
    createdAt: string;
    body: MessageBody;
}

/** 타임라인 보기 필터 (Kotlin TimelineView). BRIEFING = 브리핑·알림, CHAT = 질문·답변 */
export type TimelineView = 'ALL' | 'BRIEFING' | 'CHAT';

export interface TimelinePage {
    items: TimelineMessage[];
    nextCursor: number | null;
    unreadCount: number;
    personalIncluded: boolean;
}

export interface AssistantSettingRes {
    /** 국내주식: 07:00 장 전 + 16:00 마감 */
    krEnabled: boolean;
    /** 미국주식: 미국 마감 */
    usEnabled: boolean;
    /** 코인: 09:05 코인 마감. 행이 없으면 코인 계좌가 있을 때만 기본 on */
    coinEnabled: boolean;
    /** 국내 지수(코스피·코스닥) 장중 ±3%·±5% 급변 알림 */
    krWarnEnabled: boolean;
    /** 미국 지수(나스닥·S&P500) 장중 ±3%·±5% 급변 알림 */
    usWarnEnabled: boolean;
    /** 지표 발표 알림. 서킷브레이커는 설정과 관계없이 항상 */
    releaseAlertEnabled: boolean;
    sectionsOff: string[];
}

export type AssistantSettingReq = AssistantSettingRes;

export interface ReadMarkerReq {
    lastSeenId: number;
}

/** POST /api/assistant/secure/token — RS256 비서 토큰 (5분). 메모리에만 보관, 저장소 X */
export interface AssistantTokenRes {
    token: string;
    expiresAt: string;
    kid: string;
}

/** 설정 화면의 섹션 on/off 목록. id 는 Kotlin 렌더러가 내보내는 섹션 ID 와 같아야 한다 */
export const BRIEFING_SECTIONS: { group: string; items: { id: string; label: string; personal?: boolean }[] }[] = [
    {
        group: '미국 장 마감',
        items: [
            {id: 'U1A', label: '내 미국 종목', personal: true},
            {id: 'U2', label: '미국 지수'},
            {id: 'U2B', label: '미국 국채 금리'},
            {id: 'U4', label: '환율'},
        ],
    },
    {
        group: '국내 장 전 (07:00)',
        items: [
            {id: 'P2B', label: '오늘 추천 (시스템 분류)'},
            {id: 'P4', label: '매크로'},
        ],
    },
    {
        group: '국내 장 마감 (16:00)',
        items: [
            {id: 'C2', label: '국내 지수'},
            {id: 'C3', label: '투자자 수급'},
            {id: 'C4', label: '업종'},
            {id: 'C7', label: '한국 국채 금리'},
            {id: 'C6', label: '환율 마감'},
        ],
    },
    {
        group: '국내 계좌 마감 (20:05)',
        items: [
            {id: 'C1A', label: '내 국내 종목', personal: true},
        ],
    },
    {
        group: '코인 마감 (09:05)',
        items: [
            {id: 'K1A', label: '내 코인', personal: true},
            {id: 'K2', label: '코인 시세'},
        ],
    },
];

export type TelegramStatus = 'NONE' | 'ACTIVE' | 'PAUSED' | 'BLOCKED';

export interface TelegramStatusRes {
    /** 서버에 봇 토큰이 있는지. false 면 연결 불가 안내 */
    configured: boolean;
    status: TelegramStatus;
    linkedAt: string | null;
    botUsername: string;
    /** 관리자 전체 발송 차단 중 */
    sendBlocked: boolean;
}

export interface TelegramLinkCodeRes {
    code: string;
    expiresAt: string;
    /** https://t.me/{bot}?start={code} — 누르면 텔레그램에 /start {code} 자동 입력 */
    deepLink: string;
}

export interface TelegramStatusReq {
    status: 'ACTIVE' | 'PAUSED';
}

// ── 관리자 (별칭 사전 · 사용량) ──

export interface AssistantAliasRes { id: number; alias: string; market: StockMarket; stkCd: string; createdAt: string; }
export interface AssistantAliasCreateReq { alias: string; market: StockMarket; stkCd: string; }

export interface AssistantUsageSum {
    turns: number;
    llmCalls: number;
    inputTokens: number;
    outputTokens: number;
    cacheReadTokens: number;
    costUsd: number;
    rejectCount: number;
    askCount: number;
    /** ERROR + BLOCKED */
    errorCount: number;
    /** 턴 평균 응답 시간 */
    avgLatencyMs: number;
}

/** 관리자 — 회원 처리 기록 1건 (질문 원문 없음) */
export interface AssistantChatLogRes {
    id: number;
    createdAt: string;
    /** TOOL / PICK / REJECT / ASK_USER / BLOCKED / ERROR */
    route: string;
    reason: string | null;
    tools: string[];
    /** 화면 문구 — 서버(ChatLogLabel)가 코드에서 만든다 */
    routeLabel: string;
    requestLabel: string | null;
    reasonLabel: string | null;
    toolErrorCount: number;
    llmCalls: number;
    costUsd: number;
    latencyMs: number;
}

export interface AssistantUsageRes {
    month: string;
    total: AssistantUsageSum;
    daily: { date: string; usage: AssistantUsageSum }[];
    members: { memberId: number; loginId: string | null; usage: AssistantUsageSum }[];
}
