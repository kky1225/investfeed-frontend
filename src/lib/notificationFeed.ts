import {useCallback, useEffect, useState} from 'react';
import {useInfiniteQuery, useQueryClient, type InfiniteData, type QueryClient, type QueryKey} from '@tanstack/react-query';
import type {AxiosRequestConfig} from 'axios';
import {isAxiosError} from 'axios';
import {requireOk} from './apiResponse';
import {getServerNow} from './serverTime';
import {isSecondaryAuthUnlocked} from './secondaryAuth';
import {fetchNotifications, fetchSecureNotifications} from '../api/notification/NotificationApi';
import type {ApiResponse} from '../type/AuthType';
import type {Notification, NotificationFilter, NotificationListParams, NotificationPage} from '../type/NotificationType';

/** 알림 목록 캐시 키. [...NOTIFICATION_FEED_KEY, 조건] — 알림 화면·종 팝업이 조건별로 따로 들고 있다 */
export const NOTIFICATION_FEED_KEY = ['notifications', 'feed'] as const;

// 세션 만료 뒤에는 폴링을 멈춘다 (usePollingQuery 와 같은 이벤트). 만료 뒤에 마운트돼도 알 수 있게 모듈에서 들고 있는다
let sessionExpiredGlobal = false;
if (typeof window !== 'undefined') {
    window.addEventListener('show-session-expired', () => { sessionExpiredGlobal = true; });
    window.addEventListener('reset-session-expired', () => { sessionExpiredGlobal = false; });
}

type Feed = InfiniteData<NotificationPage, number | undefined>;

/** 2차 인증 뒤에만 숫자가 오는 알림 (목표 금액, 리밸런싱 비중) */
export const hasPrivateValues = (notification: Notification) => notification.type === 'GOAL' || notification.type === 'REBALANCING';

const stripPrivate = (n: Notification): Notification => hasPrivateValues(n) ? {...n, threshold: null, fluRt: null} : n;

/**
 * 2차 인증된 동안에는 목표 금액·리밸런싱 비중까지 담긴 목록을, 아니면 숫자가 빠진 목록을 받는다.
 * 서버에서 2차 인증이 먼저 끝났으면(403) 창을 띄우지 않고 숫자가 빠진 목록으로 되돌린다. 상단 자물쇠는 axios.ts 가 잠김으로 맞춘다.
 */
async function fetchPage(params: NotificationListParams, config: AxiosRequestConfig & {skipGlobalError?: boolean}): Promise<ApiResponse<NotificationPage>> {
    if (!isSecondaryAuthUnlocked()) return fetchNotifications(params, config);
    try {
        const res = await fetchSecureNotifications(params, {...config, secondaryAuthSilent: true});
        // 받는 사이 잠겼으면 숫자를 지운다
        if (isSecondaryAuthUnlocked() || !res.result) return res;
        return {...res, result: {...res.result, items: res.result.items.map(stripPrivate)}};
    } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 403) throw error;
        return fetchNotifications(params, config);
    }
}

/** 웹소켓으로 막 온 알림이 이 조건에 맞는지. 기간은 방금 온 알림이라 늘 맞는다 */
function matchesFilter(n: Notification, f: NotificationFilter): boolean {
    if (f.assetType && n.assetType !== f.assetType) return false;
    if (f.types?.length && !f.types.includes(n.type)) return false;
    if (f.unreadOnly && n.isRead) return false;
    const keyword = f.keyword?.trim().toLowerCase();
    return !keyword || (n.assetName ?? '').toLowerCase().includes(keyword);
}

/** 맨 위 묶음에 새 알림을 붙인다. 이미 있는 알림은 다시 넣지 않고, 최신순(id 내림차순)을 지킨다 */
function prepend(feed: Feed, items: Notification[]): Feed {
    if (items.length === 0 || feed.pages.length === 0) return feed;
    const known = new Set(feed.pages.flatMap(p => p.items.map(n => n.id)));
    const fresh = items.filter(n => !known.has(n.id));
    if (fresh.length === 0) return feed;
    const [first, ...rest] = feed.pages;
    const merged = [...fresh, ...first.items].sort((a, b) => b.id - a.id);
    return {...feed, pages: [{...first, items: merged}, ...rest]};
}

