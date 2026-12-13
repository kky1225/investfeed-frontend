import {useMemo, useState} from "react";
import {useMutation, useQuery, useQueryClient} from "@tanstack/react-query";
import {requireOk} from "../lib/apiResponse.ts";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Box from "@mui/material/Box";
import Divider from "@mui/material/Divider";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemText from "@mui/material/ListItemText";
import IconButton from "@mui/material/IconButton";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import {createPriceTarget, fetchPriceTargets, deletePriceTarget} from "../api/notification/NotificationApi.ts";
import type {AssetType, PriceTarget, PriceTargetCreateReq} from "../type/NotificationType.ts";
import {formatAlertPrice} from "./CustomRender.tsx";
import {plainPrice, sanitizePriceInput, USD_TARGET_DECIMALS} from "../lib/priceInput.ts";

/** 입력 중 표기: 정수부만 콤마, 소수부는 친 그대로 ("1,234." · "250.5") */
const formatInput = (raw: string) => {
    const [int, frac] = raw.split('.');
    const intText = int ? Number(int).toLocaleString() : (frac !== undefined ? '0' : '');
    return frac !== undefined ? `${intText}.${frac}` : intText;
};

interface PriceTargetDialogProps {
    open: boolean;
    onClose: () => void;
    assetType: AssetType;
    assetCode: string;
    assetName: string;
    currentPrice: string;
    // 창을 열 때 목표가 칸에 미리 채울 가격 (차트 우클릭 "이 가격에 목표가 알림"). 없으면 빈 칸
    initialPrice?: number | null;
    // 원화 목표가에 받을 소수 자릿수. 코인만 넘긴다(차트에 적히는 가격 자릿수, 최대 8). 없으면 0 — 국내 주식은 원 단위 정수
    priceDecimals?: number;
}

