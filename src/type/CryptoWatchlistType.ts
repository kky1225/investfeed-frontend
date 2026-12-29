export interface CryptoWatchlistGroup {
    id: number;
    groupNm: string;
    displayOrder: number;
}

export interface CryptoWatchlistItem {
    id: number;
    market: string;
    koreanName: string;
    tradePrice: number | null;
    signedChangeRate: number | null;
    change: string | null;
    estimated?: boolean; // 원화 마켓에 없어 BTC·USDT 마켓 가격으로 추산한 코인
    tradedAt?: number | null; // 마지막 거래 시각(epoch ms). 추산한 코인만 값 존재
}

export interface CreateCryptoGroupReq {
    groupNm: string;
}

export interface UpdateCryptoGroupReq {
    groupNm: string;
}

export interface AddCryptoItemReq {
    market: string;
    koreanName: string;
}

export interface ReorderReq {
    orderedIds: number[];
}

export interface UpdateGroupMutationVars {
    id: number;
    req: UpdateCryptoGroupReq;
}

export interface ReorderItemsMutationVars {
    groupId: number;
    req: ReorderReq;
}

export interface AddItemMutationVars {
    groupId: number;
    req: AddCryptoItemReq;
}

export interface DeleteItemMutationVars {
    groupId: number;
    itemId: number;
}