/**
 * 들고 있는 모든 알림 목록의 알림을 바꾼다. 안읽음만 목록은 읽은 알림을 뺀다.
 * refetchInFlight: 받는 중인 목록을 끊고 다시 받을지 (바로 뒤에 전체를 다시 받는 곳은 false)
 */
function updateFeeds(queryClient: QueryClient, map: (n: Notification) => Notification, refetchInFlight = true) {
    for (const query of queryClient.getQueryCache().findAll({queryKey: NOTIFICATION_FEED_KEY})) {
        const filter = (query.queryKey[2] ?? {}) as NotificationFilter;
        queryClient.setQueryData<Feed>(query.queryKey, (feed) => feed && {
            ...feed,
            pages: feed.pages.map(p => ({
                ...p,
                items: p.items.map(map).filter(n => !(filter.unreadOnly && n.isRead)),
            })),
        });
        // 받는 중인 응답은 요청을 시작할 때의 목록으로 통째로 덮어쓰므로, 끊고 다시 받는다 (첫 묶음을 받는 중이어도)
        if (refetchInFlight && query.state.fetchStatus === 'fetching') {
            const key = {queryKey: query.queryKey, exact: true};
            void queryClient.cancelQueries(key).then(() => queryClient.invalidateQueries(key));
        }
    }
}

/** 웹소켓으로 온 새 알림을 조건이 맞는 목록 맨 위에 넣는다 */
export function insertIntoFeeds(queryClient: QueryClient, notification: Notification) {
    for (const query of queryClient.getQueryCache().findAll({queryKey: NOTIFICATION_FEED_KEY})) {
        const filter = (query.queryKey[2] ?? {}) as NotificationFilter;
        if (!matchesFilter(notification, filter)) continue;
        queryClient.setQueryData<Feed>(query.queryKey, (feed) => feed && prepend(feed, [notification]));
    }
}

export const markReadInFeeds = (queryClient: QueryClient, id: number) =>
    updateFeeds(queryClient, n => n.id === id ? {...n, isRead: true} : n);

export const markAllReadInFeeds = (queryClient: QueryClient) =>
    updateFeeds(queryClient, n => n.isRead ? n : {...n, isRead: true});

/** 2차 인증이 잠길 때. 부르는 곳(NotificationContext)이 바로 뒤에 전체를 다시 받는다 */
export const stripPrivateInFeeds = (queryClient: QueryClient) => updateFeeds(queryClient, stripPrivate, false);

const feedKey = (filter: NotificationFilter): QueryKey => [...NOTIFICATION_FEED_KEY, filter];

/**
 * 조건에 맞는 알림을 최신순 50건씩 받는다 (서버 커서). enabled 인 동안 1분마다 맨 위 알림보다 새로운 알림을 개수 제한 없이 받아 위에 붙인다.
 * 웹소켓으로 오는 새 알림·읽음 처리는 NotificationContext 가 이 캐시에 바로 반영한다.
 */
