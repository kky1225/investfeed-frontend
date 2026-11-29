import {createContext, useContext, useEffect, useRef, ReactNode, useCallback} from 'react';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {requireOk} from '../lib/apiResponse';
import {wsUrl} from '../lib/wsUrl';
import {LOGGED_OUT_CODE, REPLACED_CODE, notifyReplaced} from '../lib/reconnectingSocket';
import {useAuth} from './AuthContext';
import {isAxiosError} from 'axios';
import {usePollingQuery, type PollingFetcher} from '../lib/pollingQuery';
import {isSecondaryAuthUnlocked, useSecondaryAuthUnlocked} from '../lib/secondaryAuth';
import {fetchNotifications, fetchSecureNotifications, fetchUnreadCount, markAsRead, markAllAsRead} from '../api/notification/NotificationApi';
import type {Notification} from '../type/NotificationType';

/** 2차 인증 뒤에만 숫자가 오는 알림 (목표 금액, 리밸런싱 비중) */
const hasPrivateValues = (notification: Notification) => notification.type === 'GOAL' || notification.type === 'REBALANCING';

/**
 * 2차 인증된 동안에는 목표 금액·리밸런싱 비중까지 담긴 목록을, 아니면 숫자가 빠진 목록을 받는다.
 * 서버에서 2차 인증이 먼저 끝났으면(403) 창을 띄우지 않고 숫자가 빠진 목록으로 되돌린다. 상단 자물쇠는 axios.ts 가 잠김으로 맞춘다.
 */
const fetchNotificationList: PollingFetcher<Notification[]> = async (config) => {
    if (!isSecondaryAuthUnlocked()) return fetchNotifications(undefined, config);
    try {
        const res = await fetchSecureNotifications(undefined, {...config, secondaryAuthSilent: true});
        // 받는 사이 잠겼으면 숫자를 지운다. 첫 조회처럼 들고 있던 목록이 없으면 잠길 때 이 요청이 취소되지 않고 그대로 도착한다
        if (isSecondaryAuthUnlocked() || !res.result) return res;
        return {...res, result: res.result.map(n => hasPrivateValues(n) ? {...n, threshold: null, fluRt: null} : n)};
    } catch (error) {
        if (!isAxiosError(error) || error.response?.status !== 403) throw error;
        return fetchNotifications(undefined, config);
    }
};

interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    loading: boolean;
    lastUpdated: Date | null;
    pollError: boolean;
    loadNotifications: (silent?: boolean) => Promise<boolean>;
    refreshAll: (silent?: boolean) => Promise<boolean>;
    handleMarkAsRead: (id: number) => Promise<void>;
    handleMarkAllAsRead: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | null>(null);

const NOTIFICATIONS_KEY = ['notifications'] as const;
const UNREAD_COUNT_KEY = ['notifications', 'unreadCount'] as const;

