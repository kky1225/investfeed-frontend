import {useEffect, useMemo} from "react";
import {useQuery, useQueryClient} from "@tanstack/react-query";
import {usePollingQuery} from "../../lib/pollingQuery.ts";
import {requireOk} from "../../lib/apiResponse.ts";
import {fetchStockInvestorFlows} from "../../api/stock/StockApi.ts";
import type {StockInvestorFlow, StockInvestorFlowRes} from "../../type/StockType.ts";
import type {InvestorFlows} from "../../lib/chart/types.ts";
import {parseChartTime} from "./chartCandles.ts";

/**
 * 받아 둔 과거의 날들. 종목마다 하나를 조회 캐시에 두고 같은 종목의 차트들이 함께 쓴다.
 * 이어 받기를 시작할 때의 최근 페이지도 함께 담는다. 날이 바뀌어 최근 페이지에서 오래된 날이 빠져도
 * 여기에 남아 있어 사이가 비지 않는다
 */
interface OlderState {
    start: string,              // 이어 받기를 시작한 날(그때 최근 페이지의 nextCursor)
    newest: string,             // 담긴 날 중 가장 늦은 날
    flows: StockInvestorFlow[],
    cursor: string | null,      // 다음에 받을 페이지
    done: boolean,              // 더 받을 과거가 없음
    failed: { since: number | null, at: number } | null,    // 마지막 이어 받기가 실패한 때와 그때의 since
}

// 화면을 나갔다 오거나 분봉에 다녀와도, 지표를 껐다 켜도 이만큼은 받아 둔 과거를 다시 받지 않는다
const OLDER_CACHE_MS = 30 * 60_000;
// 이어 받기가 실패하면 since 가 바뀌거나 이만큼 지난 뒤(최근 페이지를 다시 받을 때) 다시 시도한다
const RETRY_DELAY_MS = 60_000;
const latestKey = (code: string) => ['investorFlowsLatest', code];
const olderKey = (code: string) => ['investorFlowsOlder', code];
// 이어 받는 중인 페이지(종목|시작한 날|cursor). 같은 종목을 띄운 차트 여러 개(멀티 화면)가 같은 페이지를 겹쳐 받지 않게 한다
const loadingKeys = new Set<string>();

/**
 * 국내 종목 차트의 수급 지표(외국인·기관 순매수)에 쓸 일별 순매수 금액.
 * - 최근 페이지(오늘부터)는 1분마다 다시 받아 장중 오늘 값을 갱신한다(수급 표와 같은 잠정치).
 * - 그 이전은 since(차트가 받아 둔 첫 캔들이 든 기간의 시작)까지 한 페이지씩 이어 받는다.
 *   과거 캔들을 더 받아 since 가 앞당겨지면 그만큼 더 받고, 서버가 더 줄 과거가 없다고 하면 멈춘다.
 *   받은 과거는 종목별로 캐시에 두고 날이 바뀌어도 이어 쓴다. 오래 지나 최근 페이지와 사이가 벌어졌을 때만 처음부터 다시 받는다.
 * enabled 가 false 면 조회하지 않고 flows 는 null 이다.
 * failed: 조회에 실패했는지. 받아 둔 값은 그대로 둔다.
 */
