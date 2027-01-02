import {useState} from 'react';
import {Link as RouterLink} from 'react-router-dom';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Link from '@mui/material/Link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Slider from '@mui/material/Slider';
import {formatCoinPrice, formatKrwEstimate, formatMac, formatMarketPrice, renderChangeAmount, renderCoinName, signedRate} from '../../CustomRender';
import MarkdownBlock from '../MarkdownBlock';
import SummaryTiles, {MetricTiles, type MetricTile} from '../SummaryTiles';
import SectionView from '../SectionView';
import AssistantBubble from '../AssistantBubble';
import SectorHeatmap, {HeatmapLegend, type HeatmapTile} from '../../SectorHeatmap';
import {stockCardTitle, streakText} from './cardText';
import TickerBox from '../../TickerBox';
import UsSessionChange from '../../UsSessionChange';
import dayjs from 'dayjs';
import type {
    BriefingPointerPayload, CalendarItemPayload, GlobalIndexPayload, MarketInvestorFlowPayload, MarketSummaryPayload,
    HoldingAlertPayload, NewsRowPayload, RecommendListPayload, StockChoicePayload, StockInvestorFlowPayload, StockQuotePayload, ChatPick, MarketBriefPayload,
    SectorPerformancePayload, SectorRow, SectorStock, TradingRankPayload, WatchlistGroupsPayload, WatchlistKind, WatchlistPayload} from '../../../type/AssistantType';
import {EXCHANGE_LABEL} from '../../../lib/exchange';
import {CardFrame, Eok, INVESTOR_LABEL, MiniTable, SignedText, Stat, amount, fmt, price, rateChip} from './CardParts';

interface Meta { asOf?: string | null; source?: string | null; }

/**
 * 보유 종목 급등락·목표가 도달 알림 한 종목: 종목 시세 카드 상단과 같은 모양 — 종목명(링크) · 알림 시점 가격 크게 · "+5% 도달" 칩.
 * 원화 가격은 저가 코인이 0 으로 적히지 않게 소수 8자리까지 적는다
 */
export function HoldingAlertQuote({p}: { p: HoldingAlertPayload }) {
    const usd = p.currency === 'USD';
    return (
        <Box>
            <Link component={RouterLink} to={p.link} underline="hover" color="inherit" sx={{fontSize: 15, fontWeight: 600}}>{p.name}</Link>
            <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{mt: 0.5}}>
                {p.price != null && <Typography variant="h5" component="p">{usd ? `$${fmt(p.price, 2)}` : p.price.toLocaleString('ko-KR', {maximumFractionDigits: 8})}</Typography>}
                <Chip size="small" color={p.up ? 'error' : 'info'} label={p.label}/>
            </Stack>
        </Box>
    );
}

/** 시장 카드: 브리핑 카드와 같은 부품 — 지수 타일(SummaryTiles) + 섹션(SectionView). 내용은 서버 브리핑 렌더러가 만든다 (2026-10-01) */
export function MarketBriefCard({p, meta}: { p: MarketBriefPayload; meta: Meta }) {
    return (
        <CardFrame title={p.title} asOf={p.asOf} source={meta.source}>
            {p.summary && <SummaryTiles summary={p.summary}/>}
            {p.sections.map((s) => <SectionView key={s.id} section={s}/>)}
        </CardFrame>
    );
}

/** 이전 형식 (예전 답변) */
export function MarketSummaryCard({p, meta}: { p: MarketSummaryPayload; meta: Meta }) {
    const idx = [p.index, p.secondary].filter((x): x is NonNullable<typeof x> => !!x);
    return (
        <CardFrame title={`시장 요약 · ${p.tradingDay}`} {...meta} link="/stock/index/list">
            {idx.map((i) => (
                <Stack key={i.name} direction="row" alignItems="center" spacing={1} sx={{py: 0.25}}>
                    <Typography variant="body2" sx={{fontWeight: 600, flexGrow: 1}}>{i.name}</Typography>
                    <Typography variant="body2">{fmt(i.close, 2)}</Typography>
                    {amount(i.changeAmount)}
                    {rateChip(i.changeRate)}
                </Stack>
            ))}
            {p.flow && (
                <Box sx={{mt: 0.75}}>
                    <Stat label="외국인"><Eok value={p.flow.foreignEok}/></Stat>
                    <Stat label="기관"><Eok value={p.flow.institutionEok}/></Stat>
                    <Stat label="개인"><Eok value={p.flow.individualEok}/></Stat>
                </Box>
            )}
        </CardFrame>
    );
}

/** 처음 보이는 순위 수. 더보기를 누르면 받은 전부(최대 100)를 카드 안 스크롤로 보여 준다 */
const FLOW_PREVIEW = 10;

