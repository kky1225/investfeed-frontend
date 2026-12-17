import {useMemo, useState, type ReactNode} from "react";
import {useQuery} from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Stack from "@mui/material/Stack";
import MenuItem from "@mui/material/MenuItem";
import TextField from "@mui/material/TextField";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Paper from "@mui/material/Paper";
import Divider from "@mui/material/Divider";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import PieChartRoundedIcon from "@mui/icons-material/PieChartRounded";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import {DataGrid, type GridColDef, type GridRenderCellParams} from "@mui/x-data-grid";
import {requireOk} from "../../lib/apiResponse.ts";
import HoldingSummaryCard from "../holding/HoldingSummaryCard.tsx";
import CustomPieChart from "../../components/CustomPieChart.tsx";
import {renderChip, renderTradeColor} from "../../components/CustomRender.tsx";
import BlindText from "../../components/BlindText.tsx";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import Tooltip from "@mui/material/Tooltip";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import IconButton from "@mui/material/IconButton";
import CloseIcon from "@mui/icons-material/Close";
import FreshnessIndicator from "../../components/FreshnessIndicator.tsx";
import {usePollingQuery} from "../../lib/pollingQuery.ts";
import {
    fetchPaperAccount,
    fetchPaperRealizedPnl,
    fetchPaperTradeHistory,
    fetchPaperReport,
    fetchPaperHoldingGrade,
} from "../../api/admin/PaperTradeApi.ts";
import type {
    AdminHoldingGradeRes,
    AdminPaperAccountRes,
    AdminPaperRealizedPnlRes,
    AdminPaperTradeHistoryRes,
    HoldingGradeItem,
    PaperTradeReportRes,
    PaperHoldingItem,
    PaperRealizedPnlMonthlyItem,
    PaperTradeHistoryItem,
} from "../../type/PaperTradeManagementType.ts";
import type {HoldingStock} from "../../type/HoldingType.ts";

export default function PaperTradeManagement() {
    const [mainTab, setMainTab] = useState(0);

    return (
        <Box sx={{width: '100%', maxWidth: {sm: '100%', md: 'var(--page-max-width)'}}}>
            <Box sx={{display: 'flex', alignItems: 'center', gap: 1, mb: 2}}>
                <Typography component="h2" variant="h6">
                    모의투자 매매
                </Typography>
            </Box>

            <Tabs value={mainTab} onChange={(_, v) => setMainTab(v)} sx={{mb: 2}}>
                <Tab label="주식 계좌"/>
                <Tab label="실현손익"/>
                <Tab label="거래내역"/>
                <Tab label="보유 평가"/>
                <Tab label="성과 리포트"/>
            </Tabs>

            {mainTab === 0 && <PaperAccountPanel/>}
            {mainTab === 1 && <PaperRealizedPnlPanel/>}
            {mainTab === 2 && <PaperTradeHistoryPanel/>}
            {mainTab === 3 && <PaperHoldingGradePanel/>}
            {mainTab === 4 && <ReportSection/>}
        </Box>
    );
}

