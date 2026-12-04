import {useNavigate} from 'react-router-dom';
import Popover from '@mui/material/Popover';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import {useNotification} from '../context/NotificationContext';
import type {Notification, NotificationFilter} from '../type/NotificationType';
import {useLoadMoreOnScroll, useNotificationFeed} from '../lib/notificationFeed';

const UNREAD_FILTER: NotificationFilter = {unreadOnly: true};
import {getServerNow} from '../lib/serverTime';
import {getNavigationPath} from '../lib/notificationPath';
import {isNotificationValueHidden, isUpNotification, notificationDetail} from '../lib/notificationText';
import {useSecondaryAuthLockedContent, useSecondaryAuthUnlocked} from '../lib/secondaryAuth';

interface NotificationPopoverProps {
    anchorEl: HTMLElement | null;
    open: boolean;
    onClose: () => void;
}

function formatTime(createdAt: string) {
    const date = new Date(createdAt);
    const diff = getServerNow() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 1) return '방금 전';
    if (minutes < 60) return `${minutes}분 전`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}시간 전`;
    return `${Math.floor(hours / 24)}일 전`;
}

export default function NotificationPopover({anchorEl, open, onClose}: NotificationPopoverProps) {
    const navigate = useNavigate();
    const {unreadCount, handleMarkAsRead, handleMarkAllAsRead} = useNotification();

    // 안 읽은 알림 전부. 열려 있는 동안만 50건씩 받고, 맨 아래까지 내리면 다음 묶음을 받는다
    const feed = useNotificationFeed(UNREAD_FILTER, open);
    const {items: unreadNotifications, isLoading, isError, isFetchingNextPage, canLoadMore, loadMore, loadMoreFailed, retryLoadMore} = feed;
    const loadMoreRef = useLoadMoreOnScroll(canLoadMore, loadMore);
    const unlocked = useSecondaryAuthUnlocked();
    // 열려 있는 동안 숫자가 빠진 알림이 보이면 상단 자물쇠에 점을 찍어 알린다
    useSecondaryAuthLockedContent('알림의 금액·비중', open && !unlocked && unreadNotifications.some(isNotificationValueHidden));

    const handleClick = async (notification: Notification) => {
        if (!notification.isRead) {
            await handleMarkAsRead(notification.id);
        }
        onClose();
        navigate(getNavigationPath(notification));
    };

    const handleMarkAll = async () => {
        await handleMarkAllAsRead();
    };

    const handleViewAll = () => {
        onClose();
        navigate('/notification/list');
    };

    return (
        <Popover
            anchorEl={anchorEl}
            open={open}
            onClose={onClose}
            anchorOrigin={{vertical: 'bottom', horizontal: 'right'}}
            transformOrigin={{vertical: 'top', horizontal: 'right'}}
            slotProps={{
                paper: {
                    sx: {width: 380, maxHeight: 480}
                }
            }}
        >
            <Box sx={{p: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
                <Typography variant="subtitle1" fontWeight="bold">알림</Typography>
                {unreadCount > 0 && (
                    <Button size="small" onClick={handleMarkAll}>모두 읽음</Button>
                )}
            </Box>
            <Divider/>
            {isLoading ? (
                <Box sx={{p: 4, textAlign: 'center'}}>
                    <CircularProgress size={20}/>
                </Box>
            ) : isError && unreadNotifications.length === 0 ? (
                <Box sx={{p: 4, textAlign: 'center'}}>
                    <Typography variant="body2" color="text.secondary">알림을 불러오지 못했습니다</Typography>
                </Box>
            ) : unreadNotifications.length === 0 ? (
                <Box sx={{p: 4, textAlign: 'center'}}>
                    <Typography variant="body2" color="text.secondary">새로운 알림이 없습니다</Typography>
                </Box>
            ) : (
                <List disablePadding sx={{overflow: 'auto', maxHeight: 340}}>
                    {unreadNotifications.map((notification) => (
                        <ListItemButton
                            key={notification.id}
                            onClick={() => handleClick(notification)}
                            sx={{
                                bgcolor: 'action.hover',
                                '&:hover': {bgcolor: 'action.selected'},
                            }}
                        >
                            <Box sx={{mr: 1.5, display: 'flex', alignItems: 'center'}}>
                                {isUpNotification(notification) ? (
                                    <TrendingUpIcon color="error" fontSize="small"/>
                                ) : (
                                    <TrendingDownIcon color="primary" fontSize="small"/>
                                )}
                            </Box>
                            <ListItemText
                                primary={
                                    <Box component="span" sx={{display: 'flex', alignItems: 'center', gap: 0.5}}>
                                        <Chip
                                            label={notification.assetType === 'STOCK' ? '주식' : notification.assetType === 'CRYPTO' ? '코인' : '전체'}
                                            size="small"
                                            color="default"
                                            sx={{fontSize: '0.6rem', height: 18}}
                                        />
                                        <Typography variant="body2" noWrap>
                                            {notification.assetName}
                                        </Typography>
                                    </Box>
                                }
                                secondary={
                                    <Box component="span" sx={{display: 'flex', justifyContent: 'space-between', mt: 0.5}}>
                                        <Typography variant="caption" color={isUpNotification(notification) ? 'error' : 'primary'}>
                                            {notificationDetail(notification)}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {formatTime(notification.createdAt)}
                                        </Typography>
                                    </Box>
                                }
                            />
                        </ListItemButton>
                    ))}
                    <Box ref={loadMoreRef} sx={{py: 1, textAlign: 'center'}}>
                        {isFetchingNextPage && <CircularProgress size={16}/>}
                        {loadMoreFailed && (
                            <Button size="small" onClick={retryLoadMore}>다시 불러오기</Button>
                        )}
                    </Box>
                </List>
            )}
            <Divider/>
            <Box sx={{p: 1, textAlign: 'center'}}>
                <Button size="small" fullWidth onClick={handleViewAll}>
                    전체 알림 보기
                </Button>
            </Box>
        </Popover>
    );
}
