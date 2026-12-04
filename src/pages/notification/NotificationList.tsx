import {useEffect, useState} from 'react';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {requireOk} from '../../lib/apiResponse';
import {getServerNow} from '../../lib/serverTime';
import {useNavigate} from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import FormControlLabel from '@mui/material/FormControlLabel';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import MenuItem from '@mui/material/MenuItem';
import Menu from '@mui/material/Menu';
import SearchIcon from '@mui/icons-material/Search';
import Divider from '@mui/material/Divider';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import IconButton from '@mui/material/IconButton';
import MoreVertIcon from '@mui/icons-material/MoreVert';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import NotificationsNoneIcon from '@mui/icons-material/NotificationsNone';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import {useNotification} from '../../context/NotificationContext';
import {fetchPriceTargets, deletePriceTarget} from '../../api/notification/NotificationApi';
import type {Notification, AssetType, NotificationFilter, NotificationPeriod, NotificationType, PriceTarget} from '../../type/NotificationType';
import {useLoadMoreOnScroll, useNotificationFeed} from '../../lib/notificationFeed';
import FreshnessIndicator from '../../components/FreshnessIndicator';
import {formatAlertPrice} from '../../components/CustomRender';
import {getNavigationPath} from '../../lib/notificationPath';
import {isNotificationValueHidden, isUpNotification, notificationDetail} from '../../lib/notificationText';
import {useSecondaryAuthLockedContent, useSecondaryAuthUnlocked} from '../../lib/secondaryAuth';

type TabFilter = 'ALL' | AssetType;
type TypeFilter = 'ALL' | '가격' | '목표' | '리밸런싱' | 'API_KEY';
type PeriodFilter = 'ALL' | NotificationPeriod;

/** 종류 필터 → 서버에 보낼 알림 종류 */
const TYPE_FILTER_TYPES: Record<Exclude<TypeFilter, 'ALL'>, NotificationType[]> = {
    '가격': ['PRICE', 'TRADE', 'TARGET_PRICE'],
    '목표': ['GOAL'],
    '리밸런싱': ['REBALANCING'],
    'API_KEY': ['API_KEY'],
};

const SEARCH_DEBOUNCE_MS = 300;

function formatDate(dateStr: string) {
    const date = new Date(dateStr);
    const now = new Date(getServerNow());
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const diff = today.getTime() - target.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) return '오늘';
    if (days === 1) return '어제';
    if (days < 7) return `${days}일 전`;
    return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
}

