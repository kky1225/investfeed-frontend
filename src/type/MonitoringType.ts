export type SchedulerState = 'RUNNING' | 'SUCCESS' | 'WARNING' | 'FAILED' | 'STUCK' | 'PENDING';

/** 이번 사이클(직전 22:00~) 발화 여부. state(마지막 실행 결과)와는 별개 축. */
export type SchedulerFireStatus = 'FIRED' | 'MISSED' | 'NONE';

export interface SchedulerCatalogRes {
    schedulerName: string;
    schedulerType: 'FAST' | 'SLOW';
    defaultTimeoutSec: number;
    label: string;
    blockedOnHoliday: boolean;
}

export interface SchedulerStatusRes {
    schedulerName: string;
    schedulerType: 'FAST' | 'SLOW';
    timeoutSec: number;
    state: SchedulerState;
    fireStatus: SchedulerFireStatus;
    lastFiredAt: string | null;
    lastStartedAt: string | null;
    lastFinishedAt: string | null;
    lastSuccessAt: string | null;
    lastSuccessDurationMs: number | null;
    lastFailureAt: string | null;
    lastFailureMessage: string | null;
    updatedAt: string;
}

export interface SchedulerLogRes {
    id: number;
    schedulerName: string;
    startedAt: string;
    finishedAt: string | null;
    durationMs: number | null;
    status: 'SUCCESS' | 'FAILED' | 'INTERRUPTED';
    errorMessage: string | null;
    acknowledged: boolean;
    acknowledgedBy: number | null;
    acknowledgedByName: string | null;
    acknowledgedAt: string | null;
    acknowledgeNote: string | null;
}

export interface AcknowledgeLogReq {
    note?: string | null;
}

export interface BulkAcknowledgeReq {
    note?: string | null;
    ids?: number[] | null;
    /** 에러 로그 전용: 둘 다 있으면 그 묶음의 미확인 건 전부를 확인 */
    loggerName?: string | null;
    fingerprint?: string | null;
}

export interface BulkAcknowledgeRes {
    processedCount: number;
    appliedNote: string;
}

export interface UnacknowledgedCountRes {
    schedulerLogs: number;
    /** 미확인 건이 남은 에러 로그 묶음 수 (건수 아님) */
    errorLogs: number;
}

export interface DailyCallCount {
    date: string;     // "YYYY-MM-DD"
    count: number;
    failed: number;
}

export interface ApiCallStatsItemRes {
    provider: string;
    label: string;
    todayCount: number;
    dailyLimit: number | null;
    usageRatio: number | null;
    todayFailed: number;
    todayRetried: number;
    todayAvgLatencyMs: number | null;
    todayMaxLatencyMs: number | null;
    recent7Days: DailyCallCount[];
}

export interface ApiCallStatsRes {
    items: ApiCallStatsItemRes[];
}

export interface SchedulerOverviewRes {
    catalog: SchedulerCatalogRes[];
    statuses: SchedulerStatusRes[];
    logs: PageRes<SchedulerLogRes>;
    unackCount: UnacknowledgedCountRes;
    isHoliday: boolean;
}

export interface ConfigLogsOverviewRes {
    logs: PageRes<SchedulerConfigLogRes>;
    unackCount: UnacknowledgedCountRes;
}

export interface RedisOverviewRes {
    redis: RedisCacheRes;
    unackCount: UnacknowledgedCountRes;
}

/** 같은 logger·같은 문장 틀의 에러 로그 묶음. 처음·마지막·횟수는 필터(날짜·키워드) 안의 건만으로 센 값, 미확인 건수·확인 상태는 보관 전체 기준 */
export interface ErrorLogGroupRes {
    loggerName: string;
    fingerprint: string;
    message: string | null;      // 가장 최근 건 메시지
    schedulerName: string | null;
    firstOccurredAt: string;
    lastOccurredAt: string;
    count: number;
    unacknowledgedCount: number;
    acknowledged: boolean;
}

