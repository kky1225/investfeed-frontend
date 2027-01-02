import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import ArrowDropUpIcon from "@mui/icons-material/ArrowDropUp";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import RemoveIcon from "@mui/icons-material/Remove";

const COLORS = {
    up: '#d32f2f',   // MUI error.main
    down: '#0288d1', // MUI info.main
};

export const TREND_COLORS = {up: COLORS.up, down: COLORS.down, neutral: 'inherit'};

export type Trend = 'up' | 'down' | 'neutral';

export function getTrend(changeRate: string | null | undefined): Trend {
    if (!changeRate) return 'neutral';
    if (changeRate.startsWith('+')) return 'up';
    if (changeRate.startsWith('-')) return 'down';
    return 'neutral';
}

export function TrendIcon({trend}: {trend: Trend}) {
    if (trend === 'up') return <ArrowDropUpIcon sx={{color: TREND_COLORS.up, fontSize: 20}}/>;
    if (trend === 'down') return <ArrowDropDownIcon sx={{color: TREND_COLORS.down, fontSize: 20}}/>;
    return <RemoveIcon sx={{color: 'text.disabled', fontSize: 14}}/>;
}

export function renderTradeColor(trade: number, currency: 'KRW' | 'USD' = 'KRW') {
    const sign = trade > 0 ? '+' : trade < 0 ? '-' : '';
    const text = currency === 'USD'
        ? `$${Math.abs(trade).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`
        : Math.abs(trade).toLocaleString();

    return (
        <span style={{color: trade == 0 ? '' : trade > 0 ? COLORS.up : COLORS.down}}>
            {`${sign}${text}`}
        </span>
    )
}

export function renderTradePricaColor(trade: string) {
    const value = Number(trade.slice(0, -1)) / 10;
    const formatted = value.toLocaleString('ko-KR', {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    });

    return (
        <span style={{color: value == 0 ? '' : value > 0 ? COLORS.up : COLORS.down}}>
            {value > 0 ? `+${formatted}억` : `${formatted}억`}
        </span>
    )
}

/**
 * 등락률 표기용 부호 정규화.
 *
 * 키움 flu_rt 는 "+3.51" 처럼 부호가 붙어 오지만, 서버가 계산한 prftRt 나
 * 미국·코인의 changeRate 는 "3.51" 로 부호가 없다. 하락은 숫자 자체에 - 가 있어 보이므로
 * 상승에도 + 를 붙여 좌우 표기를 맞춘다.
 */
export function signedRate(value: number | string | null | undefined): string {
    if (value === null || value === undefined || isNaN(Number(value))) return '-';

    const text = String(value);
    return `${Number(value) > 0 && !text.startsWith('+') ? `+${text}` : text}%`;
}

export function renderChip (status: number | string) {
    if (status === null || status === undefined || isNaN(Number(status))) {
        return <Chip label="-" color="default" />;
    }

    const value = Number(status);
    const colors = value === 0 ? 'default' : value > 0 ? 'error' : 'info';

    return <Chip label={signedRate(status)} color={colors} />;
}

export function formatAlertPrice(value: number, assetCode: string): string {
    return assetCode.endsWith('_US')
        ? `$${value.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 4})}`
        // 원화는 저가 코인 목표가(0.0001234원 등)가 잘리지 않게 소수 8자리까지 적는다. 정수는 그대로 정수로 적힌다
        : `${value.toLocaleString(undefined, {maximumFractionDigits: 8})}원`;
}

/** 코인 원화 가격 표기 (단위 없이). 1원 미만은 소수 8자리까지 적는다. 기본 표기는 셋째 자리까지라 0.00053 이 0.001 로 보인다 */
export function formatCoinPrice(value: number): string {
    return value.toLocaleString(undefined, {maximumFractionDigits: Math.abs(value) < 1 ? 8 : 3});
}