function formatTime(dateStr: string) {
    const date = new Date(dateStr);
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function groupByDate(notifications: Notification[]): Map<string, Notification[]> {
    const groups = new Map<string, Notification[]>();
    for (const n of notifications) {
        const key = formatDate(n.createdAt);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(n);
    }
    return groups;
}

export default function NotificationList() {
    const navigate = useNavigate();
    const {unreadCount, handleMarkAsRead, handleMarkAllAsRead} = useNotification();
    const [tabFilter, setTabFilter] = useState<TabFilter>('ALL');
    const [unreadOnly, setUnreadOnly] = useState(false);
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
    const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    // 검색어는 입력이 멈춘 뒤에 서버로 보낸다 (글자마다 요청하지 않도록)
    const [keyword, setKeyword] = useState('');
    useEffect(() => {
        const timer = setTimeout(() => setKeyword(searchQuery.trim()), SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [searchQuery]);
    const [priceTargetDialogOpen, setPriceTargetDialogOpen] = useState(false);
    const [moreMenuAnchor, setMoreMenuAnchor] = useState<HTMLElement | null>(null);
    const unlocked = useSecondaryAuthUnlocked();

    const queryClient = useQueryClient();
    const {data: priceTargetsData} = useQuery<PriceTarget[]>({
        queryKey: ['priceTargets'],
        queryFn: async ({signal}) => requireOk(await fetchPriceTargets({signal, skipGlobalError: true}), [] as PriceTarget[]),
        refetchOnWindowFocus: false,
    });
    const priceTargets = priceTargetsData ?? [];

    const deletePriceTargetMutation = useMutation({
        mutationFn: async (id: number) => {
            requireOk(await deletePriceTarget(id), '목표가 알림 삭제');
            return id;
        },
        onSuccess: (id) => {
            queryClient.setQueryData<PriceTarget[]>(['priceTargets'], prev => (prev ?? []).filter(p => p.id !== id));
            queryClient.invalidateQueries({queryKey: ['priceTargets']});
        },
        onError: (e) => console.error(e),
    });

    const handleDeletePriceTarget = (id: number) => {
        deletePriceTargetMutation.mutate(id);
    };

    const handleClick = async (notification: Notification) => {
        if (!notification.isRead) {
            await handleMarkAsRead(notification.id);
        }
        navigate(getNavigationPath(notification));
    };

    // 조건은 서버가 걸러서 50건씩 준다. 맨 아래까지 내리면 다음 묶음을 받는다
    const filter: NotificationFilter = {
        assetType: tabFilter === 'ALL' ? undefined : tabFilter,
        types: typeFilter === 'ALL' ? undefined : TYPE_FILTER_TYPES[typeFilter],
        period: periodFilter === 'ALL' ? undefined : periodFilter,
        keyword: keyword || undefined,
        unreadOnly: unreadOnly || undefined,
    };
    const feed = useNotificationFeed(filter, true);
    const {items: filtered, isLoading: loading, lastUpdated, pollError, isFetchingNextPage, canLoadMore, loadMore, loadMoreFailed, retryLoadMore} = feed;
    const loadMoreRef = useLoadMoreOnScroll(canLoadMore, loadMore);
    const grouped = groupByDate(filtered);
    // 숫자가 빠진 알림이 보이면 상단 자물쇠에 점을 찍어 알린다
    useSecondaryAuthLockedContent('알림의 금액·비중', !unlocked && filtered.some(isNotificationValueHidden));
    // 모두 읽음은 탭·조건과 상관없이 전체를 읽음 처리하므로, 전체 안 읽은 개수로 보여 준다
    const hasUnread = unreadCount > 0;

    return (
        <Box sx={{width: '100%', maxWidth: 700, mx: 'auto'}}>
            <Box sx={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2}}>
                <Typography variant="h5" fontWeight="bold">알림</Typography>
                <Box sx={{display: 'flex', alignItems: 'center', gap: 1}}>
                    {!loading && <FreshnessIndicator lastUpdated={lastUpdated} error={pollError}/>}
                    <IconButton
                        size="small"
                        onClick={(e) => setMoreMenuAnchor(e.currentTarget)}
                        title="더보기"
                    >
                        <MoreVertIcon fontSize="small"/>
                    </IconButton>
                    <Menu
                        anchorEl={moreMenuAnchor}
                        open={Boolean(moreMenuAnchor)}
                        onClose={() => setMoreMenuAnchor(null)}
                    >
                        <MenuItem onClick={() => {
                            setMoreMenuAnchor(null);
                            navigate('/notification/settings');
                        }}>
                            알림 설정
                        </MenuItem>
                        <MenuItem onClick={() => {
                            setMoreMenuAnchor(null);
                            setPriceTargetDialogOpen(true);
                        }}>
                            목표가 관리{priceTargets.length > 0 ? ` (${priceTargets.length})` : ''}
                        </MenuItem>
                    </Menu>
                </Box>
            </Box>

            <Dialog open={priceTargetDialogOpen} onClose={() => setPriceTargetDialogOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle>목표가 알림 관리</DialogTitle>
                <DialogContent sx={{p: 0}}>
                    {priceTargets.length === 0 ? (
                        <Box sx={{py: 4, textAlign: 'center'}}>
                            <Typography variant="body2" color="text.secondary">
                                등록된 목표가 알림이 없습니다.
                            </Typography>
                        </Box>
                    ) : (
                        <List dense disablePadding>
                            {priceTargets.map(target => (
                                <ListItem
                                    key={target.id}
                                    secondaryAction={
                                        <IconButton size="small" onClick={() => handleDeletePriceTarget(target.id)}>
                                            <DeleteOutlineIcon fontSize="small" color="error"/>
                                        </IconButton>
                                    }
                                    sx={{px: 2}}
                                >
                                    <ListItemText
                                        primary={
                                            <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5}}>
                                                <Chip
                                                    label={target.assetType === 'STOCK' ? '주식' : '코인'}
                                                    size="small"
                                                    color="default"
                                                    sx={{fontSize: '0.6rem', height: 18}}
                                                />
                                                <Typography variant="body2">{target.assetName}</Typography>
                                            </Box>
                                        }
                                        secondary={`${formatAlertPrice(target.targetPrice, target.assetCode)} ${target.direction === 'ABOVE' ? '이상' : '이하'}`}
                                    />
                                </ListItem>
                            ))}
                        </List>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setPriceTargetDialogOpen(false)}>닫기</Button>
                </DialogActions>
            </Dialog>

            <Box sx={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1}}>
                <Tabs
                    value={tabFilter}
                    onChange={(_, v) => setTabFilter(v)}
                    sx={{minHeight: 36}}
                >
                    <Tab label="전체" value="ALL" sx={{minHeight: 36, py: 0}}/>
                    <Tab label="주식" value="STOCK" sx={{minHeight: 36, py: 0}}/>
                    <Tab label="코인" value="CRYPTO" sx={{minHeight: 36, py: 0}}/>
                </Tabs>
                <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5}}>
                    <FormControlLabel
                        control={<Switch size="small" checked={unreadOnly} onChange={(_, v) => setUnreadOnly(v)}/>}
                        label={<Typography variant="caption">안읽음만</Typography>}
                        sx={{mr: 0}}
                    />
                    {hasUnread && (
                        <Button size="small" onClick={handleMarkAllAsRead}>모두 읽음</Button>
                    )}
                </Box>
            </Box>

            <Box sx={{display: 'flex', gap: 1, mb: 1, alignItems: 'center', flexWrap: 'wrap'}}>
                <TextField
                    size="small"
                    placeholder="종목명 검색"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    sx={{flex: 1, minWidth: 160}}
                    slotProps={{
                        input: {
                            startAdornment: (
                                <InputAdornment position="start">
                                    <SearchIcon fontSize="small"/>
                                </InputAdornment>
                            ),
                        }
                    }}
                />
                <TextField
                    size="small"
                    select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                    sx={{minWidth: 110}}
                >
                    <MenuItem value="ALL">전체 종류</MenuItem>
                    <MenuItem value="가격">가격</MenuItem>
                    <MenuItem value="목표">목표</MenuItem>
                    <MenuItem value="리밸런싱">리밸런싱</MenuItem>
                    <MenuItem value="API_KEY">API Key</MenuItem>
                </TextField>
                <TextField
                    size="small"
                    select
                    value={periodFilter}
                    onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                    sx={{minWidth: 110}}
                >
                    <MenuItem value="ALL">전체 기간</MenuItem>
                    <MenuItem value="TODAY">오늘</MenuItem>
                    <MenuItem value="WEEK">최근 7일</MenuItem>
                    <MenuItem value="MONTH">최근 30일</MenuItem>
                </TextField>
            </Box>

            <Divider/>

            {loading ? (
                <Box>
                    {Array.from({length: 2}).map((_, groupIdx) => (
                        <Box key={groupIdx}>
                            <Typography variant="caption" sx={{display: 'block', px: 2, pt: 2, pb: 0.5}}>
                                <Skeleton width={60}/>
                            </Typography>
                            <Stack sx={{px: 1}}>
                                {Array.from({length: 5}).map((_, i) => (
                                    <Box key={i} sx={{display: 'flex', alignItems: 'center', gap: 1.5, py: 1, px: 1}}>
                                        <Skeleton variant="circular" width={20} height={20}/>
                                        <Box sx={{flex: 1}}>
                                            <Box sx={{display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5}}>
                                                <Skeleton variant="rounded" width={32} height={18}/>
                                                <Skeleton width={120}/>
                                            </Box>
                                            <Box sx={{display: 'flex', justifyContent: 'space-between'}}>
                                                <Skeleton width={180}/>
                                                <Skeleton width={40}/>
                                            </Box>
                                        </Box>
                                    </Box>
                                ))}
                            </Stack>
                            <Divider/>
                        </Box>
                    ))}
                </Box>
            ) : filtered.length === 0 ? (
                <Box sx={{py: 8, textAlign: 'center'}}>
                    <NotificationsNoneIcon sx={{fontSize: 48, color: 'text.disabled', mb: 1}}/>
                    <Typography variant="body2" color="text.secondary">
                        {unreadOnly ? '안읽은 알림이 없습니다' : '알림이 없습니다'}
                    </Typography>
                </Box>
            ) : (
                Array.from(grouped.entries()).map(([dateLabel, items]) => (
                    <Box key={dateLabel}>
                        <Typography variant="caption" color="text.secondary" sx={{display: 'block', px: 2, pt: 2, pb: 0.5}}>
                            {dateLabel}
                        </Typography>
                        <List disablePadding>
                            {items.map((notification) => (
                                <ListItemButton
                                    key={notification.id}
                                    onClick={() => handleClick(notification)}
                                    sx={{
                                        bgcolor: notification.isRead ? 'transparent' : 'action.hover',
                                        opacity: notification.isRead ? 0.5 : 1,
                                        '&:hover': {bgcolor: 'action.selected', opacity: 1},
                                        borderRadius: 1,
                                        my: 0.5,
                                        mx: 1,
                                    }}
                                >
                                    <Box sx={{mr: 1.5, display: 'flex', alignItems: 'center'}}>
                                        {isUpNotification(notification) ? (
                                            <TrendingUpIcon color={notification.isRead ? 'disabled' : 'error'} fontSize="small"/>
                                        ) : (
                                            <TrendingDownIcon color={notification.isRead ? 'disabled' : 'primary'} fontSize="small"/>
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
                                                <Typography variant="body2" component="span" noWrap color={notification.isRead ? 'text.disabled' : 'text.primary'}>
                                                    {notification.assetName}
                                                </Typography>
                                            </Box>
                                        }
                                        secondary={
                                            <Box component="span" sx={{display: 'flex', justifyContent: 'space-between', mt: 0.5}}>
                                                <Typography variant="caption" component="span" color={
                                                    notification.isRead ? 'text.disabled' : isUpNotification(notification) ? 'error' : 'primary'
                                                }>
                                                    {notificationDetail(notification)}
                                                </Typography>
                                                <Typography variant="caption" component="span" color="text.disabled">
                                                    {formatTime(notification.createdAt)}
                                                </Typography>
                                            </Box>
                                        }
                                    />
                                </ListItemButton>
                            ))}
                        </List>
                        <Divider/>
                    </Box>
                ))
            )}
            {!loading && filtered.length > 0 && (
                <Box ref={loadMoreRef} sx={{py: 2, textAlign: 'center'}}>
                    {isFetchingNextPage && <CircularProgress size={20}/>}
                    {loadMoreFailed && (
                        <Button size="small" onClick={retryLoadMore}>다시 불러오기</Button>
                    )}
                </Box>
            )}
        </Box>
    );
}