export function MarketFlowCard({p, meta}: { p: MarketInvestorFlowPayload; meta: Meta }) {
    const [expanded, setExpanded] = useState(false);
    const title = `${INVESTOR_LABEL[p.investor] ?? p.investor} ${p.days}일 ${p.side === 'BUY' ? '순매수' : '순매도'} 상위 · ${p.market ?? '전체'}`  // 예전 카드에는 코스피/코스닥이 있다. 지금은 항상 전체
        + (p.minStreakDays ? ` · ${p.minStreakDays}일 이상 연속` : '')
        + (p.basis ? ` · ${p.basis}` : '')
        + (p.provisional ? ' · 장중 잠정(ETF 제외)' : '');
    const shown = expanded ? p.stocks : p.stocks.slice(0, FLOW_PREVIEW);
    const more = p.stocks.length > FLOW_PREVIEW;
    const withStreak = p.stocks.some((s) => s.streakDays != null);
    const withRate = p.stocks.some((s) => s.periodChangeRate != null);
    return (
        <CardFrame title={title} {...meta}>
            {p.stocks.length === 0
                ? <Typography variant="body2" color="text.secondary">해당 종목이 없습니다</Typography>
                : <MiniTable
                    // 투자자별 매매 화면(InvestorList)과 같은 순서: 순위 · 종목명 · 등락률 · 순매수.
                    // 등락률은 최근 거래일 1일 조회에만 있고(ka10058 현재가는 "지금" 값), 연속 일수는 "N일 연속" 조건(ka10131)에만 있다 — 없으면 칸을 뺀다
                    head={['순위', '종목명', ...(withRate ? ['등락률'] : []), p.side === 'BUY' ? '순매수' : '순매도', ...(withStreak ? ['연속'] : [])]}
                    leftCols={2}
                    // 펼치면 카드 높이는 고정하고 표 안에서 스크롤 (표 머리 고정) — 채팅 흐름이 길게 밀리지 않게
                    maxHeight={expanded ? 520 : undefined}
                    rows={shown.map((s, i) => [
                        i + 1,
                        <Link component={RouterLink} to={`/stock/detail/${s.code}`} underline="hover">{s.name}</Link>,
                        ...(withRate ? [rateChip(s.periodChangeRate)] : []),
                        <Eok value={s.netAmountEok}/>,
                        ...(withStreak ? [s.streakDays ? `${s.streakDays}일` : '-'] : []),
                    ])}
                />}
            {more && (
                <Button size="small" fullWidth onClick={() => setExpanded((v) => !v)} sx={{mt: 0.5}}>
                    {expanded ? '접기' : `더보기 (${p.stocks.length}개)`}
                </Button>
            )}
        </CardFrame>
    );
}

const RANK_TYPE_LABEL: Record<string, string> = {VALUE: '거래대금', VOLUME: '거래량', SURGE: '거래량 급증률'};
const RANK_MARKET_LABEL: Record<string, string> = {KR: '국내', US: '미국', CRYPTO: '코인'};

export function TradingRankCard({p, meta}: { p: TradingRankPayload; meta: Meta }) {
    const [expanded, setExpanded] = useState(false);
    const title = `${RANK_MARKET_LABEL[p.market] ?? p.market} ${RANK_TYPE_LABEL[p.type] ?? p.type} 상위 · ${p.basis}`;
    const shown = expanded ? p.stocks : p.stocks.slice(0, FLOW_PREVIEW);
    const more = p.stocks.length > FLOW_PREVIEW;
    const value = (v: number | null) => p.type === 'SURGE' ? (v === null ? '-' : `${fmt(v, 2)}%`) : fmt(v);
    return (
        <CardFrame title={title} {...meta}>
            {p.stocks.length === 0
                ? <Typography variant="body2" color="text.secondary">해당 종목이 없습니다</Typography>
                : <MiniTable
                    head={['순위', '종목명', '등락률', '현재가', p.valueLabel]}
                    leftCols={2}
                    maxHeight={expanded ? 520 : undefined}
                    rows={shown.map((s) => [
                        s.rank,
                        <Link component={RouterLink} to={s.link} underline="hover">{s.name}</Link>,
                        rateChip(s.changeRate),
                        // 코인은 1원 미만도 있어 코인 순위 화면처럼 소수까지 표기
                        p.market === 'CRYPTO' ? (s.price === null ? '-' : `${formatCoinPrice(s.price)}원`) : price(s.price, p.currency),
                        value(s.value),
                    ])}
                />}
            {more && (
                <Button size="small" fullWidth onClick={() => setExpanded((v) => !v)} sx={{mt: 0.5}}>
                    {expanded ? '접기' : `더보기 (${p.stocks.length}개)`}
                </Button>
            )}
        </CardFrame>
    );
}

/** 업종 소속 종목: 10개 미리보기 + 더보기(카드 안 스크롤) — 거래 순위 카드와 같은 규칙 */
function SectorStockTable({stocks, currency}: { stocks: SectorStock[]; currency: string }) {
    const [expanded, setExpanded] = useState(false);
    const shown = expanded ? stocks : stocks.slice(0, FLOW_PREVIEW);
    if (stocks.length === 0) return <Typography variant="body2" color="text.secondary">해당 종목이 없습니다</Typography>;
    return (
        <>
            <MiniTable
                head={['종목명', '등락률', '현재가', '거래량']}
                maxHeight={expanded ? 520 : undefined}
                rows={shown.map((s) => [
                    <Link component={RouterLink} to={s.link} underline="hover">{s.name}</Link>,
                    rateChip(s.changeRate),
                    price(s.price, currency),
                    fmt(s.volume),
                ])}
            />
            {stocks.length > FLOW_PREVIEW && (
                <Button size="small" fullWidth onClick={() => setExpanded((v) => !v)} sx={{mt: 0.5}}>
                    {expanded ? '접기' : `더보기 (${stocks.length}개)`}
                </Button>
            )}
        </>
    );
}