export default function PriceTargetDialog({
    open, onClose, assetType, assetCode, assetName, currentPrice, initialPrice, priceDecimals = 0,
}: PriceTargetDialogProps) {
    const queryClient = useQueryClient();
    const [targetPrice, setTargetPrice] = useState("");
    const [targetPriceError, setTargetPriceError] = useState("");
    // 미국 주식(_US)은 달러·소수 4자리까지 (2026-10-27), 코인은 차트 가격 자릿수까지 (2026-12-13)
    const usd = assetCode.endsWith('_US');
    const decimals = usd ? USD_TARGET_DECIMALS : priceDecimals;

    // 창이 열리는 순간 미리 채울 가격을 칸에 넣는다. 입력 칸과 같은 자릿수로 맞추고, 0 이하가 되면 비운다.
    const [wasOpen, setWasOpen] = useState(open);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) {
            const rounded = initialPrice == null ? 0 : Number(initialPrice.toFixed(decimals));
            setTargetPrice(rounded > 0 ? plainPrice(rounded, decimals) : "");
            setTargetPriceError("");
        }
    }

    const {data: allTargetsData} = useQuery<PriceTarget[]>({
        queryKey: ['priceTargets'],
        queryFn: async ({signal}) => requireOk(await fetchPriceTargets({signal, skipGlobalError: true}), [] as PriceTarget[]),
        enabled: open,
        refetchOnWindowFocus: false,
    });
    const targets = useMemo(
        () => (allTargetsData ?? []).filter(t => t.assetCode === assetCode),
        [allTargetsData, assetCode],
    );

    const handleClose = () => {
        setTargetPrice("");
        setTargetPriceError("");
        onClose();
    };

    const createMutation = useMutation({
        mutationFn: async (req: PriceTargetCreateReq) =>
            requireOk(await createPriceTarget(req), '목표가 등록'),
        onSuccess: (created) => {
            queryClient.setQueryData<PriceTarget[]>(['priceTargets'], prev => [created, ...(prev ?? [])]);
            queryClient.invalidateQueries({queryKey: ['priceTargets']});
            setTargetPrice("");
            setTargetPriceError("");
        },
        onError: (err) => {
            console.error(err);
            const axiosErr = err as {response?: {status?: number; data?: {code?: string; result?: Record<string, string>}}};
            if (axiosErr.response?.status === 400 && axiosErr.response?.data?.code === 'VALIDATION_4001') {
                const result = axiosErr.response.data.result ?? {};
                setTargetPriceError(result.targetPrice ?? "목표가를 확인해주세요.");
                return;
            }
            setTargetPriceError("목표가 알림 등록에 실패했습니다.");
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: number) => {
            requireOk(await deletePriceTarget(id), '목표가 삭제');
            return id;
        },
        onSuccess: (id) => {
            queryClient.setQueryData<PriceTarget[]>(['priceTargets'], prev => (prev ?? []).filter(t => t.id !== id));
            queryClient.invalidateQueries({queryKey: ['priceTargets']});
        },
        onError: (e) => console.error(e),
    });

    const handleSubmit = () => {
        const cur = Number(currentPrice.replace(/,/g, ''));
        const target = Number(targetPrice);

        if (!targetPrice || !Number.isFinite(target) || target <= 0) {
            setTargetPriceError("목표가를 입력해주세요.");
            return;
        }
        setTargetPriceError("");

        const direction = target >= cur ? 'ABOVE' as const : 'BELOW' as const;

        const req: PriceTargetCreateReq = {assetType, assetCode, assetName, targetPrice: target, direction};
        createMutation.mutate(req);
    };

    const handleDelete = (id: number) => {
        deleteMutation.mutate(id);
    };

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
            <DialogTitle>목표가 알림 설정</DialogTitle>
            <DialogContent>
                <Box sx={{mt: 1, display: 'flex', flexDirection: 'column', gap: 2}}>
                    <Typography variant="body1" fontWeight={600}>
                        {assetName}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        현재가: {formatAlertPrice(Number(currentPrice.replace(/,/g, '')), assetCode)}
                    </Typography>
                    <TextField
                        autoFocus required
                        label={usd ? "목표가 (달러)" : "목표가 (원)"}
                        size="small"
                        value={formatInput(targetPrice)}
                        onChange={e => {
                            setTargetPrice(sanitizePriceInput(e.target.value, decimals));
                            if (targetPriceError) setTargetPriceError("");
                        }}
                        slotProps={{htmlInput: {inputMode: decimals > 0 ? 'decimal' : 'numeric'}}}
                        error={!!targetPriceError}
                        helperText={targetPriceError || (() => {
                            const cur = Number(currentPrice.replace(/,/g, ''));
                            const target = Number(targetPrice);
                            if (!targetPrice || !Number.isFinite(target) || target <= 0 || cur <= 0) return ' ';
                            if (target === cur) return '현재가와 동일합니다';
                            const diff = ((target - cur) / cur) * 100;
                            const sign = diff > 0 ? '+' : '';
                            const clr = diff > 0 ? '#f44336' : '#2196f3';
                            return <span>현재가 대비 <span style={{color: clr}}>{sign}{diff.toFixed(2)}%</span> 도달 시 알림</span>;
                        })()}
                    />

                    {targets.length > 0 && (
                        <>
                            <Divider/>
                            <Typography variant="subtitle2" color="text.secondary">
                                등록된 목표가 ({targets.length})
                            </Typography>
                            <List dense disablePadding sx={{mt: -1}}>
                                {targets.map(target => (
                                    <ListItem
                                        key={target.id}
                                        secondaryAction={
                                            <IconButton size="small" onClick={() => handleDelete(target.id)}>
                                                <DeleteOutlineIcon fontSize="small" color="error"/>
                                            </IconButton>
                                        }
                                        sx={{px: 0}}
                                    >
                                        <ListItemText
                                            primary={`${formatAlertPrice(target.targetPrice, target.assetCode)} ${target.direction === 'ABOVE' ? '이상' : '이하'}`}
                                        />
                                    </ListItem>
                                ))}
                            </List>
                        </>
                    )}
                </Box>
            </DialogContent>
            <DialogActions>
                <Button onClick={handleClose}>닫기</Button>
                <Button onClick={handleSubmit} disabled={createMutation.isPending}>등록</Button>
            </DialogActions>
        </Dialog>
    );
}