function PaperAccountPanel() {
    const [showChart, setShowChart] = useState(false);
    const [showList, setShowList] = useState(true);

    const {data, isLoading: loading, lastUpdated, pollError} = usePollingQuery<AdminPaperAccountRes>(
        ['admin-paper-account'],
        async (config) => fetchPaperAccount(config),
        {intervalMs: 60_000, refetchOnWindowFocus: false},
    );

    const holdings: HoldingStock[] = useMemo(() => {
        const list = data?.holdings ?? [];
        return list.map((h, idx) => paperToHoldingStock(h, idx));
    }, [data]);

    const s = data?.summary;
    const totPurAmt = String(s?.totalPurAmt ?? 0);
    const totEvltAmt = String(s?.totalEvltAmt ?? 0);
    const totEvltPl = String(s?.totalEvltPl ?? 0);
    const totPrftRt = s?.totalPrftRt != null ? s.totalPrftRt.toFixed(2) : "0";
    const balance = String(s?.orderableAmt ?? 0);

    const columns: GridColDef[] = [
        {field: 'stkNm', headerName: '종목명', flex: 1.5, minWidth: 150},
        {field: 'prftRt', headerName: '수익률', flex: 0.8, minWidth: 100,
            renderCell: (params) => renderChip(params.value as number)},
        {field: 'curPrc', headerName: '현재가', flex: 1, minWidth: 100,
            renderCell: (params) => <BlindText>{Number(params.value).toLocaleString()}</BlindText>},
        {field: 'rmndQty', headerName: '보유수량', flex: 0.8, minWidth: 80,
            renderCell: (params) => <BlindText>{Number(params.value).toLocaleString()}</BlindText>},
        {field: 'purPric', headerName: '매입가', flex: 1, minWidth: 100,
            valueFormatter: (value: string) => Number(value).toLocaleString()},
        {field: 'evltAmt', headerName: '평가금액', flex: 1, minWidth: 120,
            renderCell: (params) => <BlindText>{Number(params.value).toLocaleString()}</BlindText>},
        {field: 'evltvPrft', headerName: '평가손익', flex: 1, minWidth: 120,
            renderCell: (params) => <BlindText>{renderTradeColor(Number(params.value))}</BlindText>},
        {field: 'purAmt', headerName: '매입금액', flex: 1, minWidth: 120,
            renderCell: (params) => <BlindText>{Number(params.value).toLocaleString()}</BlindText>},
        {field: 'possRt', headerName: '비중', flex: 0.6, minWidth: 80,
            valueFormatter: (value: string) => `${value}%`},
    ];

    const rows = holdings.map(stock => ({
        id: stock.id,
        stkCd: stock.stkCd,
        stkNm: stock.stkNm,
        curPrc: stock.curPrc,
        rmndQty: stock.rmndQty,
        purPric: stock.purPric,
        purAmt: stock.purAmt,
        evltAmt: stock.evltAmt,
        evltvPrft: stock.evltvPrft,
        prftRt: stock.prftRt,
        possRt: stock.possRt,
    }));

    return (
        <Box sx={{width: '100%', maxWidth: {sm: '100%', md: 'var(--page-max-width)'}}}>
            <HoldingSummaryCard
                totPurAmt={totPurAmt}
                totEvltAmt={totEvltAmt}
                totEvltPl={totEvltPl}
                totPrftRt={totPrftRt}
                balance={balance}
                loading={loading}
            />

            <Box sx={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2}}>
                <Button
                    variant="outlined"
                    size="small"
                    startIcon={<PieChartRoundedIcon/>}
                    endIcon={showChart ? <KeyboardArrowUpIcon/> : <KeyboardArrowDownIcon/>}
                    onClick={() => setShowChart(!showChart)}
                >
                    투자 비중 보기
                </Button>
                {!loading && <FreshnessIndicator lastUpdated={lastUpdated} error={pollError}/>}
            </Box>

            <Collapse in={showChart}>
                <Box sx={{mb: 3}}>
                    <CustomPieChart holdings={holdings} totalEvltAmt={totEvltAmt}/>
                </Box>
            </Collapse>

            <Box sx={{display: 'flex', justifyContent: 'flex-end', mb: 1}}>
                <Button
                    size="small"
                    endIcon={showList ? <KeyboardArrowUpIcon/> : <KeyboardArrowDownIcon/>}
                    onClick={() => setShowList(!showList)}
                >
                    {showList ? '종목 접기' : '종목 펼치기'}
                </Button>
            </Box>

            <Collapse in={showList}>
                <DataGrid
                    autoHeight
                    rows={rows}
                    columns={columns}
                    getRowClassName={(params) =>
                        params.indexRelativeToCurrentPage % 2 === 0 ? 'even' : 'odd'
                    }
                    initialState={{pagination: {paginationModel: {pageSize: 20}}}}
                    pageSizeOptions={[10, 20, 50, 100]}
                    disableColumnResize
                    density="compact"
                    loading={loading}
                    slotProps={{
                        loadingOverlay: {variant: 'skeleton', noRowsVariant: 'skeleton'},
                    }}
                    localeText={{noRowsLabel: '데이터가 없습니다.'}}
                />
            </Collapse>
        </Box>
    );
}

function paperToHoldingStock(p: PaperHoldingItem, idx: number): HoldingStock {
    const prftRtStr = p.prftRt != null
        ? (p.prftRt > 0 ? `+${p.prftRt.toFixed(2)}` : p.prftRt.toFixed(2))
        : "0";
    const possRtStr = p.possRt != null ? p.possRt.toFixed(2) : "0";
    return {
        id: idx + 1,
        stkCd: p.stkCd,
        stkNm: p.stkNm,
        curPrc: String(p.curPrc),
        purPric: String(p.purPric),
        purAmt: String(p.purAmt),
        evltAmt: String(p.evltAmt),
        evltvPrft: String(p.evltvPrft),
        prftRt: prftRtStr,
        rmndQty: String(p.rmndQty),
        possRt: possRtStr,
        predClosePric: String(p.curPrc),  // 모의 미보유 — 일간수익 계산 안 함
    };
}

type ViewMode = 'monthly' | 'yearly' | 'all';

