import {useMemo, useRef, useState} from "react";
import {useMutation} from "@tanstack/react-query";
import {requireOk} from "../../lib/apiResponse.ts";
import type {CreateManualHoldingReq} from "../../type/BrokerType.ts";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Autocomplete from "@mui/material/Autocomplete";
import CircularProgress from "@mui/material/CircularProgress";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import {fetchCryptoSearch} from "../../api/crypto/CryptoApi.ts";
import {createCryptoManualHolding} from "../../api/cryptoBroker/CryptoBrokerApi.ts";
import {COIN_HOLDING_DECIMALS, formatPriceInput, sanitizePriceInput} from "../../lib/priceInput.ts";
import type {CryptoSearchItem} from "../../type/CryptoType.ts";

interface AddCryptoManualHoldingDialogProps {
    open: boolean;
    onClose: () => void;
    brokerId: number;
    onCreated: () => void;
}

export default function AddCryptoManualHoldingDialog({open, onClose, brokerId, onCreated}: AddCryptoManualHoldingDialogProps) {
    const [selectedCrypto, setSelectedCrypto] = useState<CryptoSearchItem | null>(null);
    const [searchKeyword, setSearchKeyword] = useState("");
    const [searchResults, setSearchResults] = useState<CryptoSearchItem[]>([]);
    const [searchLoading, setSearchLoading] = useState(false);
    const [purPrice, setPurPrice] = useState("");
    const [quantity, setQuantity] = useState("");
    // purAmtOverride: null = 자동 계산, string = 사용자가 직접 입력한 값 (override)
    const [purAmtOverride, setPurAmtOverride] = useState<string | null>(null);
    const [formErrors, setFormErrors] = useState<{stkCd?: string; purPrice?: string; quantity?: string; purAmt?: string}>({});
    const searchTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    // purAmt = override 가 있으면 그 값, 없으면 purPrice * quantity 자동 계산 (원 단위 반올림)
    const purAmt = useMemo<string>(() => {
        if (purAmtOverride !== null) return purAmtOverride;
        const amount = Math.round(Number(purPrice) * Number(quantity));
        // 소수점만 친 상태(".")는 숫자가 아니라서 비워 둔다
        return purPrice && quantity && Number.isFinite(amount) ? String(amount) : "";
    }, [purAmtOverride, purPrice, quantity]);

    const handleClose = () => {
        setSelectedCrypto(null);
        setSearchKeyword("");
        setSearchResults([]);
        setPurPrice("");
        setQuantity("");
        setPurAmtOverride(null);
        setFormErrors({});
        onClose();
    };

    const handleSearchKeywordChange = (keyword: string) => {
        setSearchKeyword(keyword);
        if (formErrors.stkCd) setFormErrors(prev => ({...prev, stkCd: undefined}));
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        if (!keyword.trim()) {
            setSearchResults([]);
            return;
        }
        searchTimerRef.current = setTimeout(async () => {
            setSearchLoading(true);
            try {
                const data = await fetchCryptoSearch(keyword.trim());
                if (data.code !== "0000") throw new Error(data.message || `코인 검색 실패 (${data.code})`);
                setSearchResults(data.result ?? []);
            } catch (error) {
                console.error(error);
                setSearchResults([]);
            } finally {
                setSearchLoading(false);
            }
        }, 300);
    };

    const createMutation = useMutation({
        mutationFn: async (req: CreateManualHoldingReq) =>
            requireOk(await createCryptoManualHolding(req), '수동 보유코인 등록'),
        onSuccess: () => {
            onCreated();
            handleClose();
        },
        onError: (err) => {
            console.error(err);
            const axiosErr = err as {response?: {status?: number; data?: {code?: string; result?: Record<string, string>}}};
            if (axiosErr.response?.status === 400 && axiosErr.response?.data?.code === 'VALIDATION_4001') {
                setFormErrors((axiosErr.response.data.result ?? {}) as typeof formErrors);
                return;
            }
            setFormErrors({purAmt: "매수 등록에 실패했습니다."});
        },
    });

    const handleSubmit = () => {
        const errors: {stkCd?: string; purPrice?: string; quantity?: string; purAmt?: string} = {};
        if (!selectedCrypto) errors.stkCd = "코인을 선택해주세요.";
        if (!(Number(purPrice) > 0)) errors.purPrice = "매수단가를 입력해주세요.";
        if (!(Number(quantity) > 0)) errors.quantity = "수량을 입력해주세요.";
        if (!purAmt || Number(purAmt) <= 0) errors.purAmt = "투자원금을 입력해주세요.";
        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            return;
        }
        setFormErrors({});
        const req: CreateManualHoldingReq = {
            brokerId,
            stkCd: selectedCrypto!.market,
            stkNm: selectedCrypto!.koreanName,
            purPrice: Number(purPrice),
            quantity: Number(quantity),
            purAmt: Number(purAmt),
        };
        createMutation.mutate(req);
    };

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
            <DialogTitle>매수 등록</DialogTitle>
            <DialogContent>
                <Box sx={{mt: 1, display: 'flex', flexDirection: 'column', gap: 2}}>
                    <Autocomplete
                        size="small"
                        options={searchResults}
                        getOptionLabel={(option) => `${option.koreanName} (${option.tradeMarket})`}
                        filterOptions={(x) => x}
                        loading={searchLoading}
                        value={selectedCrypto}
                        inputValue={searchKeyword}
                        onInputChange={(_, value) => handleSearchKeywordChange(value)}
                        onChange={(_, value) => {
                            setSelectedCrypto(value);
                            if (formErrors.stkCd) setFormErrors(prev => ({...prev, stkCd: undefined}));
                        }}
                        noOptionsText={searchKeyword ? "검색 결과 없음" : "코인명을 입력하세요"}
                        forcePopupIcon={false}
                        slotProps={{
                            clearIndicator: {size: "small", sx: {padding: "1px", "& svg": {fontSize: "16px"}}},
                        }}
                        renderOption={(props, option) => (
                            <Box component="li" {...props} key={option.market}>
                                <Stack direction="row" sx={{width: "100%", justifyContent: "space-between", alignItems: "center", gap: 1}}>
                                    <Box>
                                        <Typography variant="body2">{option.koreanName}</Typography>
                                        <Typography variant="caption" color="text.secondary">{option.tradeMarket}</Typography>
                                    </Box>
                                    <Typography variant="caption" color="text.secondary" sx={{flexShrink: 0}}>
                                        {option.englishName}
                                    </Typography>
                                </Stack>
                            </Box>
                        )}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                autoFocus required
                                label="코인 검색"
                                placeholder="코인명을 입력하세요"
                                error={!!formErrors.stkCd} helperText={formErrors.stkCd}
                                slotProps={{
                                    input: {
                                        ...params.InputProps,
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
                    <TextField
                        label="매수단가" required
                        size="small"
                        value={formatPriceInput(purPrice)}
                        onChange={e => {
                            setPurPrice(sanitizePriceInput(e.target.value, COIN_HOLDING_DECIMALS));
                            setPurAmtOverride(null);
                            if (formErrors.purPrice) setFormErrors(prev => ({...prev, purPrice: undefined}));
                        }}
                        error={!!formErrors.purPrice} helperText={formErrors.purPrice}
                        slotProps={{htmlInput: {inputMode: 'decimal'}}}
                    />
                    <TextField
                        label="수량" required
                        size="small"
                        value={formatPriceInput(quantity)}
                        onChange={e => {
                            setQuantity(sanitizePriceInput(e.target.value, COIN_HOLDING_DECIMALS));
                            setPurAmtOverride(null);
                            if (formErrors.quantity) setFormErrors(prev => ({...prev, quantity: undefined}));
                        }}
                        error={!!formErrors.quantity} helperText={formErrors.quantity}
                        slotProps={{htmlInput: {inputMode: 'decimal'}}}
                    />
                    <TextField
                        label="투자원금" required
                        size="small"
                        value={purAmt ? Number(purAmt).toLocaleString() : ''}
                        onChange={e => {
                            const val = e.target.value.replace(/,/g, '').replace(/[^0-9]/g, '');
                            setPurAmtOverride(val === '' ? null : val);
                            if (formErrors.purAmt) setFormErrors(prev => ({...prev, purAmt: undefined}));
                        }}
                        error={!!formErrors.purAmt}
                        helperText={formErrors.purAmt ?? "거래소 앱에 표시된 실제 투자원금을 직접 입력해주세요. 미입력 시 매수단가 x 수량으로 자동 계산됩니다."}
                        slotProps={{htmlInput: {inputMode: 'numeric'}}}
                    />
                </Box>
            </DialogContent>
            <DialogActions>
                <Button onClick={handleClose}>취소</Button>
                <Button onClick={handleSubmit} disabled={createMutation.isPending}>등록</Button>
            </DialogActions>
        </Dialog>
    );
}
