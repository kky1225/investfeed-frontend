import {useRef, useState} from 'react';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import NotificationsRoundedIcon from '@mui/icons-material/NotificationsRounded';
import NavbarBreadcrumbs from './NavbarBreadcrumbs';
import MenuButton from './MenuButton';
import SecondaryAuthButton from './SecondaryAuthButton';
import ColorModeIconDropdown from './ColorModeSelect.tsx';
import Autocomplete from '@mui/material/Autocomplete';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import InputAdornment from '@mui/material/InputAdornment';
import Chip from '@mui/material/Chip';
import {fetchStockSearch} from '../api/stock/StockApi.ts';
import {fetchCryptoSearch} from '../api/crypto/CryptoApi.ts';
import {fetchUsStockSearch} from '../api/usStock/UsStockApi.ts';
import type {CryptoSearchItem} from '../type/CryptoType.ts';
import {useNavigate} from 'react-router-dom';
import PageWidthSelect from './PageWidthSelect.tsx';
import {useNotification} from '../context/NotificationContext';
import NotificationPopover from './NotificationPopover';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import {useAssistant} from '../context/AssistantContext';

// 오른쪽 버튼 줄. 버튼은 다른 화면과 같은 공통 모양(테두리 상자)이고, 묶음 사이에만 선을 둔다.
const HEADER_ACTIONS_SX = {gap: 1, alignItems: 'center'};

interface SearchItem {
    code: string;
    displayCode?: string; // 목록에 보일 코드. 없으면 code (코인은 실제로 거래되는 마켓)
    name: string;
    marketName: string;
    category: '주식' | '미국' | '코인';
    stexTp?: string; // 미국 전용 거래소구분 (ND/NY/NA)
}

