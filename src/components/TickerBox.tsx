import Typography from '@mui/material/Typography';
import type {SxProps, Theme} from '@mui/material/styles';

/**
 * 미국 종목 제목 옆에 붙이는 티커 칸 (상세 페이지·비서 카드 공통, 2026-12-03).
 * 회색 바탕 네모 — 둥근 칩은 등락률 표시와 헷갈리고, 글씨만으로는 영문 이름(SPY 등)과 경계가 안 보인다.
 * 바탕은 회색 단계 토큰: 라이트 grey.200(카드 흰색과 약 1.3:1), 다크 grey.700(카드와 약 1.8:1).
 * 글자 대비는 라이트 text.secondary 약 5.7:1, 다크 grey.300 약 6.7:1 (본문 기준 4.5:1 이상)
 */
export default function TickerBox({ticker, sx}: { ticker: string; sx?: SxProps<Theme> }) {
    return (
        <Typography
            component="span"
            variant="caption"
            sx={[
                (theme) => ({
                    display: 'inline-block', verticalAlign: 'middle',
                    color: 'text.secondary', bgcolor: 'grey.200',
                    fontWeight: 500, borderRadius: '4px', px: 0.75, lineHeight: 1.6,
                    ...theme.applyStyles('dark', {color: 'grey.300', bgcolor: 'grey.700'}),
                }),
                ...(Array.isArray(sx) ? sx : [sx]),
            ]}
        >
            {ticker}
        </Typography>
    );
}