/** 하위 업종을 포함하는 업종 — 히트맵 툴팁 안내 (국내 업종 화면과 같음) */
const SECTOR_NOTE: Record<string, string> = {'021': '증권·보험 포함'};

const eokText = (v: number | null) => v === null ? '-' : `${fmt(v / 100)}억`;

/** 업종을 하나 말하지 않으면 업종 화면과 같은 히트맵, 하나를 말하면 그 업종의 시장별 소속 종목 */
export function SectorPerformanceCard({p, meta}: { p: SectorPerformancePayload; meta: Meta }) {
    const kr = p.market === 'KR';
    const groupLink = (label: string) => !kr ? '/us-stock/sect/list' : label === '코스닥' ? '/stock/sect/list/101' : '/stock/sect/list/001';

    if (p.sectorName) {
        // 국내 화학처럼 코스피·코스닥 양쪽에 있으면 시장별 블록 — 업종 지수가 달라 등락률도 다르다
        const stockSort = p.sort === 'FALL' ? ' · 하락 순' : p.sort === 'VALUE' ? ' · 거래량 순' : '';
        const only = p.groups.length === 1 ? p.groups[0].sectors[0] : null;
        return (
            <CardFrame title={`${p.sectorName} 업종 · ${p.basis}${stockSort}`} link={only?.link ?? groupLink('코스피')}
                       linkLabel={only ? '업종 화면에서 보기' : undefined} {...meta}>
                <Stack spacing={2}>
                    {p.groups.map((g) => {
                        const s = g.sectors[0];
                        return (
                            <Box key={g.label}>
                                <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{mb: 0.5}}>
                                    <Link component={RouterLink} to={s.link} underline="hover" color="inherit" sx={{fontWeight: 600}}>
                                        {kr ? `${g.label} ${s.name}` : s.name}
                                    </Link>
                                    {rateChip(s.changeRate)}
                                    {kr && (
                                        <Typography variant="caption" color="text.secondary">
                                            거래대금 {eokText(s.tradeAmount)} · 상승 {fmt(s.rising)} / 하락 {fmt(s.falling)}
                                        </Typography>
                                    )}
                                </Stack>
                                <SectorStockTable stocks={g.stocks ?? []} currency={p.currency}/>
                            </Box>
                        );
                    })}
                </Stack>
            </CardFrame>
        );
    }

    const sortLabel = p.sort === 'FALL' ? ' · 하락 순' : p.sort === 'VALUE' ? ' · 거래대금 순' : '';
    const marketLabel = !kr ? '미국' : p.groups.length === 1 ? p.groups[0].label : '국내';
    const tiles = (sectors: SectorRow[]): HeatmapTile[] => sectors.map((s) => ({
        key: s.code,
        name: s.name,
        rate: s.changeRate ?? 0,
        link: s.link,
        tooltip: kr ? [['거래대금', eokText(s.tradeAmount)], ['상승 / 하락', `${fmt(s.rising)} / ${fmt(s.falling)}`]] : undefined,
        note: kr ? SECTOR_NOTE[s.code] : undefined,
    }));
    return (
        <CardFrame title={`${marketLabel} 업종 등락률 · ${p.basis}${sortLabel}`} link={groupLink(p.groups[0]?.label ?? '')} {...meta}>
            <Stack spacing={1.5}>
                {p.groups.map((g) => (
                    <Box key={g.label}>
                        {p.groups.length > 1 && <Typography variant="body2" sx={{fontWeight: 600, mb: 0.5}}>{g.label}</Typography>}
                        <SectorHeatmap tiles={tiles(g.sectors)} palette={kr ? 'kr' : 'us'} dense/>
                    </Box>
                ))}
                <HeatmapLegend palette={kr ? 'kr' : 'us'}/>
            </Stack>
        </CardFrame>
    );
}

