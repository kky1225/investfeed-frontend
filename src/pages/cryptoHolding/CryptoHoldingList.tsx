import React, {createContext, useCallback, useContext, useMemo, useState} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {requireOk} from "../../lib/apiResponse.ts";
import {useOpenCryptoDetail} from "../../hooks/useOpenCryptoDetail.ts";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Collapse from "@mui/material/Collapse";
import CircularProgress from "@mui/material/CircularProgress";
import {DataGrid, GridColDef, GridRow, GridRowProps} from "@mui/x-data-grid";
import PieChartRoundedIcon from "@mui/icons-material/PieChartRounded";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import SaveIcon from "@mui/icons-material/Save";
import {DndContext, DragEndEvent, PointerSensor, TouchSensor, useSensor, useSensors} from "@dnd-kit/core";
import {arrayMove, SortableContext, useSortable, verticalListSortingStrategy} from "@dnd-kit/sortable";
import {CSS} from "@dnd-kit/utilities";
import CustomPieChart from "../../components/CustomPieChart.tsx";
import type {HoldingReorderReq} from "../../type/BrokerType.ts";
import {HoldingStock, CryptoHoldingListData} from "../../type/HoldingType.ts";
import {fetchCryptoHoldingList, reorderCryptoApiHoldings} from "../../api/cryptoHolding/CryptoHoldingApi.ts";
import {formatCoinPrice, renderCoinName, renderCoinRate, renderTradeColor} from "../../components/CustomRender.tsx";
import {coinQuoteNote} from "../../lib/coinQuoteNote.ts";
import EstimateSwitch from "./EstimateSwitch.tsx";
import BlindText from "../../components/BlindText.tsx";
import HoldingSummaryCard from "../holding/HoldingSummaryCard.tsx";
import {useCryptoHoldingStream} from "./useCryptoHoldingStream.ts";
import type {CryptoHoldingBuffer} from "../../type/CryptoType.ts";
import {fetchCryptoHoldingStream} from "../../api/cryptoHolding/CryptoHoldingApi.ts";
import {useBlindMode} from "../../context/BlindModeContext.tsx";

// ─── DataGrid 행 드래그 (Context 패턴) ───────────────────────────────────────

type DragListeners = ReturnType<typeof useSortable>["listeners"];
type DragAttributes = ReturnType<typeof useSortable>["attributes"];

interface RowDragContextValue {
    listeners: DragListeners;
    attributes: DragAttributes;
}

const RowDragContext = createContext<RowDragContextValue>({
    listeners: undefined,
    attributes: {} as DragAttributes,
});

const DragHandleCell = () => {
    const {listeners, attributes} = useContext(RowDragContext);
    return (
        <Box
            {...listeners}
            {...attributes}
            onClick={(e) => e.stopPropagation()}
            sx={{
                display: "flex",
                alignItems: "center",
                cursor: "grab",
                color: "text.disabled",
                height: "100%",
                px: 0.5,
                "&:active": {cursor: "grabbing"},
            }}
        >
            <DragIndicatorIcon sx={{fontSize: 16}}/>
        </Box>
    );
};

const DraggableRow = React.forwardRef<HTMLDivElement, GridRowProps>((props, _ref) => {
    const {attributes, listeners, setNodeRef, transform, transition, isDragging} = useSortable({
        id: props.rowId as number,
    });

    return (
        <RowDragContext.Provider value={{listeners, attributes}}>
            <GridRow
                ref={setNodeRef}
                {...props}
                style={{
                    ...props.style,
                    transform: CSS.Transform.toString(transform),
                    transition,
                    opacity: isDragging ? 0.5 : 1,
                    zIndex: isDragging ? 1 : undefined,
                    position: isDragging ? "relative" : undefined,
                }}
            />
        </RowDragContext.Provider>
    );
});

// ─── CryptoHoldingList ──────────────────────────────────────────────────────

const calcDailyPl = (stocks: HoldingStock[]) =>
    stocks.reduce((sum, s) => {
        if (Number(s.predClosePric) <= 0) return sum;
        return sum + (Number(s.curPrc) - Number(s.predClosePric)) * Number(s.rmndQty);
    }, 0);