export function NotificationProvider({children}: { children: ReactNode }) {
    const {isAuthenticated} = useAuth();
    const queryClient = useQueryClient();
    const wsRef = useRef<WebSocket | null>(null);

    // 알림 목록 — 인증된 경우에만 1분 폴링
    const notificationsQuery = usePollingQuery<Notification[]>(
        NOTIFICATIONS_KEY,
        fetchNotificationList,
        {enabled: isAuthenticated, fallback: []},
    );

    // 2차 인증이 되거나 풀리면 목록을 다시 받는다. 풀렸을 때는 받기 전에 들고 있던 숫자부터 지운다
    const unlocked = useSecondaryAuthUnlocked();
    const prevUnlockedRef = useRef(unlocked);
    useEffect(() => {
        if (prevUnlockedRef.current === unlocked) return;
        prevUnlockedRef.current = unlocked;
        if (!isAuthenticated) return;
        if (!unlocked) {
            queryClient.setQueryData<Notification[] | null>(NOTIFICATIONS_KEY, (prev) => prev?.map(n =>
                hasPrivateValues(n) ? {...n, threshold: null, fluRt: null} : n));
        }
        void queryClient.invalidateQueries({queryKey: NOTIFICATIONS_KEY, exact: true});
    }, [unlocked, isAuthenticated, queryClient]);

    // 미읽음 카운트 — 인증된 경우에만 1분 폴링
    const unreadCountQuery = usePollingQuery<number>(
        UNREAD_COUNT_KEY,
        (config) => fetchUnreadCount(config),
        {enabled: isAuthenticated, fallback: 0},
    );

    const notifications: Notification[] = notificationsQuery.data ?? [];
    const unreadCount: number = unreadCountQuery.data ?? 0;
    const loading = notificationsQuery.isLoading;
    const lastUpdated = notificationsQuery.lastUpdated;
    const pollError = notificationsQuery.pollError;

    // 기존 외부 인터페이스 호환을 위한 wrapper
    const loadNotifications = useCallback(async (_silent: boolean = false) => {
        try {
            await queryClient.refetchQueries({queryKey: NOTIFICATIONS_KEY});
            return true;
        } catch (error) {
            console.error(error);
            return false;
        }
    }, [queryClient]);

    const refreshAll = useCallback(async (_silent: boolean = false) => {
        try {
            await Promise.all([
                queryClient.refetchQueries({queryKey: NOTIFICATIONS_KEY}),
                queryClient.refetchQueries({queryKey: UNREAD_COUNT_KEY}),
            ]);
            return true;
        } catch (error) {
            console.error(error);
            return false;
        }
    }, [queryClient]);

    const markAsReadMutation = useMutation({
        mutationFn: async (id: number) => {
            requireOk(await markAsRead(id), '알림 읽음 처리');
            return id;
        },
        onSuccess: (id) => {
            queryClient.setQueryData<Notification[] | null>(NOTIFICATIONS_KEY, (prev) => {
                if (!prev) return prev;
                return prev.map(n => n.id === id ? {...n, isRead: true} : n);
            });
            queryClient.setQueryData<number | null>(UNREAD_COUNT_KEY, (prev) => {
                if (prev == null) return prev;
                return Math.max(0, prev - 1);
            });
            queryClient.invalidateQueries({queryKey: NOTIFICATIONS_KEY});
            queryClient.invalidateQueries({queryKey: UNREAD_COUNT_KEY});
        },
    });

    const markAllAsReadMutation = useMutation({
        mutationFn: async () => {
            requireOk(await markAllAsRead(), '전체 알림 읽음 처리');
        },
        onSuccess: () => {
            queryClient.setQueryData<Notification[] | null>(NOTIFICATIONS_KEY, (prev) => {
                if (!prev) return prev;
                return prev.map(n => ({...n, isRead: true}));
            });
            queryClient.setQueryData<number | null>(UNREAD_COUNT_KEY, () => 0);
            queryClient.invalidateQueries({queryKey: NOTIFICATIONS_KEY});
            queryClient.invalidateQueries({queryKey: UNREAD_COUNT_KEY});
        },
    });

    const handleMarkAsRead = useCallback(async (id: number) => {
        await markAsReadMutation.mutateAsync(id);
    }, [markAsReadMutation]);

    const handleMarkAllAsRead = useCallback(async () => {
        await markAllAsReadMutation.mutateAsync();
    }, [markAllAsReadMutation]);

    // WebSocket 라이프사이클 — 신규 알림 push 수신
    useEffect(() => {
        if (!isAuthenticated) return;

        const STABLE_CONNECTION_MS = 10_000;   // 이 시간 이상 유지돼야 정상 연결로 간주
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
        let reconnectAttempt = 0;
        let isCancelled = false;

        const connect = () => {
            if (isCancelled) return;

            const ws = new WebSocket(wsUrl('/ws/notification'));
            wsRef.current = ws;
            let openedAt: number | null = null;

            ws.onopen = () => {
                openedAt = Date.now();
            };

            ws.onmessage = (event) => {
                try {
                    const notification: Notification = JSON.parse(event.data);
                    queryClient.setQueryData<Notification[] | null>(NOTIFICATIONS_KEY, (prev) => {
                        if (!prev) return [notification];
                        return [notification, ...prev];
                    });
                    queryClient.setQueryData<number | null>(UNREAD_COUNT_KEY, (prev) => {
                        if (prev == null) return 1;
                        return prev + 1;
                    });
                    // 실시간 알림은 늘 숫자가 빠진 채 온다. 2차 인증된 동안이면 숫자가 담긴 목록을 다시 받는다
                    if (hasPrivateValues(notification) && isSecondaryAuthUnlocked()) {
                        void queryClient.invalidateQueries({queryKey: NOTIFICATIONS_KEY, exact: true});
                    }
                } catch (error) {
                    console.error(error);
                }
            };

            ws.onerror = (event) => {
                console.error('[NotificationWS] connection error:', event);
            };

            ws.onclose = (event) => {
                wsRef.current = null;
                // 로그아웃·정지로 서버가 닫았으면 다시 붙지 않는다 (reconnectingSocket 과 같은 코드)
                if (event.code === LOGGED_OUT_CODE) return;
                // 다른 곳에서 로그인해 닫혔으면 다시 붙지 않고 "다른 곳에서 로그인" Dialog 를 띄운다
                if (event.code === REPLACED_CODE) {
                    notifyReplaced();
                    return;
                }
                // 인증 실패는 연결 직후 끊기므로 onopen 만으로 초기화하면 백오프가 늘지 않는다.
                // 일정 시간 유지된 연결만 정상으로 보고 재시도 간격을 초기화한다.
                if (openedAt != null && Date.now() - openedAt >= STABLE_CONNECTION_MS) {
                    reconnectAttempt = 0;
                }
                if (!isCancelled) {
                    const delay = Math.min(3000 * Math.pow(2, reconnectAttempt), 60_000);
                    reconnectAttempt++;
                    reconnectTimer = setTimeout(() => {
                        // 재연결 시 최신 데이터 동기화 후 connect
                        queryClient.invalidateQueries({queryKey: NOTIFICATIONS_KEY});
                        queryClient.invalidateQueries({queryKey: UNREAD_COUNT_KEY});
                        connect();
                    }, delay);
                }
            };
        };

        connect();

        return () => {
            isCancelled = true;
            if (reconnectTimer) clearTimeout(reconnectTimer);
            wsRef.current?.close();
            wsRef.current = null;
        };
    }, [isAuthenticated, queryClient]);

    return (
        <NotificationContext.Provider value={{
            notifications,
            unreadCount,
            loading,
            lastUpdated,
            pollError,
            loadNotifications,
            refreshAll,
            handleMarkAsRead,
            handleMarkAllAsRead,
        }}>
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotification() {
    const ctx = useContext(NotificationContext);
    if (!ctx) throw new Error('useNotification must be used within NotificationProvider');
    return ctx;
}