/** 종목 상세 페이지 상단과 같은 모양: 큰 현재가 + 등락 금액(renderChangeAmount) + 등락률 칩 */
function QuoteHeader({q}: { q: StockQuotePayload }) {
    const usd = q.currency === 'USD';
    const coin = q.market === 'CRYPTO';
    // 원화 마켓에 없는 코인. 코인 상세와 같이 BTC·USDT 가격 그대로 적고 원화 추산을 아래에 작게 붙인다
    const estimated = isCoinOnlyMarket(q);
    const rate = q.changeRate === null ? null : Number(q.changeRate.toFixed(2));
    const chipColor = rate === null || rate === 0 ? 'default' : rate > 0 ? 'error' : 'info';
    const priceText = (
        <Typography variant="h5" component="p">
            {usd ? `$${fmt(q.price, 2)}` : coin ? formatMarketPrice(q.price, q.currency) : fmt(q.price)}
        </Typography>
    );
    const change = (
        <>
            {q.changeAmount !== null && !estimated && renderChangeAmount(q.changeAmount, usd ? '달러' : '원', coin)}
            <Chip size="small" color={chipColor} label={signedRate(rate)}/>
            {estimated && <Typography variant="caption" color="text.secondary">{q.currency} 기준</Typography>}
        </>
    );
    // 고가·저가 표기. 코인은 1원 미만도 0 으로 보이지 않게 가격과 같은 자릿수로 적는다
    const unitPrice = (v: number | null) =>
        coin && has(v) ? `${formatMarketPrice(v, q.currency)}${estimated ? '' : '원'}` : price(v, q.currency);
    return (
        <Box>
            {q.market === 'US' ? (
                // 미국 종목 상세와 같은 구성: 가격 / [정규장 등락] [장 이름] 등락. 장 이름은 토스 연동 회원만 (2026-11-11),
                // 정규장 등락은 애프터마켓부터 다음 데이마켓 전까지만, 좁으면 장 단위로 줄바꿈 (2026-12-28)
                <>
                    {priceText}
                    <Stack direction="row" alignItems="center" columnGap={2} rowGap={0.5} flexWrap="wrap" sx={{mt: 0.25}}>
                        <UsSessionChange label="정규장" amount={q.session?.regularChangeAmount} rate={q.session?.regularChangeRate}/>
                        <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                            {q.session && <Typography variant="body2" sx={{fontWeight: 600}}>{q.session.label}</Typography>}
                            {change}
                        </Stack>
                    </Stack>
                </>
            ) : (
                <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">{priceText}{change}</Stack>
            )}
            {estimated && (
                <Typography variant="body2" color="text.secondary" sx={{mt: 0.25}}>
                    {has(q.krwPrice) ? `약 ${formatKrwEstimate(q.krwPrice)}원 (추산)` : '-'}
                </Typography>
            )}
            {/* 종목 상세와 같은 순서: 이름 → 가격·등락 → 기준 시점 */}
            {q.basis && <Typography variant="caption" color="text.secondary" component="p" sx={{mt: 0.25}}>{q.basis}</Typography>}
            <QuoteTiles q={q}/>
            <Box sx={{mt: 1}}>
                <Stat label="고가 / 저가">{`${unitPrice(q.high)} / ${unitPrice(q.low)}`}</Stat>
                <Stat label="거래량">{q.market === 'CRYPTO' ? fmt(q.volume, 4) : `${fmt(q.volume)}주`}</Stat>
                {/* 날짜 지정 시세(일봉)는 52주 고저가 없다 */}
                {(has(q.low52w) || has(q.high52w)) && (
                    <Stat label="52주 범위"><RangeGauge low={q.low52w} high={q.high52w} value={q.price} format={unitPrice} wrap={coin}/></Stat>
                )}
                <QuoteProfileRows q={q}/>
            </Box>
        </Box>
    );
}

const has = (v: number | null | undefined): v is number => v !== null && v !== undefined;

/** BTC·USDT 마켓에만 있는 코인인지 (가격이 그 화폐 단위) */
const isCoinOnlyMarket = (q: StockQuotePayload) => q.market === 'CRYPTO' && q.currency !== 'KRW';

/** 국내 시가총액(억원) → "1,201조" · "8,350억" */
const krCap = (eok: number) => (eok >= 10_000 ? `${fmt(Math.round(eok / 10_000))}조` : `${fmt(eok)}억`);

/** 배당 기준일 20260630 → 올해면 "6/30", 지난해면 "2025.12.31" */
const dividendDate = (d: string | null) => {
    if (!d || !/^\d{8}$/.test(d)) return d ?? '-';
    const md = `${Number(d.slice(4, 6))}/${Number(d.slice(6))}`;
    return d.slice(0, 4) === String(dayjs().year()) ? md : `${d.slice(0, 4)}.${d.slice(4, 6)}.${d.slice(6)}`;
};

/**
 * 지표 타일 (브리핑 요약 타일과 같은 부품): PER · PBR · EPS · ROE — 주식에만 있는 지표라 ETF·미국·코인은 타일이 없다.
 * 시가총액·배당·괴리율처럼 종류마다 있고 없고가 갈리는 값은 아래 목록으로 (2026-11-11 사용자 지시)
 */
function QuoteTiles({q}: { q: StockQuotePayload }) {
    const p = q.profile;
    if (!p) return null;
    const tiles: MetricTile[] = [];
    if (has(p.per)) tiles.push({label: 'PER', value: `${fmt(p.per, 2)}배`});
    if (has(p.pbr)) tiles.push({label: 'PBR', value: `${fmt(p.pbr, 2)}배`});
    if (has(p.eps)) tiles.push({label: 'EPS', value: `${fmt(p.eps)}원`});
    if (has(p.roe)) tiles.push({label: 'ROE', value: `${fmt(p.roe, 2)}%`});
    return <MetricTiles tiles={tiles} minWidth={84}/>;
}