function PaperRealizedPnlPanel() {
    const currentDate = new Date();
    const [viewMode, setViewMode] = useState<ViewMode>('monthly');
    const [year, setYear] = useState(currentDate.getFullYear());
    const [month, setMonth] = useState(currentDate.getMonth() + 1);
    const [showList, setShowList] = useState(true);

    const {data, isLoading: loading} = useQuery<AdminPaperRealizedPnlRes>({
        queryKey: ['admin-paper-realized', viewMode, year, month],
        queryFn: async () => requireOk(
            await fetchPaperRealizedPnl(
                viewMode,
                viewMode !== 'all' ? year : undefined,
                viewMode === 'monthly' ? month : undefined,
            ),
            '실현손익 조회',
        ),
        refetchOnWindowFocus: false,
    });

    const items = data?.items ?? [];
    const totalPnl = useMemo(() => items.reduce((sum, x) => sum + x.realizedPnl, 0), [items]);
    const pnlColor = totalPnl > 0 ? 'error.main' : totalPnl < 0 ? 'info.main' : 'text.primary';
    const years = Array.from({length: 10}, (_, i) => currentDate.getFullYear() - i);
    const months = Array.from({length: 12}, (_, i) => i + 1);

    const columns: GridColDef<PaperRealizedPnlMonthlyItem & {id: number}>[] = [
        {field: 'period', headerName: '기간', flex: 1, minWidth: 120,
            valueGetter: (_v, row) => `${row.year}년 ${row.month}월`},
        {field: 'realizedPnl', headerName: '실현손익', flex: 1, minWidth: 150, align: 'right', headerAlign: 'right',
            renderCell: (params: GridRenderCellParams) => {
                const val = params.value as number;
                const color = val > 0 ? 'error.main' : val < 0 ? 'info.main' : 'text.primary';
                return <BlindText><Typography variant="body2" sx={{color, fontWeight: 600}}>{val > 0 ? '+' : ''}{val.toLocaleString()}원</Typography></BlindText>;
            }},
        {field: 'totalBuyAmt', headerName: '총매수', flex: 1, minWidth: 120, align: 'right', headerAlign: 'right',
            renderCell: (params: GridRenderCellParams) => <BlindText><Typography variant="body2">{(params.value as number)?.toLocaleString() ?? '-'}원</Typography></BlindText>},
        {field: 'totalSellAmt', headerName: '총매도', flex: 1, minWidth: 120, align: 'right', headerAlign: 'right',
            renderCell: (params: GridRenderCellParams) => <BlindText><Typography variant="body2">{(params.value as number)?.toLocaleString() ?? '-'}원</Typography></BlindText>},
        {field: 'tradeFee', headerName: '수수료', width: 100, align: 'right', headerAlign: 'right',
            renderCell: (params: GridRenderCellParams) => <Typography variant="body2">{(params.value as number)?.toLocaleString() ?? '-'}원</Typography>},
        {field: 'tradeTax', headerName: '세금', width: 100, align: 'right', headerAlign: 'right',
            renderCell: (params: GridRenderCellParams) => <Typography variant="body2">{(params.value as number)?.toLocaleString() ?? '-'}원</Typography>},
    ];

    const rows = items.map((x, i) => ({id: i + 1, ...x}));

    return (
        <Box>
            <Stack direction="row" spacing={1} sx={{mb: 2}} alignItems="center">
                <TextField select size="small" value={viewMode}
                           onChange={(e) => setViewMode(e.target.value as ViewMode)}
                           sx={{minWidth: 100}}>
                    <MenuItem value="monthly">월별</MenuItem>
                    <MenuItem value="yearly">연별</MenuItem>
                    <MenuItem value="all">전체</MenuItem>
                </TextField>
                {viewMode !== 'all' && (
                    <TextField select size="small" value={year}
                               onChange={(e) => setYear(Number(e.target.value))}
                               sx={{minWidth: 100}}>
                        {years.map(y => <MenuItem key={y} value={y}>{y}년</MenuItem>)}
                    </TextField>
                )}
                {viewMode === 'monthly' && (
                    <TextField select size="small" value={month}
                               onChange={(e) => setMonth(Number(e.target.value))}
                               sx={{minWidth: 80}}>
                        {months.map(m => <MenuItem key={m} value={m}>{m}월</MenuItem>)}
                    </TextField>
                )}
            </Stack>

            <Card variant="outlined" sx={{mb: 3}}>
                <CardContent>
                    <Typography variant="body2" sx={{color: 'text.secondary', mb: 0.5}}>
                        {viewMode === 'monthly' ? `${year}년 ${month}월`
                            : viewMode === 'yearly' ? `${year}년` : '전체'} 실현손익
                    </Typography>
                    <Typography variant="h4" sx={{fontWeight: 700, color: loading ? undefined : pnlColor}}>
                        {loading ? <Skeleton width="40%"/> :
                            <BlindText>{totalPnl > 0 ? '+' : ''}{totalPnl.toLocaleString()}원</BlindText>}
                    </Typography>
                </CardContent>
            </Card>

            <Box sx={{display: 'flex', justifyContent: 'flex-end', mb: 1}}>
                <Button
                    size="small"
                    endIcon={showList ? <KeyboardArrowUpIcon/> : <KeyboardArrowDownIcon/>}
                    onClick={() => setShowList(!showList)}
                >
                    {showList ? '내역 접기' : '내역 펼치기'}
                </Button>
            </Box>

            <Collapse in={showList}>
                <DataGrid
                    autoHeight
                    rows={rows}
                    columns={columns}
                    disableRowSelectionOnClick
                    pageSizeOptions={[10, 20, 50, 100]}
                    initialState={{pagination: {paginationModel: {pageSize: 10}}}}
                    loading={loading}
                    slotProps={{
                        loadingOverlay: {variant: 'skeleton', noRowsVariant: 'skeleton'},
                    }}
                    localeText={{noRowsLabel: '데이터가 없습니다.'}}
                    sx={{
                        '& .MuiDataGrid-cell': {cursor: 'default', display: 'flex', alignItems: 'center'},
                        border: 'none',
                    }}
                />
            </Collapse>
        </Box>
    );
}

