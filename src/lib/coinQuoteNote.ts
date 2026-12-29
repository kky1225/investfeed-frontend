interface CoinQuoteState {
    noQuote?: boolean;
    estimated?: boolean;
    purCurrency?: string | null;
}

/** 합계 제목 옆에 붙이는 안내. 추산해서 넣은 코인과 합계에서 뺀 코인의 개수를 적는다 */
export function coinQuoteNote(coins: CoinQuoteState[] = []): string {
    const estimated = coins.filter(c => c.estimated).length;
    const noQuote = coins.filter(c => c.noQuote).length;
    // 원화 원금을 알 수 없어 원금·수익 합계에 없는 코인
    const noPl = coins.filter(c => c.purCurrency && !c.noQuote).length;

    return [
        estimated > 0 && ` · 추산 ${estimated}개 포함`,
        noQuote > 0 && ` · 시세 없는 코인 ${noQuote}개 제외`,
        noPl > 0 && ` · BTC·USDT로 산 코인 ${noPl}개는 총 수익에서 제외`,
    ].filter(Boolean).join('');
}
