import {FormEvent, useState} from "react";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import {DateTimeFields} from "./ChartDateJumpDialog.tsx";
import {CoordinateChange, CoordinatePoint, dateValue, parsePriceInput, timeOf, timeValue} from "./chartInput.ts";

interface PointFields {
    date: string,
    time: string,
    price: string,
}

interface CoordinateFieldsProps {
    points: CoordinatePoint[],
    withTime: boolean,
    formatPrice: (price: number) => string,
    onApply: (changes: CoordinateChange[]) => void,
    onClose: () => void,
}

/** 창의 내용. 창이 열릴 때마다 새로 만들어져, 칸이 도형의 지금 자리로 시작한다. */
const CoordinateFields = ({points, withTime, formatPrice, onApply, onClose}: CoordinateFieldsProps) => {
    // 열 때의 값. 창이 떠 있는 동안 도형이 바깥에서 옮겨져도(다른 차트에서 끌기 등) 고친 칸을 가리는 기준은 그대로 둔다.
    const [initial] = useState<PointFields[]>(() => points.map(point => ({
        date: dateValue(point.time),
        time: timeValue(point.time),
        price: point.price === null ? '' : formatPrice(point.price),
    })));
    const [fields, setFields] = useState(initial);
    const [errors, setErrors] = useState<{ date: string, price: string }[]>(points.map(() => ({date: '', price: ''})));
    const edit = (order: number, change: Partial<PointFields>) => {
        setFields(previous => previous.map((item, index) => index === order ? {...item, ...change} : item));
        setErrors(previous => previous.map((item, index) => index === order ? {date: '', price: ''} : item));
    };

    /**
     * 고친 칸만 읽어 넘긴다. 칸에는 반올림한 가격과 분 단위 시각이 보이므로, 고치지 않은 칸까지 다시 읽으면
     * 열었다 적용만 해도 점이 옮겨진다.
     */
    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        const nextErrors = points.map(() => ({date: '', price: ''}));
        const changes = fields.map((field, order): CoordinateChange => {
            const start = initial[order];
            const timeEdited = field.date !== start.date || (withTime && field.time !== start.time);
            // 분봉에서 시각 칸을 비우면 그날 0시로 보지 않고 다시 묻는다(실수로 지운 것과 구분할 수 없으므로)
            const time = timeEdited && !(withTime && field.time === '') ? timeOf(field.date, field.time, withTime, 'start') : null;
            if (timeEdited && time === null) nextErrors[order].date = withTime && field.time === '' && field.date !== ''
                ? '시각을 입력해 주세요.' : '날짜를 입력해 주세요.';
            const priceEdited = points[order].price !== null && field.price !== start.price;
            const price = priceEdited ? parsePriceInput(field.price) : null;
            if (priceEdited && price === null) nextErrors[order].price = '0보다 큰 숫자를 입력해 주세요.';
            return {time, price};
        });
        if (nextErrors.some(error => error.date || error.price)) {
            setErrors(nextErrors);
            return;
        }
        onApply(changes);
    };

    return (
        <form onSubmit={handleSubmit} noValidate>
            <DialogContent>
                <Stack spacing={2.5} sx={{pt: 1}}>
                    {points.map((point, order) => (
                        <Stack key={order} spacing={1}>
                            <Typography variant="subtitle2">{point.label}</Typography>
                            <DateTimeFields
                                label="날짜"
                                withTime={withTime}
                                date={fields[order].date}
                                time={fields[order].time}
                                error={errors[order].date}
                                autoFocus={order === 0}
                                onDateChange={date => edit(order, {date})}
                                onTimeChange={time => edit(order, {time})}
                            />
                            {point.price !== null && (
                                <TextField
                                    label="가격"
                                    size="small"
                                    fullWidth
                                    value={fields[order].price}
                                    onChange={event => edit(order, {price: event.target.value})}
                                    onFocus={event => event.target.select()}
                                    error={errors[order].price !== ''}
                                    helperText={errors[order].price || undefined}
                                    slotProps={{htmlInput: {inputMode: 'decimal'}}}
                                />
                            )}
                        </Stack>
                    ))}
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>취소</Button>
                <Button type="submit" variant="contained">적용</Button>
            </DialogActions>
        </form>
    );
};

interface ChartDrawingCoordinatesDialogProps {
    drawingId: string | null,       // null 이면 닫혀 있다
    points: CoordinatePoint[],      // 그 도형의 점들 (coordinatePointsOf)
    withTime: boolean,              // 분봉이면 시각도 받는다
    formatPrice: (price: number) => string,     // 칸에 채울 가격 표기 (차트 가격 라벨과 같은 자릿수)
    // 적용: 점 순서대로 바꾼 것. 잠긴 도형이면 받는 쪽이 거절하고 알린다(창은 그대로 둔다)
    onApply: (changes: CoordinateChange[]) => void,
    onClose: () => void,
}

/**
 * 그린 도형의 점을 날짜(분봉은 시각까지)와 가격으로 고치는 창. "적용"을 누르면 한 번에 반영하고(실행 취소 한 번으로 되돌린다),
 * 취소하면 그대로 둔다. 트레이딩뷰의 좌표 탭은 캔들 순번(Bar #)과 가격을 받지만, 우리 도형은 점을 캔들 시각으로 저장해
 * 과거 구간을 받으면 순번이 달라지므로 날짜로 받는다. 자석은 직접 넣은 값에 쓰지 않는다.
 */
const ChartDrawingCoordinatesDialog = ({drawingId, points, withTime, formatPrice, onApply, onClose}: ChartDrawingCoordinatesDialogProps) => {
    const open = drawingId !== null && points.length > 0;
    // 보이는 내용. 닫히는 동안에도 칸이 남아 있게 들고 있다가 다 닫히면 비운다. 열 때마다 새 순번으로 칸을 새로 만든다.
    const [shown, setShown] = useState<{ order: number, points: CoordinatePoint[] } | null>(null);
    const [wasOpen, setWasOpen] = useState(false);
    if (open !== wasOpen) {
        setWasOpen(open);
        if (open) setShown(previous => ({order: (previous?.order ?? 0) + 1, points}));
    }
    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="xs"
            fullWidth
            slotProps={{transition: {onExited: () => setShown(null)}}}
        >
            <DialogTitle>좌표</DialogTitle>
            {shown && (
                <CoordinateFields
                    key={shown.order}
                    points={shown.points}
                    withTime={withTime}
                    formatPrice={formatPrice}
                    onApply={onApply}
                    onClose={onClose}
                />
            )}
        </Dialog>
    );
};

export default ChartDrawingCoordinatesDialog;
