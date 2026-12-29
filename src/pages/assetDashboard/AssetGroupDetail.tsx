import {useCallback, useMemo, useState} from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Collapse from "@mui/material/Collapse";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import {DataGrid, GridColDef} from "@mui/x-data-grid";
import {formatCoinPrice, renderCoinName, renderCoinRate, renderTradeColor} from "../../components/CustomRender.tsx";
import {coinQuoteNote} from "../../lib/coinQuoteNote.ts";
import CustomPieChart from "../../components/CustomPieChart.tsx";
import BlindText from "../../components/BlindText.tsx";
import {useBlindMode} from "../../context/BlindModeContext.tsx";
import type {AssetGroupSummary, UnifiedHoldingItem} from "../../type/AssetDashboardType.ts";
import type {HoldingBuffer, HoldingStock} from "../../type/HoldingType.ts";
import type {CryptoHoldingBuffer} from "../../type/CryptoType.ts";
import {useHoldingStream} from "../holding/useHoldingStream.ts";
import {useCryptoHoldingStream} from "../cryptoHolding/useCryptoHoldingStream.ts";
import {fetchAssetStockStream, fetchAssetCryptoStream} from "../../api/asset/AssetDashboardApi.ts";

interface AssetGroupDetailProps {
    group: 'stock' | 'crypto';
    summary: AssetGroupSummary;
}

const toHoldingStock = (item: UnifiedHoldingItem): HoldingStock => ({
    id: 0,
    stkCd: item.stkCd,
    stkNm: item.stkNm,
    curPrc: item.curPrc,
    purPric: "0",
    purAmt: String(item.purAmt),
    evltAmt: String(item.evltAmt),
    evltvPrft: String(item.evltPl),
    prftRt: item.prftRt,
    rmndQty: "0",
    possRt: item.possRt,
    predClosePric: "0",
    noQuote: item.noQuote,
});

