import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import {renderChangeAmount, signedRate} from './CustomRender';

/** 미국 종목 가격 아래 한 묶음: 장 이름 · 등락 금액 · 등락률 — 종목 상세와 비서 시세 카드의 정규장 등락 공용. 여백은 감싸는 쪽이 준다 */
export default function UsSessionChange({label, amount, rate}: {
    label: string;
    amount: number | null | undefined;
    rate: number | null | undefined;
}) {
    if (amount === null || amount === undefined || rate === null || rate === undefined) return null;
    const rounded = Number(rate.toFixed(2));
    const color = rounded === 0 ? 'default' : rounded > 0 ? 'error' : 'info';
    return (
        <Stack direction="row" sx={{alignItems: 'center', gap: 1, flexWrap: 'wrap'}}>
            <Typography variant="body2" sx={{fontWeight: 600}}>{label}</Typography>
            {renderChangeAmount(amount, '달러')}
            <Chip size="small" color={color} label={signedRate(rounded)}/>
        </Stack>
    );
}