/**
 * 52주 범위 게이지: "최저 ──●── 최고" 를 값 칸 안에 한 줄로. 카드 폭 전체를 가로지르지 않게 해 구분선처럼 보이지 않게 한다.
 * 막대는 종목 상세 52주 범위와 같은 부품(Slider disabled · track 없음) — 색도 상세와 같다 (2026-11-11 사용자 지적)
 */
function RangeGauge({low, high, value, format, wrap}: {
    low: number | null; high: number | null; value: number;
    format: (v: number | null) => string;
    /** 좁은 화면에서 줄바꿈. 소수 자리가 긴 코인 가격만 */
    wrap: boolean;
}) {
    const text = (v: number | null) => <Typography component="span" variant="body2" sx={{fontVariantNumeric: 'tabular-nums'}}>{format(v)}</Typography>;
    if (!has(low) || !has(high) || high <= low) return <>{text(low)} ~ {text(high)}</>;
    return (
        <Stack direction="row" alignItems="center" justifyContent="flex-end" columnGap={1.5} flexWrap={wrap ? 'wrap' : 'nowrap'}>
            {text(low)}
            <Slider size="small" track={false} disabled value={Math.min(Math.max(value, low), high)} min={low} max={high}
                    aria-label="52주 범위 안 현재가" sx={{width: 88, flexShrink: 0, py: 1}}/>
            {text(high)}
        </Stack>
    );
}

/** 목록으로 보이는 기본 정보: 시가총액 · 배당수익률 · 최근 배당 · 괴리율(ETF). 값이 있는 것만 */
function QuoteProfileRows({q}: { q: StockQuotePayload }) {
    const p = q.profile;
    if (!p) return null;
    const d = p.lastDividend;
    return (
        <>
            {has(p.marketCap) && <Stat label="시가총액">{q.currency === 'USD' ? formatMac(p.marketCap) : krCap(p.marketCap)}</Stat>}
            {has(p.disparityRate) && <Stat label="괴리율">{signedRate(p.disparityRate)}</Stat>}
            {has(p.dividendYield) && <Stat label="배당수익률">{`${fmt(p.dividendYield, 2)}%`}</Stat>}
            {d && has(d.amount) && (
                <Stat label="최근 배당">
                    {`주당 ${fmt(d.amount)}원 · ${dividendDate(d.baseDate)} 기준${d.kind && d.kind !== '현금배당' ? ` (${d.kind})` : ''}`}
                </Stat>
            )}
        </>
    );
}

/** 종목 1~3개. 1개면 종목명이 제목, 여러 개면 종목별 블록을 쌓는다 (비교) */
export function StockQuoteCard({p, meta}: { p: StockQuotePayload[]; meta: Meta }) {
    // 제목은 미국 종목 상세 페이지와 같은 표기 (이름 + 티커 칸, 1종목·비교 블록 공통). 업종은 티커 칸 뒤에 작게
    const nameLink = (q: StockQuotePayload) => {
        const t = stockCardTitle(q);
        return (
            <>
                <Link component={RouterLink} to={q.link} underline="hover" color="inherit">{t.name}</Link>
                {t.ticker && <TickerBox ticker={t.ticker} sx={{ml: 0.75}}/>}
                {isCoinOnlyMarket(q) && ` · ${q.currency} 마켓`}
                {q.profile?.sector && (
                    <Typography component="span" variant="caption" color="text.secondary" sx={{ml: 1, fontWeight: 400}}>{q.profile.sector}</Typography>
                )}
            </>
        );
    };
    if (p.length === 1) {
        return <CardFrame title={nameLink(p[0])} {...meta}><QuoteHeader q={p[0]}/></CardFrame>;
    }
    return (
        <CardFrame title="종목 비교" {...meta}>
            <Stack divider={<Divider/>} spacing={1.25}>
                {p.map((q) => (
                    <Box key={q.code}>
                        <Typography sx={{fontWeight: 600, mb: 0.5}}>{nameLink(q)}</Typography>
                        <QuoteHeader q={q}/>
                    </Box>
                ))}
            </Stack>
        </CardFrame>
    );
}

/** 키움 일자 20261001 → 2026-10-01 (이미 하이픈 형식이면 그대로) */
const isoDate = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : d);

/** 종목마다 "연속 순매수·순매도 말풍선 → 수급 카드" 순서로 (채팅처럼, 2026-10-01) */
export function StockFlowCard({p, meta}: { p: StockInvestorFlowPayload[]; meta: Meta }) {
    return (
        <Stack spacing={1}>
            {p.map((f) => (
                <Stack key={f.code} spacing={1}>
                    {streakText(f) && <AssistantBubble text={streakText(f)!}/>}
                    <CardFrame title={`${f.name} 투자자 수급`} {...meta} link={f.link} linkLabel="종목 상세">
                        <MiniTable
                            // 종목 상세 투자자 탭과 같은 순서: 날짜 · 개인 · 외국인 · 기관
                            head={['날짜', '개인', '외국인', '기관']}
                            rows={f.days.map((d) => [
                                isoDate(d.date),
                                <Eok value={d.individualEok}/>,
                                <Eok value={d.foreignEok}/>,
                                <Eok value={d.institutionEok}/>,
                            ])}
                        />
                    </CardFrame>
                </Stack>
            ))}
        </Stack>
    );
}

