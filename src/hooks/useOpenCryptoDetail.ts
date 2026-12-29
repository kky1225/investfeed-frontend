import {useCallback} from "react";
import {useNavigate} from "react-router-dom";
import {useAlert} from "../context/AlertContext.tsx";

/** 코인 상세 화면을 연다. 상세 화면은 원화 마켓만 볼 수 있어, 원화 시세가 없는 코인은 안내만 띄운다 */
export function useOpenCryptoDetail() {
    const navigate = useNavigate();
    const showAlert = useAlert();

    return useCallback((market: string, noKrwMarket?: boolean) => {
        if (noKrwMarket) {
            showAlert('원화 시세가 없는 코인이라 상세 화면을 열 수 없습니다.', 'info');
            return;
        }
        navigate(`/crypto/detail/${market}`);
    }, [navigate, showAlert]);
}
