import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Divider from "@mui/material/Divider";
import Skeleton from "@mui/material/Skeleton";
import BlindText from "../../components/BlindText.tsx";

interface AssetSummaryCardProps {
    totalAsset: number;
    totalEvltAmt: number;
    totalPurAmt: number;
    totalEvltPl: number;
    totalPrftRt: string;
    totalCashKrw: number;
    totalCashUsd?: string | null;
    loading?: boolean;
    coinNote?: string; // 추산해서 넣거나 합계에서 뺀 코인 안내 (coinQuoteNote)
}

export default function AssetSummaryCard({totalAsset, totalEvltAmt, totalPurAmt, totalEvltPl, totalPrftRt, totalCashKrw, totalCashUsd, loading, coinNote}: AssetSummaryCardProps) {
    const profitColor = totalEvltPl > 0 ? 'error.main' : totalEvltPl < 0 ? 'info.main' : 'text.primary';

    return (
        <Card variant="outlined" sx={{mb: 3}}>
            <CardContent>
                <Typography variant="body2" sx={{color: 'text.secondary', mb: 0.5}}>
                    총 자산{coinNote}
                </Typography>
                <Typography variant="h4" sx={{fontWeight: 700, mb: 2}}>
                    {loading ? <Skeleton width="40%"/> : <BlindText>{totalAsset.toLocaleString()}원</BlindText>}
                </Typography>

                <Divider sx={{mb: 2}}/>

                <Stack direction="row" spacing={4} divider={<Divider orientation="vertical" flexItem/>} sx={{mb: 2}}>
                    <Box>
                        <Typography variant="body2" sx={{color: 'text.secondary'}}>총 평가금액</Typography>
                        <Typography variant="body1" sx={{fontWeight: 600}}>
                            {loading ? <Skeleton width={120}/> : <BlindText>{totalEvltAmt.toLocaleString()}원</BlindText>}
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="body2" sx={{color: 'text.secondary'}}>투자 원금</Typography>
                        <Typography variant="body1" sx={{fontWeight: 600}}>
                            {loading ? <Skeleton width={120}/> : <BlindText>{totalPurAmt.toLocaleString()}원</BlindText>}
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="body2" sx={{color: 'text.secondary'}}>총 수익</Typography>
                        <Typography variant="body1" sx={{fontWeight: 600, color: loading ? undefined : profitColor}}>
                            {loading ? <Skeleton width={180}/> : <BlindText>{totalEvltPl > 0 ? '+' : ''}{totalEvltPl.toLocaleString()}원 ({Number(totalPrftRt) > 0 ? '+' : ''}{totalPrftRt}%)</BlindText>}
                        </Typography>
                    </Box>
                </Stack>

                <Divider sx={{mb: 2}}/>

                <Stack direction="row" spacing={4} divider={<Divider orientation="vertical" flexItem/>}>
                    <Box>
                        <Typography variant="body2" sx={{color: 'text.secondary'}}>원화</Typography>
                        <Typography variant="body1" sx={{fontWeight: 600}}>
                            {loading ? <Skeleton width={120}/> : <BlindText>{totalCashKrw.toLocaleString()}원</BlindText>}
                        </Typography>
                    </Box>
                    {!loading && totalCashUsd != null && (
                        <Box>
                            <Typography variant="body2" sx={{color: 'text.secondary'}}>달러</Typography>
                            <Typography variant="body1" sx={{fontWeight: 600}}>
                                <BlindText>{`$${Number(totalCashUsd).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`}</BlindText>
                            </Typography>
                        </Box>
                    )}
                </Stack>
            </CardContent>
        </Card>
    );
}