export function GlobalIndexCard({p, meta}: { p: GlobalIndexPayload[]; meta: Meta }) {
    return (
        <CardFrame title="해외 지수 · 금리 · 환율" {...meta}>
            <MiniTable
                head={['지표', '값', '등락', '등락률']}
                rows={p.map((i) => [i.name, i.price, <SignedText text={i.changeAmount}/>, <SignedText text={i.changeRate}/>])}
            />
        </CardFrame>
    );
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
const FLAG: Record<string, string> = {KR: '🇰🇷', US: '🇺🇸'};

/**
 * 일정: 캘린더 화면(EconomicCalendarPage)의 표기 규칙을 따른 날짜 목록 (2026-10-01).
 * 월 격자는 비서 창에서 너무 커서 목록으로 두고, 국기·라벨 모양만 캘린더와 맞춘다.
 * 글자는 전부 검정 — 나라가 섞이는 목록에서 휴일 빨강은 "어느 나라 휴일인지" 오해를 불러 뺐다. 휴장은 "🇺🇸 휴장 · 추수감사절" 글로,
 * 지표는 작은 라벨(미래 일정 노란 바탕), 오늘은 굵게
 */
const MARKET_NAME: Record<string, string> = {KR: '국내 증시', US: '미국 증시'};

/**
 * "추수감사절 다음날 (조기폐장)" → "조기폐장 · 추수감사절 다음날", "개천절" → "휴장 · 개천절". 어느 나라가 쉬는지는 앞의 국기로
 * 국내 장 시각 변경일 "수능일 (10:00 개장·16:30 마감)" → "10:00 개장·16:30 마감 · 수능일" (휴장 아님)
 * 예전 이름 "미국 증시 휴장 (추수감사절)" 은 Redis 에 저장된 지난 카드 표시용으로 유지 (2026-10-09 이름 변경)
 */
const SESSION_CHANGE_NAME = /^(.+) \(((?:\d{2}:\d{2} (?:개장|마감)|프리마켓 휴장|장 시각 변경)(?:·.+)?)\)$/;

const holidayLabel = (name: string) => {
    const legacy = name.match(/^미국 증시 (휴장|조기폐장) \((.+)\)$/);
    if (legacy) return `${legacy[1]} · ${legacy[2]}`;
    const early = name.match(/^(.+) \(조기폐장\)$/);
    if (early) return `조기폐장 · ${early[1]}`;
    const session = name.match(SESSION_CHANGE_NAME);
    return session ? `${session[2]} · ${session[1]}` : `휴장 · ${name}`;
};

export function CalendarCard({p, meta, args}: { p: CalendarItemPayload[]; meta: Meta; args?: Record<string, unknown> | null }) {
    const today = dayjs().format('YYYY-MM-DD');
    const dates = [...new Set(p.map((e) => e.date))];
    // 휴장일 조회면 조회한 나라 중 결과가 없는 나라를 "휴장일 없음"으로 밝힌다 (조건은 카드에 저장된 도구 인자. 예전 답변엔 없음)
    const holidayQuery = args?.type === 'HOLIDAY';
    const queried = typeof args?.country === 'string' ? [args.country] : ['KR', 'US'];
    // 국내 장 시각 변경일(수능일 등)은 휴장이 아니라 "휴장일 없음" 판정에서 뺀다
    const noHoliday = holidayQuery
        ? queried.filter((c) => !p.some((e) => e.country === c && e.type === 'HOLIDAY' && !(c === 'KR' && SESSION_CHANGE_NAME.test(e.name))))
        : [];
    return (
        <CardFrame title="일정" {...meta} link="/calendar" linkLabel="캘린더">
            {p.length === 0 && !holidayQuery && <Typography variant="body2" color="text.secondary">해당 기간에 일정이 없습니다</Typography>}
            <Stack spacing={1}>
                {dates.map((date) => {
                    const events = p.filter((e) => e.date === date);
                    const d = dayjs(date);
                    const isToday = date === today;
                    return (
                        <Stack key={date} direction="row" spacing={1.5} alignItems="flex-start">
                            <Typography variant="body2" sx={{
                                minWidth: 76, flexShrink: 0, fontWeight: isToday ? 700 : 500,
                            }}>
                                {`${d.format('M/D')} (${WEEKDAY[d.day()]})`}
                            </Typography>
                            <Stack spacing={0.5} sx={{minWidth: 0}}>
                                {events.map((e, i) => e.type === 'HOLIDAY'
                                    ? <Typography key={i} variant="body2">{FLAG[e.country] ?? e.country} {holidayLabel(e.name)}</Typography>
                                    : (
                                        <Box key={i} sx={{
                                            px: 0.75, py: 0.25, borderRadius: 0.5, fontSize: 13, alignSelf: 'flex-start',
                                            bgcolor: date > today ? 'warning.light' : 'action.hover',
                                            color: 'text.primary',
                                        }}>
                                            {FLAG[e.country] ?? e.country} {e.name}{e.value ? ` ${e.value}` : ''}
                                        </Box>
                                    ))}
                            </Stack>
                        </Stack>
                    );
                })}
            </Stack>
            {noHoliday.length > 0 && (
                // 표의 한 줄이 아니라 안내 문구로 (국기 없이 작은 회색 글씨, 2026-10-01)
                <Typography variant="caption" color="text.secondary" display="block" sx={{mt: p.length > 0 ? 1.25 : 0}}>
                    {noHoliday.length === 2
                        ? '이 기간에는 국내·미국 증시 모두 휴장일이 없습니다.'
                        : `이 기간에는 ${MARKET_NAME[noHoliday[0]] ?? noHoliday[0]} 휴장일이 없습니다.`}
                </Typography>
            )}
        </CardFrame>
    );
}

const GRADE_ORDER = ['STRONG_BUY', 'BUY', 'HOLD', 'SELL', 'STRONG_SELL'];

/**
 * 추천 종목: 브리핑 "오늘 추천" 섹션과 같은 표·색 (등급 · 종목 수 · 종목, 매수 쪽 빨강·매도 쪽 파랑 — 서버 coloredGrade 와 같은 색 문법).
 * 같은 MarkdownBlock 으로 그린다 (2026-10-01)
 */
export function RecommendCard({p, meta}: { p: RecommendListPayload; meta: Meta }) {
    const grades = GRADE_ORDER.filter((g) => p.items.some((i) => i.grade === g));
    const colored = (g: string) => (g === 'STRONG_BUY' || g === 'BUY' ? `{${g}|up}` : g === 'SELL' || g === 'STRONG_SELL' ? `{${g}|down}` : g);
    const table = ['| 등급 | 종목 수 | 종목 |', '|:---|---:|:---|', ...grades.map((g) => {
        const names = p.items.filter((i) => i.grade === g).map((i) => i.name);
        return `| ${colored(g)} | ${names.length} | ${names.join(', ')} |`;
    })].join('\n');
    return (
        <CardFrame title={`추천 종목${p.pickDate ? ` (${dayjs(p.pickDate).format('M/D')} 기준)` : ''}`} {...meta} link="/stock/recommend/list" linkLabel="추천 화면">
            {p.items.length === 0
                ? <Typography variant="body2" color="text.secondary">해당 종목이 없습니다</Typography>
                : <MarkdownBlock text={table}/>}
        </CardFrame>
    );
}

export function NewsCard({p, meta}: { p: NewsRowPayload[]; meta: Meta }) {
    return (
        <CardFrame title="뉴스" {...meta}>
            {p.length === 0 && <Typography variant="body2" color="text.secondary">검색된 뉴스가 없습니다</Typography>}
            {/* 종목 상세 뉴스 탭과 같은 줄 모양: 굵은 제목 · 날짜, 줄 구분선, 줄 전체 클릭 (요약은 넣지 않음) */}
            <Box>
                {p.map((n) => (
                    <Box key={n.link} onClick={() => window.open(n.link, '_blank', 'noopener,noreferrer')}
                         sx={{py: 1.25, borderBottom: '1px solid', borderColor: 'divider', cursor: 'pointer', '&:hover': {bgcolor: 'action.hover'}, '&:last-of-type': {borderBottom: 'none'}}}>
                        <Typography variant="body2" sx={{fontWeight: 600, mb: 0.5}}>{n.title}</Typography>
                        <Typography variant="caption" color="text.disabled" sx={{display: 'block'}}>{n.pubDate}</Typography>
                    </Box>
                ))}
            </Box>
        </CardFrame>
    );
}

/** 타임라인의 브리핑 메시지로 스크롤. 아직 안 불러온 메시지면 안내만 */
export function BriefingLinkCard({p, meta}: { p: BriefingPointerPayload; meta: Meta }) {
    const go = () => document.getElementById(`assistant-msg-${p.messageId}`)?.scrollIntoView({block: 'start', behavior: 'smooth'});
    const loaded = typeof document !== 'undefined' && !!document.getElementById(`assistant-msg-${p.messageId}`);
    return (
        <CardFrame personal title={`브리핑 · ${dayjs(p.createdAt).format('M/D HH:mm')}`} {...meta}>
            <Typography variant="body2" sx={{mb: 0.75}}>{p.headline}</Typography>
            {loaded
                ? <Button size="small" variant="outlined" onClick={go}>브리핑으로 이동</Button>
                : <Typography variant="caption" color="text.secondary">위의 &quot;이전 메시지 더 보기&quot;로 해당 날짜까지 불러와 확인해 주세요.</Typography>}
        </CardFrame>
    );
}

export function StockChoiceCard({p, onPick}: { p: StockChoicePayload; onPick?: (pick: ChatPick) => void }) {
    const MARKET: Record<string, string> = {KR: '국내', US: '미국', CRYPTO: '코인'};
    // 정확히 일치하지 않아 제안한 후보면 1개여도 바로 확정하지 않고 묻는다 (2026-10-27)
    const similar = p.candidates.length > 0 && p.candidates.every((c) => c.similar);
    const title = !similar ? '어떤 종목인가요?' : p.candidates.length === 1 ? '이 종목이 맞나요?' : '이 중에 찾는 종목이 있나요?';
    return (
        <CardFrame title={title}>
            <Typography variant="caption" color="text.secondary" display="block" sx={{mb: 0.75}}>
                {similar ? <>&quot;{p.query}&quot;와 정확히 일치하는 종목이 없습니다. 맞는 종목을 눌러 주세요</> : <>&quot;{p.query}&quot; 검색 결과</>}
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={0.75}>
                {p.candidates.map((c) => (
                    <Button key={`${c.market}-${c.code}`} size="small" variant="outlined"
                            onClick={() => onPick?.({code: c.code, market: c.market, name: c.name})}>
                        {c.name} <Typography component="span" variant="caption" color="text.secondary" sx={{ml: 0.5}}>{MARKET[c.market]} {c.tradeMarket ?? c.code}</Typography>
                    </Button>
                ))}
            </Stack>
        </CardFrame>
    );
}

const WATCHLIST_KIND_LABEL: Record<WatchlistKind, string> = {STOCK: '주식', CRYPTO: '코인'};

/**
 * 관심종목 그룹 목록: 버튼을 누르면 그 그룹의 종목 카드 (비서가 LLM 없이 조회). 버튼 모양은 종목 선택 카드와 같다.
 * 주식·코인 그룹이 섞여 있을 때만 종류를 붙인다. 웹 관심종목 메뉴처럼 2차 인증 없이 보인다
 */
export function WatchlistGroupsCard({p, meta, onPick}: { p: WatchlistGroupsPayload; meta: Meta; onPick?: (pick: ChatPick) => void }) {
    const mixed = new Set(p.groups.map((g) => g.kind)).size > 1;
    return (
        <CardFrame title="관심종목 그룹" {...meta}>
            {p.notice && <Typography variant="body2" color="text.secondary" sx={{mb: 0.75}}>{p.notice}</Typography>}
            <Stack direction="row" flexWrap="wrap" gap={0.75}>
                {p.groups.map((g) => (
                    <Button key={`${g.kind}-${g.groupId}`} size="small" variant="outlined"
                            onClick={() => onPick?.({groupId: g.groupId, kind: g.kind, name: g.name})}>
                        {g.name}
                        <Typography component="span" variant="caption" color="text.secondary" sx={{ml: 0.5}}>
                            {mixed ? `${WATCHLIST_KIND_LABEL[g.kind]} · ` : ''}{g.count}종목
                        </Typography>
                    </Button>
                ))}
            </Stack>
        </CardFrame>
    );
}

/** 관심종목 그룹 하나: 관심종목 화면과 같은 열 (종목명 · 거래소 · 등락률 · 현재가), 10개 미리보기 + 더보기 */
export function WatchlistCard({p, meta}: { p: WatchlistPayload; meta: Meta }) {
    const [expanded, setExpanded] = useState(false);
    const shown = expanded ? p.items : p.items.slice(0, FLOW_PREVIEW);
    const crypto = p.kind === 'CRYPTO';
    return (
        <CardFrame title={`관심종목 · ${p.groupName}`} {...meta} link={p.link} linkLabel="관심종목 화면">
            {p.items.length === 0
                ? <Typography variant="body2" color="text.secondary">그룹에 종목이 없습니다</Typography>
                : <MiniTable
                    head={['종목명', ...(crypto ? [] : ['거래소']), '등락률', '현재가']}
                    maxHeight={expanded ? 520 : undefined}
                    rows={shown.map((s) => [
                        s.link
                            ? <Link component={RouterLink} to={s.link} underline="hover">{renderCoinName(s.name, s.estimated, s.tradedAt)}</Link>
                            : renderCoinName(s.name, s.estimated, s.tradedAt),
                        ...(crypto ? [] : [s.market === 'US' ? (EXCHANGE_LABEL[s.exchange ?? ''] ?? s.exchange) : (s.exchange ?? '')]),
                        rateChip(s.changeRate),
                        // 코인은 1원 미만도 있어 코인 화면처럼 소수까지 표기
                        crypto ? (s.price === null ? '-' : `${formatCoinPrice(s.price)}원`) : price(s.price, s.currency),
                    ])}
                />}
            {p.items.length > FLOW_PREVIEW && (
                <Button size="small" fullWidth onClick={() => setExpanded((v) => !v)} sx={{mt: 0.5}}>
                    {expanded ? '접기' : `더보기 (${p.items.length}개)`}
                </Button>
            )}
        </CardFrame>
    );
}