export default function Header() {
    const navigate = useNavigate();
    const {unreadCount, refreshAll} = useNotification();
    const {openDrawer, unreadCount: assistantUnread} = useAssistant();
    const [searchKeyword, setSearchKeyword] = useState('');
    const [searchResults, setSearchResults] = useState<SearchItem[]>([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const [notificationAnchorEl, setNotificationAnchorEl] = useState<HTMLElement | null>(null);

    const handleSearchKeywordChange = (keyword: string) => {
        setSearchKeyword(keyword);
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        if (!keyword.trim()) {
            setSearchResults([]);
            return;
        }

        searchTimerRef.current = setTimeout(async () => {
            setSearchLoading(true);
            try {
                const [stockData, usStockData, cryptoData] = await Promise.all([
                    fetchStockSearch(keyword.trim()),
                    fetchUsStockSearch(keyword.trim()),
                    fetchCryptoSearch(keyword.trim()),
                ]);
                if (stockData.code !== "0000") throw new Error(stockData.message || `주식 검색 실패 (${stockData.code})`);
                if (usStockData.code !== "0000") throw new Error(usStockData.message || `미국주식 검색 실패 (${usStockData.code})`);
                if (cryptoData.code !== "0000") throw new Error(cryptoData.message || `코인 검색 실패 (${cryptoData.code})`);

                const stockResults: SearchItem[] = (stockData.result ?? []).map((s: { stkCd: string; stkNm: string; marketName: string }) => ({
                    code: s.stkCd,
                    name: s.stkNm,
                    marketName: s.marketName,
                    category: '주식' as const,
                }));

                const usStockResults: SearchItem[] = (usStockData.result ?? []).map((s: { stkCd: string; stkNm: string; stexTp: string; marketName: string }) => ({
                    code: s.stkCd,
                    name: s.stkNm,
                    marketName: s.marketName,
                    category: '미국' as const,
                    stexTp: s.stexTp,
                }));

                const cryptoResults: SearchItem[] = (cryptoData.result ?? []).map((c: CryptoSearchItem) => ({
                    code: c.market,
                    displayCode: c.tradeMarket,
                    name: c.koreanName,
                    marketName: 'Upbit',
                    category: '코인' as const,
                }));

                setSearchResults([...cryptoResults, ...stockResults, ...usStockResults]);
            } catch (error) {
                console.error(error);
                setSearchResults([]);
            } finally {
                setSearchLoading(false);
            }
        }, 300);
    };

    const handleSelect = (_: unknown, value: SearchItem | null) => {
        if (!value) return;
        setSearchKeyword('');
        setSearchResults([]);
        if (value.category === '코인') {
            navigate(`/crypto/detail/${value.code}`);
        } else if (value.category === '미국') {
            navigate(`/us-stock/detail/${value.stexTp}/${value.code}`);
        } else {
            navigate(`/stock/detail/${value.code}`);
        }
    };

    return (
        <Stack
            direction="row"
            sx={{
                display: {xs: 'none', md: 'flex'},
                width: '100%',
                alignItems: {xs: 'flex-start', md: 'center'},
                justifyContent: 'space-between',
                maxWidth: {sm: '100%', md: 'var(--page-max-width)'},
                pt: 1.5,
            }}
            spacing={2}
        >
            <NavbarBreadcrumbs/>
            <Autocomplete
                options={searchResults}
                getOptionLabel={(option) => option.name === option.code ? option.code : `${option.name} (${option.displayCode ?? option.code})`}
                filterOptions={(x) => x}
                loading={searchLoading}
                inputValue={searchKeyword}
                value={null}
                onInputChange={(_, value) => handleSearchKeywordChange(value)}
                onChange={handleSelect}
                noOptionsText={searchKeyword ? '검색 결과 없음' : '종목명을 입력하세요'}
                forcePopupIcon={false}
                slotProps={{
                    clearIndicator: { size: 'small', sx: { padding: '1px', '& svg': { fontSize: '16px' } } },
                }}
                sx={{width: 280}}
                renderOption={(props, option) => (
                    <Box component="li" {...props} key={`${option.category}-${option.code}-${option.marketName}`}>
                        <Stack direction="row" sx={{width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 1}}>
                            <Stack direction="row" spacing={1} alignItems="center">
                                <Chip
                                    label={option.category}
                                    size="small"
                                    color="default"
                                    sx={{ fontSize: '0.65rem', height: 20 }}
                                />
                                <Box>
                                    <Typography variant="body2">{option.name}</Typography>
                                    {option.name !== option.code && (
                                        <Typography variant="caption" color="text.secondary">{option.displayCode ?? option.code}</Typography>
                                    )}
                                </Box>
                            </Stack>
                            <Typography variant="caption" color="text.secondary" sx={{flexShrink: 0}}>
                                {option.marketName}
                            </Typography>
                        </Stack>
                    </Box>
                )}
                renderInput={(params) => (
                    <TextField
                        {...params}
                        size="small"
                        placeholder="종목/코인 검색"
                        slotProps={{
                            input: {
                                ...params.InputProps,
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchRoundedIcon fontSize="small" sx={{color: 'text.disabled'}}/>
                                    </InputAdornment>
                                ),
                                endAdornment: (
                                    <>
                                        {searchLoading ? <CircularProgress size={16}/> : null}
                                        {params.InputProps.endAdornment}
                                    </>
                                ),
                            }
                        }}
                    />
                )}
            />
            {/* 오른쪽 버튼들: 2차 인증 | 비서·알림 | 화면 폭·밝기 */}
            <Stack direction="row" sx={HEADER_ACTIONS_SX}>
                {/* 2차 인증과 그 뒤의 구분선은 SecondaryAuthButton 이 함께 그린다 (상태를 모르는 동안에는 둘 다 없다) */}
                <SecondaryAuthButton/>
                <MenuButton
                    badgeContent={assistantUnread}
                    aria-label="AI 비서"
                    onClick={openDrawer}
                >
                    <SmartToyOutlinedIcon/>
                </MenuButton>
                <MenuButton
                    showBadge={unreadCount > 0}
                    aria-label="Open notifications"
                    onClick={(e) => {
                        refreshAll();
                        setNotificationAnchorEl(e.currentTarget);
                    }}
                >
                    <NotificationsRoundedIcon/>
                </MenuButton>
                <Divider orientation="vertical" flexItem sx={{my: 1}}/>
                <PageWidthSelect/>
                <ColorModeIconDropdown/>
            </Stack>
            <NotificationPopover
                anchorEl={notificationAnchorEl}
                open={Boolean(notificationAnchorEl)}
                onClose={() => setNotificationAnchorEl(null)}
            />
        </Stack>
    );
}
