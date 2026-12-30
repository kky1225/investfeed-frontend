export type BrokerType = 'API' | 'MANUAL';
export type BrokerMarket = 'STOCK' | 'CRYPTO';

// 증권사 마스터 (관리자용)
export interface Broker {
    id: number;
    name: string;
    type: BrokerType;
    market: BrokerMarket;
}

export interface CreateBrokerReq {
    name: string;
    type: BrokerType;
    market: BrokerMarket;
}

// 내 증권사 (사용자용)
export interface MemberBroker {
    id: number;
    brokerId: number;
    name: string;
    type: BrokerType;
    market: BrokerMarket;
    orderIndex: number;
}

export interface AddMyBrokerReq {
    brokerId: number;
}

// 수동 보유주식
export interface ManualHolding {
    id: number;
    stkCd: string;
    stkNm: string;
    purPrice: number;
    quantity: number;
    purAmt: number;
    curPrc: string;
    fluRt: string;
    basePric: string;
    noQuote?: boolean; // 원화 시세가 없는 코인
    noMarket?: boolean; // 어느 마켓에도 없어 상세 화면을 열 수 없는 코인
    estimated?: boolean; // 원화 마켓에 없어 BTC·USDT 마켓 가격으로 추산한 코인
    tradedAt?: number | null; // 마지막 거래 시각(epoch ms). 추산한 코인만 값 존재
}

export interface CreateManualHoldingReq {
    brokerId: number;
    stkCd: string;
    stkNm: string;
    purPrice: number;
    quantity: number;
    purAmt: number;
}

export interface UpdateManualHoldingReq {
    purPrice: number;
    quantity: number;
    purAmt: number;
}

export interface HoldingReorderReq {
    orderedIds: number[];
}

export interface UpdateBalanceReq {
    balance: number;
}

export interface UpdateBrokerMutationVars {
    id: number;
    req: CreateBrokerReq;
}

export interface UpdateManualHoldingMutationVars {
    id: number;
    req: UpdateManualHoldingReq;
}