/** 코인의 거래 화폐(KRW·BTC·USDT) 단위 가격 표기. 원화는 단위 없이 적고, BTC·USDT 는 화폐 이름을 붙인다. BTC 는 업비트처럼 늘 소수 8자리 */
export function formatMarketPrice(value: number, currency: string): string {
    if (currency === 'KRW') return formatCoinPrice(value);
    return `${value.toLocaleString(undefined, {minimumFractionDigits: currency === 'BTC' ? 8 : 0, maximumFractionDigits: 8})} ${currency}`;
}

/** BTC·USDT 가격을 원화로 환산한 추산 금액 (단위 없이). 추산이라 100원 이상은 원 단위로 적는다 */
export function formatKrwEstimate(value: number): string {
    return value >= 100 ? Math.round(value).toLocaleString() : formatCoinPrice(value);
}

const TRADED_AT_FORMAT = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', year: '2-digit', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

/** 코인명. 원화 마켓에 없어 추산한 코인은 "추산"과 마지막 거래 시각(epoch ms)을 함께 적는다 */
export function renderCoinName(name: string, estimated?: boolean, tradedAt?: number | null) {
    if (!estimated) return <span title={name}>{name}</span>;

    const part = Object.fromEntries((tradedAt ? TRADED_AT_FORMAT.formatToParts(tradedAt) : []).map(p => [p.type, p.value]));
    const traded = tradedAt ? ` · ${part.year}/${part.month}/${part.day} ${part.hour}:${part.minute} 거래` : '';

    return (
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.75, height: '100%', minWidth: 0}}>
            <Box component="span" title={name} sx={{overflow: 'hidden', textOverflow: 'ellipsis'}}>{name}</Box>
            <Chip label={`추산${traded}`} size="small" variant="outlined" sx={{flexShrink: 0}}/>
        </Box>
    );
}

/** 코인 수익률. BTC·USDT 로 산 코인은 그 화폐로 따진 수익률이라 기준을 함께 적는다 */
export function renderCoinRate(rate: number | string, purCurrency?: string | null) {
    if (!purCurrency || isNaN(Number(rate))) return renderChip(rate);

    return (
        <Box sx={{display: 'flex', alignItems: 'center', gap: 0.75, height: '100%'}}>
            {renderChip(rate)}
            <Typography variant="caption" sx={{color: 'text.secondary'}}>{purCurrency} 기준</Typography>
        </Box>
    );
}

/** 미국 시가총액(키움 천 USD) 표기 — 미국 종목 상세·비서 시세 카드 공용 */
export const formatMac = (macThousandUsd: number) => {
    const usd = macThousandUsd * 1_000;
    if (usd >= 1_000_000_000_000) return (usd / 1_000_000_000_000).toFixed(1) + '조 달러';
    if (usd >= 100_000_000) return (usd / 100_000_000).toFixed(0).toLocaleString() + '억 달러';
    return usd.toLocaleString() + ' 달러';
};

/** coin: 코인 한 개의 가격 등락일 때 true. 1원 미만도 소수 8자리까지 적는다 (손익 같은 금액에는 쓰지 않는다) */
export function renderChangeAmount(value: string | number, unit: string = '원', coin: boolean = false) {
    const num = typeof value === 'string' ? Number(value) : value;
    const isUsd = unit === '달러';

    if (isNaN(num) || num === 0) {
        return <span style={{ fontSize: '0.85em' }}>{isUsd ? '$0.00' : `0${unit}`}</span>;
    }

    const formatted = isUsd
        ? Math.abs(num).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4})
        : coin ? formatCoinPrice(Math.abs(num)) : Math.abs(num).toLocaleString();
    const color = num > 0 ? COLORS.up : COLORS.down;
    const sign = num > 0 ? '+' : '-';

    return (
        <span style={{ color, fontSize: '0.85em' }}>
            {isUsd ? `${sign}$${formatted}` : `${sign}${formatted}${unit}`}
        </span>
    );
}