function PaperTradeHistoryPanel() {
    const today = ((): string => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    const [ordDt, setOrdDt] = useState<string>(today);

    const {data, isLoading} = useQuery<AdminPaperTradeHistoryRes>({
        queryKey: ['admin-paper-trade-history', ordDt],
        queryFn: async () => requireOk(await fetchPaperTradeHistory(ordDt), '거래내역 조회'),
        refetchOnWindowFocus: false,
    });

    const columns: GridColDef<PaperTradeHistoryItem & {id: number}>[] = [
        {field: 'ordTm', headerName: '체결시각', width: 100, align: 'center', headerAlign: 'center'},
        {field: 'stkCd', headerName: '종목코드', width: 100},
        {field: 'stkNm', headerName: '종목명', flex: 1, minWidth: 150},
        {field: 'ioTpNm', headerName: '구분', width: 110,
            renderCell: (p) => {
                const v = (p.value as string | null) ?? '-';
                const buy = v.includes('매수');
                const sell = v.includes('매도');
                const color = buy ? 'error.main' : sell ? 'info.main' : 'text.primary';
                return <Typography variant="body2" sx={{color, fontWeight: 600}}>{v}</Typography>;
            }},
        {field: 'trdeTp', headerName: '매매구분', width: 90},
        {field: 'cntrQty', headerName: '체결수량', width: 100, align: 'right', headerAlign: 'right',
            renderCell: (p) => <BlindText>{Number(p.value).toLocaleString()}</BlindText>},
        {field: 'cntrUv', headerName: '체결단가', width: 110, align: 'right', headerAlign: 'right',
            renderCell: (p) => <BlindText>{Number(p.value).toLocaleString()}</BlindText>},
        {field: 'ordQty', headerName: '주문수량', width: 100, align: 'right', headerAlign: 'right',
            renderCell: (p) => <Typography variant="body2">{Number(p.value).toLocaleString()}</Typography>},
        {field: 'ordUv', headerName: '주문단가', width: 100, align: 'right', headerAlign: 'right',
            renderCell: (p) => <Typography variant="body2">{Number(p.value).toLocaleString()}</Typography>},
        {field: 'tradeReason', headerName: '매매 사유', width: 170, align: 'center', headerAlign: 'center',
            renderCell: (p) => renderTradeReason(p.value as string | null)},
        {field: 'ordNo', headerName: '주문번호', width: 100},
    ];

    return (
        <Box>
            <Stack direction="row" spacing={1} sx={{mb: 2}} alignItems="center">
                <TextField
                    type="date"
                    size="small"
                    label="일자"
                    value={ordDt}
                    onChange={(e) => setOrdDt(e.target.value)}
                    slotProps={{inputLabel: {shrink: true}}}
                    sx={{minWidth: 160}}
                />
            </Stack>

            <DataGrid
                autoHeight
                rows={(data?.items ?? []).map((t, i) => ({id: i + 1, ...t}))}
                columns={columns}
                density="compact"
                disableRowSelectionOnClick
                loading={isLoading}
                pageSizeOptions={[20, 50, 100]}
                initialState={{pagination: {paginationModel: {pageSize: 20}}}}
                slotProps={{
                    loadingOverlay: {variant: 'skeleton', noRowsVariant: 'skeleton'},
                }}
                localeText={{noRowsLabel: '해당 일자 체결내역이 없습니다.'}}
                sx={{
                    '& .MuiDataGrid-cell': {display: 'flex', alignItems: 'center'},
                }}
            />
        </Box>
    );
}

const MODULE_LABELS: Array<[keyof HoldingGradeItem, string]> = [
    ['pvTrigger', '변동성'], ['maTrigger', '이동평균'], ['vpTrigger', '거래량'],
    ['rsiTrigger', 'RSI'], ['hl52wTrigger', '52주'], ['breakoutTrigger', '돌파'],
];

const GRADE_KR: Record<string, string> = {
    STRONG_BUY: '강력매수', BUY: '매수', HOLD: '중립', SELL: '매도',
    STRONG_SELL: '강력매도', HARD_SELL: '즉시전량매도',
};
const gradeKr = (g: string | null | undefined) => (g ? GRADE_KR[g] ?? g : '-');

const TIER_KR: Record<string, string> = {
    HARD_SELL: '하드스톱(즉시전량)', BLOCK_FREEZE: '외인강반대(동결)',
    BLOCK_PARTIAL: '외인중간반대(부분비중)', MODULE_HALF: '모듈승급(반비중)', CONFLICT: '양방향 충돌',
    HIGH52W_BLOCK: '52주 −20% 차단(동결)',
};

/** 52주 차단 전 등급(모듈 보정까지 끝난 등급). 차단이 없으면 최종 등급과 같다 */
const preBlockGrade = (row: HoldingGradeItem) => row.high52wBlockedType ?? row.type;

const fmtDistHigh = (v: number | null) => (v != null ? `${v.toFixed(2)}%` : '-');

const GATE_FORCE_TIERS = ['HARD_SELL', 'BLOCK_FREEZE'];
const GATE_CLAMP_TIERS = ['BLOCK_PARTIAL'];

type GradeChangeSource = 'NONE' | 'GATE' | 'GATE_CLAMP' | 'MODULE';

function gradeChangeSource(row: HoldingGradeItem): GradeChangeSource {
    if (row.preAdjustmentType == null || row.preAdjustmentType === preBlockGrade(row)) return 'NONE';
    const tiers = (row.evaluationReason ?? '').split('|').filter(Boolean);
    if (tiers.some((t) => GATE_FORCE_TIERS.includes(t))) return 'GATE';
    if (tiers.some((t) => GATE_CLAMP_TIERS.includes(t))) return 'GATE_CLAMP';
    return 'MODULE';
}

function buildEvalReason(row: HoldingGradeItem): string {
    const parts: string[] = [];

    if (row.backboneReason && row.backboneReason !== '-') {
        parts.push(`[수급] ${row.backboneReason}`);
    } else {
        parts.push(row.evaluationReason?.includes('CONFLICT')
            ? '[수급] 매수·매도 신호 동시 발생(충돌) → 방향 미확정 → HOLD'
            : '[수급] 연기금 강도 1차 필터 미달 → 수급 신호 없음 → HOLD');
    }

    const promoted = MODULE_LABELS.filter(([k]) => row[k] === 'PROMOTE').map(([, l]) => l);
    const demoted = MODULE_LABELS.filter(([k]) => row[k] === 'DEMOTE').map(([, l]) => l);
    const votes = [
        promoted.length > 0 ? `격상 ${promoted.join('·')}` : null,
        demoted.length > 0 ? `격하 ${demoted.join('·')}` : null,
    ].filter(Boolean).join(' / ');
    const source = gradeChangeSource(row);
    const shift = `${gradeKr(row.preAdjustmentType)}에서 ${gradeKr(preBlockGrade(row))}로`;
    if (source === 'GATE') {
        parts.push(`[게이트] ${shift} 강제`);
        if (votes) parts.push(`[모듈] ${votes} (게이트 우선 → 미적용)`);
    } else if (source === 'GATE_CLAMP') {
        parts.push(`[모듈] ${votes || '보정'} → ${shift} 조정 (게이트 등급 범위 제한 내)`);
    } else if (source === 'MODULE') {
        parts.push(`[모듈] ${votes || '보정'} → ${shift} 조정`);
    } else if (votes) {
        parts.push(`[모듈] ${votes} (문턱 미달 → 등급 유지)`);
    }
    if (row.high52wBlockedType) {
        parts.push(`[52주 차단] 고점 대비 ${fmtDistHigh(row.distFromHigh52w)} → ${gradeKr(row.high52wBlockedType)}에서 중립으로 동결`);
    }

    const tiers = (row.evaluationReason ?? '').split('|').filter(Boolean).map(t => TIER_KR[t] ?? t);
    if (tiers.length > 0) parts.push(`[적용] ${tiers.join(' · ')}`);

    return parts.join('  ');
}

function renderTradeReason(reason: string | null) {
    if (!reason) return <Typography variant="body2" color="text.disabled">-</Typography>;
    let chip: ReactNode;
    if (reason.includes('현금회수')) {
        const tier = reason.match(/현금회수 매도\(([^,)]+)/)?.[1] ?? '';
        chip = <Chip size="small" color="warning" variant="outlined" label={`현금확보${tier ? ` · ${tier}` : ''}`}/>;
    } else if (reason.includes('2차 발행')) {
        chip = <Chip size="small" color="secondary" variant="outlined" label="2차 매수"/>;
    } else if (reason.includes('동시호가')) {
        chip = <Typography variant="body2" color="text.secondary">정규 발행</Typography>;
    } else {
        chip = <Typography variant="body2" color="text.secondary">{reason.slice(0, 12)}…</Typography>;
    }
    return <Tooltip title={reason} arrow>{<Box component="span">{chip}</Box>}</Tooltip>;
}

type GradeType = 'STRONG_BUY' | 'BUY' | 'HOLD' | 'SELL' | 'STRONG_SELL';

function PaperHoldingGradePanel() {
    const today = ((): string => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();
    const [evalDate, setEvalDate] = useState<string>(today);
    const [detail, setDetail] = useState<HoldingGradeItem | null>(null);

    const {data, isLoading} = useQuery<AdminHoldingGradeRes>({
        queryKey: ['admin-paper-holding-grade', evalDate],
        queryFn: async () => requireOk(
            await fetchPaperHoldingGrade(evalDate || undefined),
            '보유 평가 조회',
        ),
        refetchOnWindowFocus: false,
    });

    const effectiveEvalDate = data?.evalDate ?? "";
    const displayEvalDate = evalDate || effectiveEvalDate;

    const items = data?.items ?? [];

    const columns: GridColDef<HoldingGradeItem & {id: number}>[] = [
        {field: 'stkCd', headerName: '종목코드', width: 100},
        {field: 'stkNm', headerName: '종목명', width: 150},
        {field: 'originSide', headerName: '수급 방향', width: 100, align: 'center', headerAlign: 'center',
            renderCell: (p) => {
                const v = p.value as string | null;
                if (!v) return <Typography variant="body2" color="text.disabled">방향없음</Typography>;
                const buy = v === 'BUY';
                return (
                    <Typography variant="body2" sx={{color: buy ? 'error.main' : 'info.main', fontWeight: 600}}>
                        {buy ? '매수 후보' : '매도 후보'}
                    </Typography>
                );
            }},
        {field: 'preAdjustmentType', headerName: '수급 등급', width: 110, align: 'center', headerAlign: 'center',
            renderCell: (p) => {
                const v = p.value as string | null;
                if (!v) return <Typography variant="body2" color="text.disabled">-</Typography>;
                return renderGradeChip(v, undefined, 'outlined');
            }},
        {field: 'type', headerName: '최종 등급', width: 110, align: 'center', headerAlign: 'center',
            renderCell: (p) => renderGradeChip(p.value as string)},
        {field: 'targetWeightRatio', headerName: '목표비중', width: 90, align: 'right', headerAlign: 'right',
            renderCell: (p) => (
                <Typography variant="body2">
                    {fmtTargetWeight(p.value as number | null, p.row.type)}
                </Typography>
            )},
        {field: 'marketType', headerName: '시장', width: 80, align: 'center', headerAlign: 'center',
            renderCell: (p) => <Typography variant="body2">{(p.value as string | null) ?? '-'}</Typography>},
        {field: 'evalReason', headerName: '평가 사유', flex: 1, minWidth: 420, sortable: false,
            valueGetter: (_v, row) => buildEvalReason(row),
            renderCell: (p) => (
                <Tooltip title={p.value as string} arrow>
                    <Typography
                        variant="caption"
                        sx={{
                            color: 'text.secondary', lineHeight: 1.4, width: '100%',
                            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
                            overflow: 'hidden', whiteSpace: 'normal',
                        }}
                    >
                        {p.value as string}
                    </Typography>
                </Tooltip>
            )},
    ];

    const rows = items.map((x, i) => ({id: i + 1, ...x}));

    const gradeCounts = useMemo(() => {
        const c: Record<string, number> = {};
        for (const it of items) c[it.type] = (c[it.type] ?? 0) + 1;
        return c;
    }, [items]);

    return (
        <Box>
            <Stack direction="row" spacing={1} sx={{mb: 2}} alignItems="center">
                <TextField
                    type="date"
                    size="small"
                    label="평가일자"
                    value={displayEvalDate}
                    onChange={(e) => setEvalDate(e.target.value)}
                    slotProps={{inputLabel: {shrink: true}}}
                    sx={{minWidth: 180}}
                />
                <Typography variant="caption" color="text.secondary">
                    ※ 22:10 보유종목 평가 결과 — 다음 거래일 09:00 매매 결정용
                </Typography>
            </Stack>

            <Card variant="outlined" sx={{mb: 2}}>
                <CardContent>
                    <Stack direction="row" spacing={3} sx={{alignItems: 'center', flexWrap: 'wrap'}}>
                        <Box>
                            <Typography variant="caption" color="text.secondary">평가일자</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600}}>
                                {isLoading ? <Skeleton width={100}/> : (effectiveEvalDate || '-')}
                            </Typography>
                        </Box>
                        <Box>
                            <Typography variant="caption" color="text.secondary">평가 종목 수</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600}}>
                                {isLoading ? <Skeleton width={60}/> : `${items.length}건`}
                            </Typography>
                        </Box>
                        <Divider orientation="vertical" flexItem/>
                        {(['STRONG_BUY', 'BUY', 'HOLD', 'SELL', 'STRONG_SELL'] as GradeType[]).map(g => (
                            <Box key={g}>
                                <Typography variant="caption" color="text.secondary">{gradeKr(g)}</Typography>
                                <Box>{renderGradeChip(g, gradeCounts[g] ?? 0)}</Box>
                            </Box>
                        ))}
                    </Stack>
                </CardContent>
            </Card>

            <DataGrid
                autoHeight
                rows={rows}
                columns={columns}
                density="compact"
                disableRowSelectionOnClick
                onRowClick={(p) => setDetail(p.row as HoldingGradeItem)}
                loading={isLoading}
                pageSizeOptions={[20, 50, 100]}
                initialState={{pagination: {paginationModel: {pageSize: 20}}}}
                slotProps={{
                    loadingOverlay: {variant: 'skeleton', noRowsVariant: 'skeleton'},
                }}
                localeText={{noRowsLabel: '해당 평가일자의 보유 평가 결과가 없습니다.'}}
                sx={{
                    '& .MuiDataGrid-row': {cursor: 'pointer'},
                    '& .MuiDataGrid-cell': {display: 'flex', alignItems: 'center'},
                }}
            />

            <HoldingGradeDetailDialog item={detail} onClose={() => setDetail(null)}/>
        </Box>
    );
}

