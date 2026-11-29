import type {Direction, Notification} from '../type/NotificationType';
import {formatAlertPrice} from '../components/CustomRender';

// 알림 팝오버와 알림 목록이 같은 문구·방향을 쓰도록 한 곳에 둔다.

const UP_DIRECTIONS: ReadonlySet<Direction> = new Set<Direction>([
    'UP', 'UPPER_LIMIT', 'HIGH_52W', 'TARGET_ABOVE', 'GOAL_ACHIEVED', 'REBALANCING_ASSET', 'REBALANCING_STOCK',
]);

/**
 * 목표 금액·리밸런싱 비중이 2차 인증 전이라 빠져 있는지. 서버가 2차 인증 조회(/notifications/secure)에서만 숫자를 채운다.
 */
export const isNotificationValueHidden = (notification: Notification): boolean =>
    (notification.type === 'GOAL' || notification.type === 'REBALANCING') && notification.fluRt == null;

/** 자산 비중이 기준보다 낮다는 리밸런싱 알림. 서버가 제목을 "… 비중 미달"로 보낸다 (숫자가 빠져 있어도 알 수 있게 제목으로 가린다) */
const isRebalancingUnder = (notification: Notification): boolean =>
    notification.direction === 'REBALANCING_ASSET' && notification.assetName.endsWith('미달');

/** 오름 표시(빨강·위 화살표)로 그릴 알림인지 */
export const isUpNotification = (notification: Notification): boolean =>
    UP_DIRECTIONS.has(notification.direction) && !isRebalancingUnder(notification);

/** 알림 제목 아래의 한 줄 설명 */
export const notificationDetail = (notification: Notification): string => {
    const {direction, assetCode, price} = notification;
    // 아래에서 숫자를 쓰는 알림은 목표·리밸런싱을 빼면 서버가 늘 채워 보낸다
    const threshold = notification.threshold ?? 0;
    const fluRt = notification.fluRt ?? 0;
    const hidden = isNotificationValueHidden(notification);

    if (direction === 'SCHEDULER_FAILED') return '스케줄러 실패 · 모니터링에서 확인';
    if (direction === 'REBALANCING_ASSET' || direction === 'REBALANCING_STOCK') {
        const label = isRebalancingUnder(notification) ? '비중 미달' : '비중 초과';
        return hidden ? `${label} · 비중은 2차 인증 후 표시` : `${label} (현재 ${fluRt}%)`;
    }
    if (direction === 'GOAL_ACHIEVED') {
        return hidden ? '목표 달성 · 금액은 2차 인증 후 표시' : `목표 달성 (${threshold.toLocaleString()}원)`;
    }
    if (direction === 'HIGH_52W') return `52주 신고가 달성 (${formatAlertPrice(fluRt, assetCode)})`;
    if (direction === 'LOW_52W') return `52주 신저가 달성 (${formatAlertPrice(fluRt, assetCode)})`;
    if (direction === 'UPPER_LIMIT') return '상한가 도달';
    if (direction === 'LOWER_LIMIT') return '하한가 도달';
    if (direction === 'TARGET_ABOVE') {
        return `목표가 ${formatAlertPrice(threshold, assetCode)} 이상 도달 (현재 ${formatAlertPrice(fluRt, assetCode)})`;
    }
    if (direction === 'TARGET_BELOW') {
        return `목표가 ${formatAlertPrice(threshold, assetCode)} 이하 도달 (현재 ${formatAlertPrice(fluRt, assetCode)})`;
    }
    return `${direction === 'UP' ? '+' : '-'}${threshold}% 도달${price != null ? ` (${formatAlertPrice(price, assetCode)})` : ''}`;
};