export default function AssetGroupDetail({group, summary}: AssetGroupDetailProps) {
    const title = group === 'stock' ? '주식' : '코인';
    const [holdings, setHoldings] = useState<UnifiedHoldingItem[]>(summary.holdings);
    const [groupSummary, setGroupSummary] = useState(summary);
    // 코인은 새로 조회한 값이 오면 맞춘다. 추산 코인은 실시간 시세가 없어 조회한 값으로만 바뀐다
    // 주식은 조회와 실시간의 기준 거래소가 달라(KRX/통합) 실시간 가격을 되돌리지 않게 그대로 둔다
    const [prevSummary, setPrevSummary] = useState(summary);
    if (group === 'crypto' && summary !== prevSummary) {
        setPrevSummary(summary);
        setHoldings(summary.holdings);
        setGroupSummary(summary);
    }
    const {isBlind} = useBlindMode();
    const [showList, setShowList] = useState(!isBlind);
    const [prevIsBlind, setPrevIsBlind] = useState(isBlind);
    if (isBlind !== prevIsBlind) {
        setPrevIsBlind(isBlind);
        setShowList(!isBlind);
    }

    // 원화 마켓에 없는 코인은 실시간 시세가 없어 뺀다
    const codeKey = holdings.filter(h => !h.noQuote && !h.estimated).map(h => h.stkCd).join(',');
    const codes = useMemo(() => codeKey ? codeKey.split(',') : [], [codeKey]);

    const updateHoldings = useCallback((curPrcMap: Map<string, string>) => {
        setHoldings(prev => {
            const changed = prev.some(item => {
                const newCurPrc = curPrcMap.get(item.stkCd);
                return newCurPrc !== undefined && newCurPrc !== item.curPrc;
            });
            if (!changed) return prev;

            const updated = prev.map(item => {
                const newCurPrc = curPrcMap.get(item.stkCd);
                if (!newCurPrc || item.noQuote) return item;

                const curPrc = newCurPrc;
                // 수량 = 평가금액 / 현재가 (원래 수량 역산)
                const prevQty = item.evltAmt / (Number(item.curPrc) || 1);
                const evltAmt = Math.round(Number(curPrc) * prevQty);
                // BTC·USDT 로 산 코인은 원화 원금이 없다. 수익률은 매입 화폐 기준이라 받은 값을 그대로 둔다
                if (item.purCurrency) return {...item, curPrc, evltAmt};
                const evltPl = evltAmt - item.purAmt;
                const prftRt = item.purAmt > 0 ? (evltPl / item.purAmt * 100) : 0;

                return {...item, curPrc, evltAmt, evltPl, prftRt: prftRt.toFixed(2)};
            });

            // 비중 재계산
            const totalEvlt = updated.reduce((sum, h) => sum + h.evltAmt, 0);
            const withPossRt = updated.map(h => ({
                ...h,
                possRt: totalEvlt > 0 ? (h.evltAmt / totalEvlt * 100).toFixed(2) : "0",
            }));

            // 요약 업데이트
            const plHoldings = withPossRt.filter(h => !h.noQuote && !h.purCurrency);
            const totalPur = plHoldings.reduce((sum, h) => sum + h.purAmt, 0);
            const totalPl = plHoldings.reduce((sum, h) => sum + h.evltAmt, 0) - totalPur;
            const totalPrftRt = totalPur > 0 ? (totalPl / totalPur * 100).toFixed(2) : "0";
            setGroupSummary(prev => ({
                ...prev,
                evltAmt: totalEvlt,
                evltPl: totalPl,
                prftRt: totalPrftRt,
            }));

            return withPossRt;
        });
    }, []);

    // 주식 스트림 핸들러
    const handleStockStreamUpdate = useCallback((bufferMap: Map<string, HoldingBuffer>) => {
        const curPrcMap = new Map<string, string>();
        bufferMap.forEach((buffer, stkCd) => {
            if (buffer.curPrc) curPrcMap.set(stkCd, buffer.curPrc);
        });
        if (curPrcMap.size > 0) updateHoldings(curPrcMap);
    }, [updateHoldings]);

    // 코인 스트림 핸들러
    const handleCryptoStreamUpdate = useCallback((bufferMap: Map<string, CryptoHoldingBuffer>) => {
        const curPrcMap = new Map<string, string>();
        bufferMap.forEach((buffer, market) => {
            if (buffer.curPrc) curPrcMap.set(market, buffer.curPrc);
        });
        if (curPrcMap.size > 0) updateHoldings(curPrcMap);
    }, [updateHoldings]);

    // 조건부 훅 호출은 불가하므로 빈 배열로 비활성화
    const stockCodes = group === 'stock' ? codes : [];
    const cryptoCodes = group === 'crypto' ? codes : [];

    useHoldingStream(stockCodes, handleStockStreamUpdate, fetchAssetStockStream);
    useCryptoHoldingStream(cryptoCodes, handleCryptoStreamUpdate, fetchAssetCryptoStream);

    const profitColor = groupSummary.evltPl > 0 ? 'error.main' : groupSummary.evltPl < 0 ? 'info.main' : 'text.primary';
    const holdingStocks = holdings.filter(h => !h.noQuote).map(toHoldingStock);

    const columns: GridColDef[] = [
        {field: 'stkNm', headerName: group === 'stock' ? '종목명' : '코인명', flex: 1.5, minWidth: holdings.some(h => h.estimated) ? 260 : 150, renderCell: (params) => renderCoinName(params.value, params.row.estimated, params.row.tradedAt)},
        {field: 'prftRt', headerName: '수익률', flex: 0.8, minWidth: holdings.some(h => h.purCurrency) ? 160 : 100, renderCell: (params) => renderCoinRate(params.value, params.row.purCurrency)},
        {field: 'curPrc', headerName: '현재가', flex: 1, minWidth: 100, renderCell: (params) => params.row.noQuote ? '-' : <BlindText>{formatCoinPrice(Number(params.value))}</BlindText>},
        {field: 'evltAmt', headerName: '평가금액', flex: 1, minWidth: 120, renderCell: (params) => params.row.noQuote ? '-' : <BlindText>{params.value.toLocaleString()}</BlindText>},
        {field: 'evltPl', headerName: '평가손익', flex: 1, minWidth: 120, renderCell: (params) => params.row.noQuote || params.row.purCurrency ? '-' : <BlindText>{renderTradeColor(params.value)}</BlindText>},
        {field: 'purAmt', headerName: '매입금액', flex: 1, minWidth: 120, renderCell: (params) => params.row.purCurrency ? '-' : <BlindText>{params.value.toLocaleString()}</BlindText>},
        {field: 'possRt', headerName: '비중', flex: 0.6, minWidth: 80, valueFormatter: (value: string, row) => row.noQuote ? '-' : `${value}%`},
        {field: 'brokerName', headerName: group === 'stock' ? '증권사' : '거래소', flex: 0.8, minWidth: 100},
    ];

    const rows = holdings.map((item, index) => ({
        id: index,
        stkCd: item.stkCd,
        stkNm: item.stkNm,
        curPrc: item.curPrc,
        evltAmt: item.evltAmt,
        evltPl: item.evltPl,
        purAmt: item.purAmt,
        prftRt: item.prftRt,
        possRt: item.possRt,
        brokerName: item.brokerName,
        noQuote: item.noQuote,
        estimated: item.estimated,
        tradedAt: item.tradedAt,
        purCurrency: item.purCurrency,
    }));

    return (
        <Collapse in={true}>
            <Card variant="outlined" sx={{mb: 3}}>
                <CardContent>
                    <Typography component="h2" variant="subtitle2" sx={{mb: 2}}>
                        {title} 상세{coinQuoteNote(holdings)}
                    </Typography>

                    <Stack direction="row" spacing={4} divider={<Divider orientation="vertical" flexItem/>} sx={{mb: 3}}>
                        <Box>
                            <Typography variant="body2" sx={{color: 'text.secondary'}}>평가금액</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600}}>
                                <BlindText>{groupSummary.evltAmt.toLocaleString()}원</BlindText>
                            </Typography>
                        </Box>
                        <Box>
                            <Typography variant="body2" sx={{color: 'text.secondary'}}>투자원금</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600}}>
                                <BlindText>{groupSummary.purAmt.toLocaleString()}원</BlindText>
                            </Typography>
                        </Box>
                        <Box>
                            <Typography variant="body2" sx={{color: 'text.secondary'}}>수익</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600, color: profitColor}}>
                                <BlindText>{groupSummary.evltPl > 0 ? '+' : ''}{groupSummary.evltPl.toLocaleString()}원 ({Number(groupSummary.prftRt) > 0 ? '+' : ''}{groupSummary.prftRt}%)</BlindText>
                            </Typography>
                        </Box>
                        <Box>
                            <Typography variant="body2" sx={{color: 'text.secondary'}}>원화</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600}}>
                                <BlindText>{groupSummary.cashKrw.toLocaleString()}원</BlindText>
                            </Typography>
                        </Box>
                        {groupSummary.cashUsd != null && (
                            <Box>
                                <Typography variant="body2" sx={{color: 'text.secondary'}}>달러</Typography>
                                <Typography variant="body1" sx={{fontWeight: 600}}>
                                    <BlindText>{`$${Number(groupSummary.cashUsd).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`}</BlindText>
                                </Typography>
                            </Box>
                        )}
                    </Stack>

                    {holdingStocks.length > 0 && (
                        <Box sx={{mb: 3}}>
                            <CustomPieChart holdings={holdingStocks} totalEvltAmt={String(groupSummary.evltAmt)}/>
                        </Box>
                    )}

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
                            rows={rows}
                            columns={columns}
                            getRowClassName={(params) =>
                                params.indexRelativeToCurrentPage % 2 === 0 ? 'even' : 'odd'
                            }
                            initialState={{
                                pagination: {paginationModel: {pageSize: 20}},
                            }}
                            pageSizeOptions={[10, 20, 50, 100]}
                            disableColumnResize
                            density="compact"
                            slotProps={{
                                loadingOverlay: {
                                    variant: 'skeleton',
                                    noRowsVariant: 'skeleton',
                                },
                            }}
                        />
                    </Collapse>
                </CardContent>
            </Card>
        </Collapse>
    );
}
