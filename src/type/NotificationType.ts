export type NotificationType = 'PRICE' | 'TRADE' | 'TARGET_PRICE' | 'GOAL' | 'REBALANCING' | 'API_KEY' | 'SCHEDULER';
export type AssetType = 'STOCK' | 'CRYPTO' | 'TOTAL';
export type Direction = 'UP' | 'DOWN' | 'UPPER_LIMIT' | 'LOWER_LIMIT' | 'HIGH_52W' | 'LOW_52W' | 'TARGET_ABOVE' | 'TARGET_BELOW' | 'GOAL_ACHIEVED' | 'REBALANCING_ASSET' | 'REBALANCING_STOCK' | 'SCHEDULER_FAILED';
export type PriceTargetDirection = 'ABOVE' | 'BELOW';

export interface Notification {
    id: number;
    type: NotificationType;
    assetType: AssetType;
    assetCode: string;
    assetName: string;
    threshold: number | null;   // 목표·리밸런싱 알림은 2차 인증 조회(/notifications/secure)에서만 채워진다
    direction: Direction;
    fluRt: number | null;       // 목표·리밸런싱 알림은 2차 인증 조회(/notifications/secure)에서만 채워진다
    price: number | null;     // 등락률 알림 발송 시점 현재가 (과거 알림은 null)
    isRead: boolean;
    createdAt: string;
    /** 눌렀을 때 갈 상세 화면 (서버 계산, 2026-10-27). null 이면 알림 종류로 이동 — 미국 상세는 거래소 구분이 필요해 서버가 준다 */
    link?: string | null;
}

/** 알림 목록 한 묶음 (최신순 50건). nextCursor 가 있으면 before=nextCursor 로 다음 묶음을 받는다 */
export interface NotificationPage {
    items: Notification[];
    nextCursor: number | null;
}

export type NotificationPeriod = 'TODAY' | 'WEEK' | 'MONTH';

/** 알림 목록 조건. 서버가 걸러서 준다 */
export interface NotificationFilter {
    assetType?: AssetType;
    types?: NotificationType[];
    period?: NotificationPeriod;
    keyword?: string;           // 종목명 부분 일치 (대소문자 무시)
    unreadOnly?: boolean;
}

export interface NotificationListParams extends NotificationFilter {
    before?: number;            // 이 id 보다 오래된 묶음
    after?: number;             // 이 id 보다 새로운 알림 전부
}

export interface PriceTarget {
    id: number;
    assetType: AssetType;
    assetCode: string;
    assetName: string;
    targetPrice: number;
    direction: PriceTargetDirection;
    createdAt: string;
}

export interface PriceTargetUpdateReq {
    targetPrice: number;
    direction: PriceTargetDirection;
}

export interface PriceTargetCreateReq {
    assetType: AssetType;
    assetCode: string;
    assetName: string;
    targetPrice: number;
    direction: PriceTargetDirection;
}
