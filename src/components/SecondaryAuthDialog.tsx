import {useEffect, useRef, useState} from 'react';
import {useMutation} from '@tanstack/react-query';
import {useNavigate} from 'react-router-dom';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import CloseIcon from '@mui/icons-material/Close';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import SecurityKeypad from './SecurityKeypad';
import {logout, verifySecondaryPassword} from '../api/auth/AuthApi';
import {
    isSecondaryPasswordSuspended, SECONDARY_PASSWORD_SUSPENDED_MESSAGE, useSecondaryPasswordSuspended,
    wrongSecondaryPasswordMessage,
} from './secondaryPasswordAttempts';
import {requireOk} from '../lib/apiResponse';
import {useAuth} from '../context/AuthContext';

const NOT_SET_CODE = 'AUTH_4041';   // 2차 비밀번호가 없다는 서버 코드

interface SecondaryAuthDialogProps {
    open: boolean;
    // not-set: 2차 비밀번호가 없다. 로그인 도중에만 만들 수 있으므로 다시 로그인하라고 안내한다(관리자가 초기화한 직후 등)
    mode: 'not-set' | 'verify';
    onSuccess: () => void;
    onClose: () => void;
}

export default function SecondaryAuthDialog({open, mode, onSuccess, onClose}: SecondaryAuthDialogProps) {
    const [error, setError] = useState('');
    const [key, setKey] = useState(0);
    // 인증 창을 띄운 뒤 서버가 2차 비밀번호가 없다고 답했다(그 사이 관리자가 초기화). 다시 로그인 안내로 바꾼다
    const [becameNotSet, setBecameNotSet] = useState(false);
    const showNotSet = mode === 'not-set' || becameNotSet;
    const {clearAuth} = useAuth();
    const navigate = useNavigate();
    // 여러 번 틀려 2차 비밀번호가 정지된 상태인지. 창을 열 때 서버에 묻고, 입력하다 정지되면 그때 바뀐다.
    const [suspended, markSuspended] = useSecondaryPasswordSuspended(open, mode === 'verify');
    const closeWhenSettled = useRef(false);   // 확인 중에 닫아 달라는 요청이 와서, 실패로 끝나면 닫아야 하는지

    /** 확인 중에 닫아 달라는 요청이 왔으면 닫고 true. 결과를 기다린 쪽은 취소를 받는다 */
    const closeIfRequested = () => {
        if (!closeWhenSettled.current) return false;
        closeWhenSettled.current = false;
        resetState();
        onClose();
        return true;
    };

    const resetState = () => {
        setError('');
        setBecameNotSet(false);
        setKey(prev => prev + 1);
    };

    const verifyMutation = useMutation({
        mutationFn: async (code: string) => {
            requireOk(await verifySecondaryPassword({password: code}), '2차 비밀번호 인증');
        },
        onSuccess: () => {
            closeWhenSettled.current = false;
            resetState();
            onSuccess();
        },
        onError: (err: unknown) => {
            console.error(err);
            if (closeIfRequested()) return;
            if ((err as { response?: { data?: { code?: string } } }).response?.data?.code === NOT_SET_CODE) {
                setBecameNotSet(true);
                return;
            }
            if (isSecondaryPasswordSuspended(err)) {
                markSuspended();
            } else {
                // 틀렸으면 서버가 남은 횟수까지 적어 준 문구를 그대로 보여 준다. 틀린 것이 아닌 실패(서버 오류 등)는 따로 안내한다.
                setError(wrongSecondaryPasswordMessage(err) ?? '2차 비밀번호를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.');
            }
            setKey(prev => prev + 1);
        },
    });

    const loading = verifyMutation.isPending;

    const handleVerify = (code: string) => {
        setError('');
        verifyMutation.mutate(code);
    };

    const handleClose = () => {
        // 확인 중에 닫으면 취소로 처리된 뒤 확인 결과로 성공이 한 번 더 불린다. 끝날 때까지 닫지 않는다.
        if (loading) return;
        resetState();
        onClose();
    };

    // 다시 로그인: 창을 닫아(기다리던 요청은 취소) 로그아웃하고 로그인 화면으로 간다. 서버 오류여도 화면 상태는 비운다
    const handleRelogin = async () => {
        handleClose();
        try {
            await logout();
        } catch (err) {
            console.error(err);
        } finally {
            clearAuth();
            navigate('/login');
        }
    };

    // 창을 띄운 화면을 벗어나 닫아 달라는 요청(dismissSecondaryAuth). 사용자가 닫은 것과 같은 길로 닫는다.
    // 확인 중이면 결과를 기다린다: 성공이면 그대로 통과시키고, 실패면 그때 닫는다
    const dismiss = () => {
        if (loading) {
            closeWhenSettled.current = true;
            return;
        }
        handleClose();
    };
    const dismissRef = useRef(dismiss);
    useEffect(() => {
        dismissRef.current = dismiss;
    });
    useEffect(() => {
        const listener = () => dismissRef.current();
        window.addEventListener('hide-secondary-auth', listener);
        return () => window.removeEventListener('hide-secondary-auth', listener);
    }, []);

    return (
        <Dialog open={open} onClose={handleClose} maxWidth="xs" fullWidth>
            <IconButton size="small" onClick={handleClose} title="닫기" sx={{position: 'absolute', top: 8, right: 8}}>
                <CloseIcon fontSize="small"/>
            </IconButton>
            <Box sx={{display: 'flex', flexDirection: 'column', alignItems: 'center', pt: 3}}>
                <Box sx={{
                    width: 48, height: 48, borderRadius: '50%',
                    bgcolor: 'primary.light', display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 1
                }}>
                    <LockOutlinedIcon sx={{color: 'primary.contrastText'}}/>
                </Box>
            </Box>
            <DialogTitle sx={{textAlign: 'center', pb: 0.5}}>
                {showNotSet ? '2차 비밀번호 설정 필요' : '2차 비밀번호 인증'}
            </DialogTitle>
            <DialogContent>
                {showNotSet ? (
                    <>
                        <DialogContentText sx={{textAlign: 'center', mb: 2}}>
                            2차 비밀번호가 설정되지 않았습니다. 다시 로그인하면 로그인 과정에서 설정할 수 있습니다.
                        </DialogContentText>
                        <Button fullWidth variant="contained" onClick={handleRelogin}>다시 로그인</Button>
                    </>
                ) : (
                    <>
                        <DialogContentText sx={{textAlign: 'center', mb: 2}}>관리 기능에 접근하려면 2차 비밀번호를 입력하세요.</DialogContentText>
                        {suspended && <Alert severity="error" sx={{mb: 2}}>{SECONDARY_PASSWORD_SUSPENDED_MESSAGE}</Alert>}
                        {!suspended && error && <Alert severity="error" sx={{mb: 2}}>{error}</Alert>}
                        {/* 정지된 상태에서도 입력 칸은 막지 않고 안내만 한다(입력하면 서버가 거부한다). */}
                        <SecurityKeypad key={key} onComplete={handleVerify} disabled={loading}/>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