export function useNotificationFeed(filter: NotificationFilter, enabled: boolean) {
    const queryClient = useQueryClient();
    const queryKey = feedKey(filter);
    const [pollError, setPollError] = useState(false);
    const [sessionExpired, setSessionExpired] = useState(sessionExpiredGlobal);
    useEffect(() => {
        const expire = () => setSessionExpired(true);
        const reset = () => setSessionExpired(false);
        window.addEventListener('show-session-expired', expire);
        window.addEventListener('reset-session-expired', reset);
        return () => {
            window.removeEventListener('show-session-expired', expire);
            window.removeEventListener('reset-session-expired', reset);
        };
    }, []);

    const query = useInfiniteQuery({
        queryKey,
        queryFn: async ({pageParam, signal}) =>
            requireOk<NotificationPage>(await fetchPage({...filter, before: pageParam}, {signal, skipGlobalError: true}), '알림 목록 조회'),
        initialPageParam: undefined as number | undefined,
        getNextPageParam: (last) => last.nextCursor ?? undefined,
        // 세션이 만료됐으면 받지 않는다 (usePollingQuery 와 같음)
        enabled: enabled && !sessionExpired,
        retry: false,
        refetchOnWindowFocus: false,
        // 폴링·웹소켓으로 캐시를 고칠 때마다 갱신 시각이 새로워지므로, 화면에 다시 들어오거나 팝업을 다시 열면 늘 새로 받는다
        staleTime: 0,
    });

    // 다음 묶음 조회 실패는 따로 기억한다. 폴링·웹소켓이 캐시를 고치면 react-query 의 실패 표시가 지워져 저절로 다시 시도하기 때문
    const [loadMoreFailed, setLoadMoreFailed] = useState(false);
    const filterHash = JSON.stringify(filter);
    // 조건이 바뀌거나 팝업을 다시 열면 실패 표시를 지운다 (팝업은 닫혀도 마운트된 채 enabled 만 꺼진다)
    useEffect(() => { if (enabled) setLoadMoreFailed(false); }, [filterHash, enabled]);
    const {fetchNextPage} = query;
    const loadMore = useCallback(async () => {
        // 재조회 중이면 그 요청을 함께 쓴다 (기본값은 진행 중인 재조회를 취소한다)
        const result = await fetchNextPage({cancelRefetch: false});
        if (result.isFetchNextPageError) setLoadMoreFailed(true);
    }, [fetchNextPage]);
    const retryLoadMore = useCallback(() => {
        setLoadMoreFailed(false);
        void loadMore();
    }, [loadMore]);

    useEffect(() => {
        if (!enabled || sessionExpired) return;
        const key = feedKey(JSON.parse(filterHash) as NotificationFilter);
        let timer: ReturnType<typeof setTimeout> | undefined;
        let cancelled = false;

        const poll = async () => {
            const feed = queryClient.getQueryData<Feed>(key);
            // 첫 묶음을 받는 중이면 넘어가고, 첫 묶음이 실패했으면 다시 받는다
            const firstFailed = !feed && queryClient.getQueryState(key)?.status === 'error';
            if (!feed && !firstFailed) return;
            const topId = feed?.pages[0]?.items[0]?.id;
            try {
                if (topId == null) {
                    // 비어 있던 목록은 처음부터 다시 받는다
                    await queryClient.refetchQueries({queryKey: key, exact: true}, {throwOnError: true});
                } else {
                    const page = requireOk<NotificationPage>(
                        await fetchPage({...(key[2] as NotificationFilter), after: topId}, {skipGlobalError: true}), '새 알림 조회');
                    // 새 알림이 없어도 갱신 시각(dataUpdatedAt)이 움직이도록 늘 다시 쓴다
                    queryClient.setQueryData<Feed>(key, (prev) => prev && {...prepend(prev, page.items)});
                }
                if (!cancelled) setPollError(false);
            } catch (error) {
                console.error(error);
                if (!cancelled) setPollError(true);
            }
        };

        // usePollingQuery 와 같이 서버 시각 기준 매분 0.3초에 맞춘다
        const schedule = () => {
            const wait = 60_000 - (getServerNow() % 60_000) + 300;
            timer = setTimeout(() => {
                if (cancelled) return;
                void poll().finally(() => { if (!cancelled) schedule(); });
            }, wait);
        };
        schedule();
        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [enabled, sessionExpired, filterHash, queryClient]);

    const items = query.data?.pages.flatMap(p => p.items) ?? [];
    return {
        ...query,
        items,
        lastUpdated: query.data ? new Date(query.dataUpdatedAt) : null,
        pollError: pollError || query.isError,
        /** 다음 묶음을 받아도 되는지: 더 있고, 아무것도 받는 중이 아니고, 직전 다음 묶음 조회가 실패하지 않았을 때 */
        canLoadMore: enabled && !sessionExpired && query.hasNextPage && !query.isFetching && !loadMoreFailed,
        loadMore,
        loadMoreFailed,
        retryLoadMore,
    };
}

/**
 * 목록 맨 아래에 둔 요소가 보이면 다음 묶음을 받는다. 돌려준 ref 를 목록 끝 요소에 붙인다.
 * canLoad 는 useNotificationFeed 의 canLoadMore 를 넘긴다 (실패하면 멈추고, 다시 받기는 화면의 버튼으로)
 */
export function useLoadMoreOnScroll(canLoad: boolean, loadMore: () => unknown) {
    const [node, setNode] = useState<HTMLElement | null>(null);
    const load = useCallback(() => loadMore(), [loadMore]);
    useEffect(() => {
        if (!node || !canLoad) return;
        const observer = new IntersectionObserver((entries) => {
            if (entries.some(e => e.isIntersecting)) load();
        }, {rootMargin: '200px'});
        observer.observe(node);
        return () => observer.disconnect();
    }, [node, canLoad, load]);
    return setNode;
}
