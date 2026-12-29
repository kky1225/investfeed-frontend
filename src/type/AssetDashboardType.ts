import type {RealizedPnlDashboardItem} from './RealizedPnlType.ts';
import type {InvestmentGoalRes} from './GoalType.ts';

export interface AssetDashboardRes {
    totalAsset: number;
    totalEvltAmt: number;
    totalPurAmt: number;
    totalEvltPl: number;
    totalPrftRt: string;
    totalCash: number;
    totalCashKrw: number;
    totalCashUsd?: string | null;
    stockSummary: AssetGroupSummary;
    cryptoSummary: AssetGroupSummary;
    brokerSummaries: BrokerSummaryItem[];
    realizedPnl?: RealizedPnlDashboardItem;
    goals?: InvestmentGoalRes[];
}

export interface BrokerSummaryItem {
    brokerName: string;
    market: string;
    type: string;
    evltAmt: number;
    purAmt: number;
    evltPl: number;
    prftRt: string;
    cash: number;        // 원화 + 달러(원화 환산). 계산용
    cashKrw: number;     // 원화분만 — 표시용
    cashUsd?: string | null; // 달러분(달러 단위) — 표시용
    holdingCount: number;
    holdings: BrokerHoldingItem[];
}

export interface BrokerHoldingItem {
    stkCd: string;
    curPrc: string;
    purAmt: number;
    quantity: number;
    noQuote?: boolean; // 원화 시세가 없는 코인
    estimated?: boolean; // 원화 마켓에 없어 BTC·USDT 마켓 가격으로 추산한 코인
    purCurrency?: string | null; // BTC·USDT 로 산 코인의 매입 화폐. 원화 원금이 없어 손익 합계에서 뺀다
}

export interface AssetGroupSummary {
    evltAmt: number;
    purAmt: number;
    evltPl: number;
    prftRt: string;
    cash: number;        // 원화 + 달러(원화 환산). 계산용
    cashKrw: number;     // 원화분만 — 표시용
    cashUsd?: string | null; // 달러분(달러 단위) — 표시용
    ratio: string;
    holdings: UnifiedHoldingItem[];
}

export interface UnifiedHoldingItem {
    stkCd: string;
    stkNm: string;
    curPrc: string;
    purAmt: number;
    evltAmt: number;
    evltPl: number;
    prftRt: string;
    possRt: string;
    brokerName: string;
    noQuote?: boolean; // 원화 시세가 없는 코인
    estimated?: boolean; // 원화 마켓에 없어 BTC·USDT 마켓 가격으로 추산한 코인
    tradedAt?: number | null; // 마지막 거래 시각(epoch ms). 추산한 코인만 값 존재
    purCurrency?: string | null; // BTC·USDT 로 산 코인의 매입 화폐. 매입금액·손익은 0 으로 오고 수익률은 이 화폐 기준
}