const CryptoHoldingList = () => {
    const openCryptoDetail = useOpenCryptoDetail();
    const [showChart, setShowChart] = useState(false);
    const {isBlind} = useBlindMode();

    const [showList, setShowList] = useState(!isBlind);
    const [prevIsBlind, setPrevIsBlind] = useState(isBlind);
    if (isBlind !== prevIsBlind) {
        setPrevIsBlind(isBlind);
        setShowList(!isBlind);
    }

    const [orderOverride, setOrderOverride] = useState<number[] | null>(null);
    const [orderDirty, setOrderDirty] = useState(false);

    const [liveOverlay, setLiveOverlay] = useState<Map<string, CryptoHoldingBuffer>>(new Map());

    const sensors = useSensors(
        useSensor(PointerSensor, {activationConstraint: {distance: 5}}),
        useSensor(TouchSensor, {activationConstraint: {delay: 200, tolerance: 5}})
    );

    const {data: holdingData, isLoading: loading} = useQuery<CryptoHoldingListData>({
        queryKey: ['cryptoHoldingList'],
        queryFn: async ({signal}) => requireOk<CryptoHoldingListData>(await fetchCryptoHoldingList({signal, skipGlobalError: true}), null),
        refetchOnWindowFocus: false,
    });

    const fetchedHoldings: HoldingStock[] = holdingData?.holdingList ?? [];

    const holdings = useMemo<HoldingStock[]>(() => {
        let ordered = fetchedHoldings;
        if (orderOverride) {
            const byId = new Map(fetchedHoldings.map(h => [h.id, h]));
            const sorted: HoldingStock[] = [];
            const seen = new Set<number>();
            for (const id of orderOverride) {
                const h = byId.get(id);
                if (h) {
                    sorted.push(h);
                    seen.add(id);
                }
            }
            fetchedHoldings.forEach(h => { if (!seen.has(h.id)) sorted.push(h); });
            ordered = sorted;
        }

        return ordered.map(stock => {
            const buffer = liveOverlay.get(stock.stkCd);
            if (!buffer || stock.noQuote) return stock;

            const curPrc = buffer.curPrc ?? stock.curPrc;
            const evltAmt = String(Math.round(Number(curPrc) * Number(stock.rmndQty)));
            // BTC·USDT 로 산 코인은 원화 원금이 없다. 수익률은 매입 화폐 기준이라 받은 값을 그대로 둔다
            if (stock.purCurrency) return {...stock, curPrc, evltAmt};
            const evltvPrft = String(Number(evltAmt) - Number(stock.purAmt));
            const prftRtVal = Number(stock.purAmt) !== 0
                ? Number(evltvPrft) / Number(stock.purAmt) * 100 : 0;
            const prftRt = prftRtVal > 0 ? `+${prftRtVal.toFixed(2)}` : prftRtVal.toFixed(2);

            return {...stock, curPrc, evltAmt, evltvPrft, prftRt};
        });
    }, [fetchedHoldings, orderOverride, liveOverlay]);

    const quotedHoldings = useMemo(() => holdings.filter(h => !h.noQuote), [holdings]);
    const totPurAmt = holdingData?.totPurAmt ?? "0";
    const balance = holdingData?.balance ?? "0";
    const totEvltAmt = useMemo(() => String(holdings.reduce((sum, s) => sum + Number(s.evltAmt), 0)), [holdings]);
    // BTC·USDT 로 산 코인은 평가금액에만 있고 원금이 없어, 평가금액 합계에서 빼지 않고 손익만 더한다
    const totEvltPl = useMemo(() => String(quotedHoldings.reduce((sum, s) => s.purCurrency ? sum : sum + Number(s.evltvPrft), 0)), [quotedHoldings]);
    const totPrftRt = useMemo(() => {
        const pur = Number(totPurAmt);
        return pur !== 0 ? (Number(totEvltPl) / pur * 100).toFixed(2) : "0";
    }, [totEvltPl, totPurAmt]);
    const dailyPl = useMemo(() => String(Math.round(calcDailyPl(holdings))), [holdings]);

    // 원화 마켓에 없는 코인은 실시간 시세가 없어 뺀다
    const markets = useMemo(() => fetchedHoldings.filter(s => !s.noQuote && !s.estimated).map(s => s.stkCd), [fetchedHoldings]);
    const stableMarkets = useMemo(() => markets, [markets.join(',')]);

    const handleStreamUpdate = useCallback((bufferMap: Map<string, CryptoHoldingBuffer>) => {
        setLiveOverlay(prev => {
            const next = new Map(prev);
            bufferMap.forEach((v, k) => next.set(k, {...next.get(k), ...v}));
            return next;
        });
    }, []);

    useCryptoHoldingStream(stableMarkets, handleStreamUpdate, fetchCryptoHoldingStream);

    const handleDragEnd = (event: DragEndEvent) => {
        const {active, over} = event;
        if (!over || active.id === over.id) return;
        const oldIndex = holdings.findIndex(h => h.id === active.id);
        const newIndex = holdings.findIndex(h => h.id === over.id);
        const newOrder = arrayMove(holdings.map(h => h.id), oldIndex, newIndex);
        setOrderOverride(newOrder);
        setOrderDirty(true);
    };

    const queryClient = useQueryClient();
    const reorderMutation = useMutation({
        mutationFn: async (req: HoldingReorderReq) => {
            requireOk(await reorderCryptoApiHoldings(req), '보유코인 순서 변경');
        },
        onSuccess: () => {
            setOrderDirty(false);
            queryClient.invalidateQueries({queryKey: ['cryptoHoldingList']});
        },
        onError: (err) => console.error(err),
    });

    const handleSaveOrder = () => {
        const req: HoldingReorderReq = {orderedIds: holdings.map(h => h.id)};
        reorderMutation.mutate(req);
    };

    const columns: GridColDef[] = [
        {
            field: '__drag__', headerName: '', width: 40, sortable: false, disableColumnMenu: true,
            renderCell: () => <DragHandleCell/>,
        },
        {field: 'stkNm', headerName: '코인명', flex: 1.5, minWidth: holdings.some(h => h.estimated) ? 260 : 150, renderCell: (params) => renderCoinName(params.value, params.row.estimated, params.row.tradedAt)},
        {field: 'prftRt', headerName: '수익률', flex: 0.8, minWidth: holdings.some(h => h.purCurrency) ? 160 : 100, renderCell: (params) => renderCoinRate(params.value, params.row.purCurrency)},
        {field: 'curPrc', headerName: '현재가', flex: 1, minWidth: 100, renderCell: (params) => params.row.noQuote ? '-' : <BlindText>{formatCoinPrice(Number(params.value))}</BlindText>},
        {field: 'rmndQty', headerName: '보유수량', flex: 0.8, minWidth: 80, renderCell: (params) => <BlindText>{params.value}</BlindText>},
        {field: 'purPric', headerName: '매입가', flex: 1, minWidth: 100, valueFormatter: (value: string, row) => row.purCurrency ? '-' : formatCoinPrice(Number(value))},
        {field: 'evltAmt', headerName: '평가금액', flex: 1, minWidth: 120, renderCell: (params) => params.row.noQuote ? '-' : <BlindText>{Number(params.value).toLocaleString()}</BlindText>},
        {field: 'evltvPrft', headerName: '평가손익', flex: 1, minWidth: 120, renderCell: (params) => params.row.noQuote || params.row.purCurrency ? '-' : <BlindText>{renderTradeColor(Number(params.value))}</BlindText>},
        {field: 'purAmt', headerName: '매입금액', flex: 1, minWidth: 120, renderCell: (params) => params.row.purCurrency ? '-' : <BlindText>{Number(params.value).toLocaleString()}</BlindText>},
        {field: 'possRt', headerName: '비중', flex: 0.6, minWidth: 80, valueFormatter: (value: string, row) => row.noQuote ? '-' : `${value}%`},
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
        noQuote: stock.noQuote,
        noMarket: stock.noMarket,
        estimated: stock.estimated,
        tradedAt: stock.tradedAt,
        purCurrency: stock.purCurrency,
    }));

    return (
        <Box sx={{width: '100%', maxWidth: {sm: '100%', md: 'var(--page-max-width)'}}}>
            <HoldingSummaryCard
                totPurAmt={totPurAmt}
                totEvltAmt={totEvltAmt}
                totEvltPl={totEvltPl}
                totPrftRt={totPrftRt}
                balance={balance}
                dailyPl={dailyPl}
                loading={loading}
                coinNote={coinQuoteNote(holdings)}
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
                {orderDirty && (
                    <Button
                        variant="contained"
                        size="small"
                        startIcon={reorderMutation.isPending ? <CircularProgress size={12} color="inherit"/> : <SaveIcon/>}
                        onClick={handleSaveOrder}
                        disabled={reorderMutation.isPending}
                    >
                        순서 저장
                    </Button>
                )}
            </Box>

            <Collapse in={showChart}>
                <Box sx={{mb: 3}}>
                    <CustomPieChart holdings={quotedHoldings} totalEvltAmt={totEvltAmt}/>
                </Box>
            </Collapse>

            <Box sx={{display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 1, mb: 1}}>
                {holdingData?.estimateEnabled != null && <EstimateSwitch enabled={holdingData.estimateEnabled}/>}
                <Button
                    size="small"
                    endIcon={showList ? <KeyboardArrowUpIcon/> : <KeyboardArrowDownIcon/>}
                    onClick={() => setShowList(!showList)}
                >
                    {showList ? '종목 접기' : '종목 펼치기'}
                </Button>
            </Box>

            <Collapse in={showList}>
            <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
                <SortableContext items={holdings.map(h => h.id)} strategy={verticalListSortingStrategy}>
                    <DataGrid
                        rows={rows}
                        columns={columns}
                        onCellClick={(params) => {
                            if (params.field !== '__drag__') {
                                openCryptoDetail(params.row.stkCd, params.row.noMarket);
                            }
                        }}
                        getRowClassName={(params) =>
                            params.indexRelativeToCurrentPage % 2 === 0 ? 'even' : 'odd'
                        }
                        initialState={{
                            pagination: {paginationModel: {pageSize: 20}},
                        }}
                        pageSizeOptions={[10, 20, 50, 100]}
                        disableColumnResize
                        density="compact"
                        loading={loading}
                        slots={{row: DraggableRow}}
                        slotProps={{
                            loadingOverlay: {
                                variant: 'skeleton',
                                noRowsVariant: 'skeleton',
                            },
                        }}
                        localeText={{noRowsLabel: '데이터가 없습니다.'}}
                        sx={{
                            "& .MuiDataGrid-cell[data-field='__drag__']": {padding: 0},
                        }}
                    />
                </SortableContext>
            </DndContext>
            </Collapse>
        </Box>
    );
};

export default CryptoHoldingList;
