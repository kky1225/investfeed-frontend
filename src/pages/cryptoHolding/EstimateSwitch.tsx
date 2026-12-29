import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import {useMutation, useQueryClient} from "@tanstack/react-query";
import {saveCryptoHoldingSetting} from "../../api/cryptoHolding/CryptoHoldingApi.ts";
import {requireOk} from "../../lib/apiResponse.ts";

/** 원화 마켓에 없는 코인의 추산 금액을 합계에 넣을지 정하는 스위치. 회원 설정이라 모든 거래소에 함께 적용된다 */
export default function EstimateSwitch({enabled}: {enabled: boolean}) {
    const queryClient = useQueryClient();

    const {mutate, isPending, variables} = useMutation({
        mutationFn: async (estimateEnabled: boolean) => {
            requireOk(await saveCryptoHoldingSetting({estimateEnabled}), '추산 금액 설정 저장');
        },
        onSuccess: () => {
            // 이전 설정으로 계산한 값을 잠깐이라도 보여 주지 않게 지운다. 그 화면이 이미 떠 있으면 바로 다시 조회한다
            [['assetDashboard'], ['rebalancingStatus'], ['goalDashboard']].forEach(queryKey => queryClient.resetQueries({queryKey}));

            // 지금 보는 보유 목록은 값을 남겨 둔 채 다시 조회하고, 다른 거래소 목록은 지운다
            return Promise.all([['cryptoHoldingList'], ['cryptoManualHoldingList']].map(queryKey => {
                queryClient.removeQueries({queryKey, type: 'inactive'});
                return queryClient.invalidateQueries({queryKey});
            }));
        },
        onError: (err) => console.error(err),
    });

    return (
        <FormControlLabel
            control={<Switch size="small" checked={isPending ? variables : enabled} disabled={isPending} onChange={(_, v) => mutate(v)}/>}
            label={<Typography variant="caption">추산 금액 포함</Typography>}
            sx={{ml: 0, mr: 0}}
        />
    );
}