export const useInvestorFlows = (
    code: string, enabled: boolean, since: number | null,
): { flows: InvestorFlows | null, failed: boolean } => {
    const queryClient = useQueryClient();
    const latest = usePollingQuery<StockInvestorFlowRes>(
        latestKey(code),
        config => fetchStockInvestorFlows(code, null, config),
        {enabled, retry: false},
    );
    const latestPage = enabled ? latest.data ?? null : null;
    const start = latestPage?.nextCursor ?? null;

    // 조회 함수는 쓰지 않고, 아래에서 setQueryData 로만 채우는 저장소
    const {data: stored} = useQuery<OlderState | null>({
        queryKey: olderKey(code),
        queryFn: () => null,
        enabled: false,
        staleTime: Infinity,
        gcTime: OLDER_CACHE_MS,
    });
    // 최근 페이지가 담긴 날들보다 뒤로 밀려 사이가 벌어졌으면 쓰지 않는다. 겹치는 것은 괜찮다
    const older = stored && start !== null && stored.newest >= start ? stored : null;

    const days = useMemo(() => {
        if (!latestPage) return [];
        // 같은 날이 두 번 오면 최근 페이지의 값을 쓴다(장중 갱신).
        const byDate = new Map<string, StockInvestorFlow>();
        [...(older?.flows ?? []), ...latestPage.flows].forEach(flow => byDate.set(flow.dt, flow));
        return [...byDate.values()]
            .map(flow => ({time: parseChartTime(flow.dt), foreign: flow.frgnrInvsrAmt, institution: flow.orgnAmt}))
            .filter(day => Number.isFinite(day.time))
            .sort((a, b) => a.time - b.time);
    }, [latestPage, older?.flows]);

    const oldest = days[0]?.time ?? null;
    useEffect(() => {
        if (!enabled || !latestPage || start === null) return;
        if (!older) {
            const newest = latestPage.flows.reduce((late, flow) => (flow.dt > late ? flow.dt : late), start);
            queryClient.setQueryData<OlderState>(
                olderKey(code),
                {start, newest, flows: latestPage.flows, cursor: start, done: false, failed: null},
            );
            return;
        }
        if (older.done || older.cursor === null) return;
        if (since === null || oldest === null || oldest <= since) return;
        // 실패한 뒤에는 기다린다. 과거 캔들을 더 받아 since 가 실패 때보다 앞당겨진 차트만 바로 다시 시도한다
        // (같은 종목의 차트들이 실패 기록 하나를 함께 쓰므로, since 가 다르다고 바로 시도하면 서로 번갈아 다시 부른다).
        const failed = older.failed;
        if (failed && !(failed.since !== null && since < failed.since) && Date.now() - failed.at < RETRY_DELAY_MS) return;
        const {start: chainStart, cursor} = older;
        // 요청 중 표시는 이어 받기를 시작한 날·페이지마다 둔다. 날이 바뀌어 다시 시작하면 이전 요청을 기다리지 않는다
        const loadingKey = `${code}|${chainStart}|${cursor}`;
        if (loadingKeys.has(loadingKey)) return;

        loadingKeys.add(loadingKey);
        // 그사이 다시 시작했거나 다른 차트가 먼저 받았으면 버린다.
        const update = (change: (previous: OlderState) => OlderState) => queryClient.setQueryData<OlderState | null>(
            olderKey(code),
            previous => (previous && previous.start === chainStart && previous.cursor === cursor ? change(previous) : previous),
        );
        // 요청 중 표시는 저장소를 바꾸기 전에 푼다. 바뀐 저장소로 다시 도는 이 effect 가 다음 페이지를 이어 받을 수 있게.
        fetchStockInvestorFlows(code, cursor, {skipGlobalError: true})
            .then(res => {
                const page = requireOk<StockInvestorFlowRes>(res, '수급 조회');
                loadingKeys.delete(loadingKey);
                update(previous => ({
                    ...previous,
                    flows: [...previous.flows, ...page.flows],
                    cursor: page.nextCursor,
                    done: page.nextCursor === null,
                    failed: null,
                }));
            })
            .catch(error => {
                console.error(error);
                loadingKeys.delete(loadingKey);
                update(previous => ({...previous, failed: {since, at: Date.now()}}));
            });
        // 실패 뒤 다시 시도할 때를 보려고 최근 페이지를 다시 받은 시각도 본다
    }, [enabled, latestPage, latest.dataUpdatedAt, start, older, since, oldest, code, queryClient]);

    const flows = useMemo<InvestorFlows | null>(
        () => (latestPage ? {days, complete: start === null || older?.done === true} : null),
        [latestPage, days, start, older?.done],
    );
    // 과거 이어 받기의 실패는 이 차트에 아직 그 과거가 필요할 때만 알린다(다른 주기·다른 차트가 남긴 실패는 빼고)
    const olderNeeded = since !== null && oldest !== null && oldest > since && older?.done !== true;
    return {flows, failed: enabled && (latest.isError || (Boolean(older?.failed) && olderNeeded))};
};