/** 묶음 목록이면 groups, 묶음을 열었으면 logs·groupUnacknowledgedCount 만 채워진다 */
export interface ErrorLogsOverviewRes {
    groups: PageRes<ErrorLogGroupRes> | null;
    logs: PageRes<ErrorLogRes> | null;
    /** 연 묶음의 미확인 건수 (기간·키워드 필터와 무관하게 보관 전체 기준) */
    groupUnacknowledgedCount: number | null;
    unackCount: UnacknowledgedCountRes;
}

export interface ApiCallsOverviewRes {
    stats: ApiCallStatsRes;
    unackCount: UnacknowledgedCountRes;
}

export interface SystemOverviewRes {
    system: SystemStatusRes;
    unackCount: UnacknowledgedCountRes;
}

export interface LogAckHistoryRes {
    id: number;
    action: 'ACKNOWLEDGE' | 'EDIT_NOTE' | 'CANCEL' | 'BULK_ACKNOWLEDGE';
    oldNote: string | null;
    newNote: string | null;
    actedBy: number;
    actedByName: string | null;
    actedAt: string;
}

export interface SchedulerConfigLogRes {
    id: number;
    schedulerName: string;
    fieldName: string;
    oldValue: string | null;
    newValue: string;
    changedBy: number;
    changedByName: string | null;
    changedAt: string;
    reason: string | null;
}

export interface UpdateSchedulerTimeoutReq {
    timeoutSec: number;
    reason?: string | null;
}

export interface PageRes<T> {
    content: T[];
    totalElements: number;
    totalPages: number;
    number: number;
    size: number;
}

export interface SchedulerLogsReq {
    schedulerName?: string | null;
    status?: string | null;
    acknowledged?: boolean | null;
    /** "YYYY-MM-DD" — 해당 날짜 00:00:00 부터 포함 */
    fromDate?: string | null;
    /** "YYYY-MM-DD" — 해당 날짜 23:59:59.999 까지 포함 */
    toDate?: string | null;
    messageKeyword?: string | null;
    page?: number;
    size?: number;
}

export interface SchedulerConfigLogsReq {
    schedulerName?: string | null;
    page?: number;
    size?: number;
}

export interface ErrorLogsReq {
    acknowledged?: boolean | null;
    fromDate?: string | null;
    toDate?: string | null;
    messageKeyword?: string | null;
    /** 둘 다 있으면 그 묶음의 개별 건 목록 */
    loggerName?: string | null;
    fingerprint?: string | null;
    page?: number;
    size?: number;
}

export interface RedisPrefixRes {
    prefix: string;
    description: string;
    keyCount: number;
    minTtlSec: number | null;
    maxTtlSec: number | null;
}

export interface RedisCacheRes {
    prefixes: RedisPrefixRes[];
}

export interface ErrorLogRes {
    id: number;
    occurredAt: string;
    loggerName: string;
    threadName: string | null;
    message: string | null;
    stackTrace: string | null;
    acknowledged: boolean;
    acknowledgedBy: number | null;
    acknowledgedByName: string | null;
    acknowledgedAt: string | null;
    acknowledgeNote: string | null;
}

export interface SystemStatusRes {
    dbStatus: 'UP' | 'DOWN';
    redisStatus: 'UP' | 'DOWN';
    heapUsedMb: number;
    heapMaxMb: number;
    heapUsagePercent: number;
    uptimeSec: number;
    jvmThreads: number;
    tomcatActive: number;
    tomcatMax: number;
    fastSchedulerActive: number;
    fastSchedulerMax: number;
    slowSchedulerActive: number;
    slowSchedulerMax: number;
}

export interface TriggerSchedulerRes {
    schedulerName: string;
}

export interface RedisInvalidateRes {
    deleted: number;
}

export interface AckMutationVars {
    id: number;
    note: string | null;
}

export interface TelegramSendRes {
    configured: boolean;
    blocked: boolean;
}
