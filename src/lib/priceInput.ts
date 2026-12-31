/**
 * 목표가 입력 칸 규칙 (2026-12-13). 받는 소수 자릿수: 국내 주식 0(원 단위 정수), 미국 4(달러),
 * 코인은 그 코인 차트에 적히는 가격 자릿수(최대 8). 목표가 알림 창과 차트에서 선을 끌어 바꾸는 확인 창이 같이 쓴다.
 */
export const USD_TARGET_DECIMALS = 4;

/** 코인 직접 등록·수정에서 매수단가와 수량에 받는 소수 자릿수 (서버 저장 자릿수와 같음) */
export const COIN_HOLDING_DECIMALS = 8;

/** 친 글자에서 숫자와 소수점 하나만 남기고, 소수는 decimals 자리까지만 둔다. 넘는 자리는 입력되지 않는다. decimals 가 0 이면 숫자만 */
export const sanitizePriceInput = (text: string, decimals: number): string => {
    const cleaned = text.replace(/,/g, '');
    if (decimals <= 0) return cleaned.replace(/[^0-9]/g, '');
    return cleaned
        .replace(/[^0-9.]/g, '')
        .replace(/^([^.]*\.)(.*)$/, (_, head: string, tail: string) => head + tail.replace(/\./g, '').slice(0, decimals));
};

/** 입력 중 표기: 정수부만 콤마, 소수부는 친 그대로 ("1,234." · "250.5") */
export const formatPriceInput = (raw: string): string => {
    const [int, frac] = raw.split('.');
    const intText = int ? Number(int).toLocaleString() : (frac !== undefined ? '0' : '');
    return frac !== undefined ? `${intText}.${frac}` : intText;
};

/** 가격을 decimals 자리에서 반올림해 입력 칸에 넣을 글자로 만든다. 0.0000001 이 1e-7 로 적히지 않게 하고, 끝의 0 은 지운다 */
export const plainPrice = (value: number, decimals: number): string => {
    const text = value.toFixed(decimals);
    return decimals > 0 ? text.replace(/\.?0+$/, '') : text;
};
