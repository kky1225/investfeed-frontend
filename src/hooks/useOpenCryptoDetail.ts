import {useCallback} from "react";
import {useNavigate} from "react-router-dom";
import {useAlert} from "../context/AlertContext.tsx";

/** 어느 마켓에도 없는 코인의 안내 문구 */
export const NO_COIN_MARKET_MESSAGE = '시세가 없는 코인이라 상세 화면을 열 수 없습니다.';

/** 코인 상세 화면을 연다. 어느 마켓에도 없는 코인은 안내만 띄운다 */
export function useOpenCryptoDetail() {
    const navigate = useNavigate();
    const showAlert = useAlert();

    return useCallback((market: string, noMarket?: boolean) => {
        if (noMarket) {
            showAlert(NO_COIN_MARKET_MESSAGE, 'info');
            return;
        }
        navigate(`/crypto/detail/${market}`);
    }, [navigate, showAlert]);
}