function fmtWeightPct(v: number): string {
    const pct = v * 100;
    return `${Number.isInteger(pct) ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

function fmtTargetWeight(v: number | null, type: string): string {
    if (v != null) return fmtWeightPct(v);
    // 중립은 트랜치 계산에서 매수/매도 어느 쪽도 타지 않아 목표비중을 읽지 않는다 → 값 없음으로 표기.
    if (type === 'HOLD') return '-';
    const sellSide = type === 'SELL' || type === 'STRONG_SELL' || type === 'HARD_SELL';
    return sellSide ? '0%' : '기본';
}

function renderGradeChip(type: string, count?: number, variant?: 'filled' | 'outlined') {
    const color: 'error' | 'default' | 'info' = (() => {
        switch (type) {
            case 'STRONG_BUY':
            case 'BUY':
                return 'error';
            case 'SELL':
            case 'STRONG_SELL':
                return 'info';
            default:
                return 'default';
        }
    })();
    const label = count != null ? `${count}건` : gradeKr(type);
    // variant 미지정 시 기존 동작 유지 (0건 요약만 outlined). 수급 등급은 중간 단계라 outlined 로 약하게.
    const v = variant ?? (count != null && count === 0 ? 'outlined' : 'filled');
    return <Chip size="small" color={color} label={label} variant={v}/>;
}

const TRIGGER_KR: Record<string, {label: string; color: 'error' | 'info' | 'default'}> = {
    PROMOTE: {label: '격상', color: 'error'},
    DEMOTE: {label: '격하', color: 'info'},
    NONE: {label: '중립', color: 'default'},
};

function TriggerChip({label, v}: {label: string; v: string | null}) {
    const t = v ? TRIGGER_KR[v] : null;
    return (
        <Box sx={{textAlign: 'center', minWidth: 72}}>
            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
            {t
                ? <Chip size="small" label={t.label} color={t.color} variant="outlined"/>
                : <Typography variant="body2" color="text.disabled">-</Typography>}
        </Box>
    );
}

function GField({label, value}: {label: string; value: ReactNode}) {
    return (
        <Box>
            <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
            <Typography variant="body2" sx={{fontWeight: 600}}>{value}</Typography>
        </Box>
    );
}

function HoldingGradeDetailDialog({item, onClose}: {item: HoldingGradeItem | null; onClose: () => void}) {
    if (!item) return null;

    const reasonKR: Record<string, string> = {
        HARD_SELL: '하드스톱(즉시전량)', BLOCK_FREEZE: '외인강반대(동결)',
        BLOCK_PARTIAL: '외인중간반대(부분)', MODULE_HALF: '모듈승급(반비중)', CONFLICT: '양방향 충돌',
        HIGH52W_BLOCK: '52주 −20% 차단(동결)',
    };
    const reasonLabel = item.evaluationReason
        ? item.evaluationReason.split('|').map((t) => reasonKR[t] ?? t).join(' · ')
        : '-';
    const changeSource = gradeChangeSource(item);
    const changeLabel: Record<Exclude<GradeChangeSource, 'NONE'>, string> = {
        GATE: '수급 게이트가 등급 강제(모듈 미적용)',
        GATE_CLAMP: '게이트 범위 제한 + 모듈 보정',
        MODULE: '모듈이 등급 변경',
    };
    const num = (v: number | null, d = 2) => (v != null ? v.toFixed(d) : '-');

    return (
        <Dialog open={!!item} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{display: 'flex', alignItems: 'center', gap: 1}}>
                <span>{item.stkNm}</span>
                <Typography component="span" variant="caption" color="text.secondary">{item.stkCd}</Typography>
                {item.marketType && <Chip size="small" label={item.marketType} variant="outlined"/>}
                {item.originSide && (
                    <Chip size="small" variant="outlined"
                          color={item.originSide === 'BUY' ? 'error' : 'info'}
                          label={`원방향 ${item.originSide}`}/>
                )}
                <Box sx={{flex: 1}}/>
                <IconButton size="small" onClick={onClose}><CloseIcon fontSize="small"/></IconButton>
            </DialogTitle>
            <DialogContent dividers>
                <Typography variant="overline" color="text.secondary">등급 결정</Typography>
                <Stack direction="row" spacing={1.5} alignItems="center" sx={{mt: 0.5}}>
                    <Box sx={{textAlign: 'center'}}>
                        <Typography variant="caption" color="text.secondary" display="block">백본(수급)</Typography>
                        {renderGradeChip(item.preAdjustmentType ?? '-')}
                    </Box>
                    <Typography variant="h6" color="text.disabled">→</Typography>
                    <Box sx={{textAlign: 'center'}}>
                        <Typography variant="caption" color="text.secondary" display="block">
                            {item.high52wBlockedType ? '보정 후' : '최종(보정 후)'}
                        </Typography>
                        {renderGradeChip(preBlockGrade(item))}
                    </Box>
                    {item.high52wBlockedType && (
                        <>
                            <Typography variant="h6" color="text.disabled">→</Typography>
                            <Box sx={{textAlign: 'center'}}>
                                <Typography variant="caption" color="text.secondary" display="block">최종(52주 차단)</Typography>
                                {renderGradeChip(item.type)}
                            </Box>
                        </>
                    )}
                    {changeSource !== 'NONE' && (
                        <Chip size="small" color="warning" variant="outlined" label={changeLabel[changeSource]}/>
                    )}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{display: 'block', mt: 1}}>
                    ※ 모의투자(매매) 경로 — 매크로 미적용 · HOLD 비흡수(모듈이 HOLD를 격상/격하 가능)
                </Typography>

                <Typography variant="overline" color="text.secondary" sx={{display: 'block', mt: 2}}>수급 (백본 근거)</Typography>
                <Box sx={{p: 1, borderRadius: 1, bgcolor: 'action.hover', mt: 0.5, mb: 1}}>
                    <Typography variant="body2">
                        {item.backboneReason || '- (백본 HOLD: 수급 방향 신호 없음 → 모듈이 등급 결정)'}
                    </Typography>
                </Box>
                <Box sx={{display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.5}}>
                    <GField label="연기금 K (STRONG≥3.0)" value={num(item.penfndK)}/>
                    <GField label="B′ 추세명확 (≥0.7)" value={num(item.priorTrendRatio)}/>
                    <GField label="외인 시총비중 (STRONG≥0.1%)"
                            value={item.frgnrMcapRatio != null ? `${(item.frgnrMcapRatio * 100).toFixed(3)}%` : '-'}/>
                    <GField label="외인 반대K (강반대≥3.0)" value={num(item.frgnrOppositeK)}/>
                    <GField label="외인 동조K" value={num(item.frgnrSameDirK)}/>
                    <GField label="옵션B (외인 동조)"
                            value={item.foreignerAligned == null ? '-' : (item.foreignerAligned ? 'Y' : 'N')}/>
                </Box>

                <Typography variant="overline" color="text.secondary" sx={{display: 'block', mt: 2}}>
                    후행 모듈 트리거 (격상/격하 신호)
                </Typography>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{mt: 0.5}}>
                    <TriggerChip label="변동성(PV)" v={item.pvTrigger}/>
                    <TriggerChip label={item.maCrossAge != null ? `이동평균(MA·교차 ${item.maCrossAge}일)` : '이동평균(MA·교차 없음)'} v={item.maTrigger}/>
                    <TriggerChip label="거래량(VP)" v={item.vpTrigger}/>
                    <TriggerChip label="RSI" v={item.rsiTrigger}/>
                    <TriggerChip label="52주 위치" v={item.hl52wTrigger}/>
                    <TriggerChip label="신고저 돌파" v={item.breakoutTrigger}/>
                </Stack>

                <Box sx={{display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1.5, mt: 2}}>
                    <GField label="평가 사유(티어)" value={reasonLabel}/>
                    <GField label="목표비중"
                            value={fmtTargetWeight(item.targetWeightRatio, item.type)}/>
                    <GField label="52주 고점 대비 (차단 < −20%)" value={fmtDistHigh(item.distFromHigh52w)}/>
                </Box>
            </DialogContent>
        </Dialog>
    );
}

function ReportSection() {
    const {data, isLoading, isError, lastUpdated, pollError} = usePollingQuery<PaperTradeReportRes>(
        ['admin-paper-report'],
        async (config) => fetchPaperReport(config),
        {intervalMs: 60_000, refetchOnWindowFocus: false},
    );

    if (isError) return <Paper sx={{p: 2, bgcolor: 'error.light'}}>성과 리포트 조회 실패</Paper>;

    // 키움 모의계좌 조회 실패 — 시드값으로 대체하지 않고 실패를 그대로 표시한다
    const navFailed = !!data && data.currentNav == null;

    return (
        <Stack spacing={2}>
            <Box sx={{display: 'flex', justifyContent: 'flex-end'}}>
                {!isLoading && <FreshnessIndicator lastUpdated={lastUpdated} error={pollError}/>}
            </Box>
            {navFailed && (
                <Alert severity="error">
                    현재 NAV 조회 실패 — 키움 모의계좌 응답 오류입니다. 총수익률을 계산할 수 없습니다. (벤치마크 지표는 정상)
                </Alert>
            )}
            <Card variant="outlined">
                <CardContent>
                    <Stack direction="row" spacing={3} sx={{alignItems: 'center', flexWrap: 'wrap'}}>
                        <Item label="시작일" value={data?.startDate ?? '미시작'} loading={isLoading}/>
                        <Item label="시작 NAV" value={data ? fmtLong(data.startNav) : null} loading={isLoading}/>
                        <Item label="현재 NAV"
                              value={navFailed ? <FailValue/> : (data ? fmtLong(data.currentNav) : null)}
                              bold loading={isLoading}/>
                        <Item label="총수익률"
                              value={navFailed ? <FailValue/> : (data ? <PctValue value={data.totalReturnPct}/> : null)}
                              loading={isLoading}/>
                        <Divider orientation="vertical" flexItem/>
                        <Item label="KOSPI %" value={data ? <PctValue value={data.kospiReturnPct}/> : null} loading={isLoading}/>
                        <Item label="KOSDAQ %" value={data ? <PctValue value={data.kosdaqReturnPct}/> : null} loading={isLoading}/>
                        <Item label="블렌디드 벤치마크 %" value={data ? <PctValue value={data.blendedBenchmarkPct}/> : null} loading={isLoading}/>
                    </Stack>
                </CardContent>
            </Card>
        </Stack>
    );
}

function Item({label, value, bold, loading}: {label: string; value: React.ReactNode; bold?: boolean; loading?: boolean}) {
    return (
        <Box sx={{minWidth: 110}}>
            <Typography variant="caption" color="text.secondary">{label}</Typography>
            <Typography variant={bold ? 'h6' : 'body1'} sx={{fontWeight: bold ? 700 : 500}}>
                {loading ? <Skeleton width={bold ? 120 : 90}/> : value}
            </Typography>
        </Box>
    );
}

function fmtLong(v: number | null): string {
    if (v == null) return '-';
    return v.toLocaleString();
}

function FailValue() {
    return (
        <Typography component="span" sx={{color: 'error.main', fontWeight: 700}}>
            조회 실패
        </Typography>
    );
}

function PctValue({value}: {value: number | null}) {
    if (value == null) return <>-</>;
    const color = value > 0 ? 'error.main' : value < 0 ? 'info.main' : 'text.primary';
    const sign = value > 0 ? '+' : '';
    return (
        <Typography component="span" sx={{color, fontWeight: 600}}>
            {sign}{value.toFixed(2)}%
        </Typography>
    );
}
