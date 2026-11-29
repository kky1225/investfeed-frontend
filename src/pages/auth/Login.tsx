import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CssBaseline from '@mui/material/CssBaseline';
import FormLabel from '@mui/material/FormLabel';
import FormControl from '@mui/material/FormControl';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import MuiCard from '@mui/material/Card';
import Alert from '@mui/material/Alert';
import CircularProgress from '@mui/material/CircularProgress';
import { styled } from '@mui/material/styles';

import ColorModeSelect from "../../components/ColorModeSelect.tsx";
import AppTheme from "../../components/AppTheme.tsx";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useMutation } from "@tanstack/react-query";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext.tsx";
import { login, setupSecondaryPasswordOnLogin, totpSetup, totpVerify } from "../../api/auth/AuthApi.ts";
import type { LoginReq, TokenRes, TotpVerifyReq } from "../../type/AuthType.ts";
import { requireOk } from "../../lib/apiResponse.ts";
import SecurityKeypad from "../../components/SecurityKeypad.tsx";

// secondary-setup: 2차 비밀번호가 없는 회원은 TOTP 인증 뒤 여기서 만들어야 로그인된다
type LoginStep = 'credentials' | 'totp-setup' | 'totp-verify' | 'secondary-setup';

const SECONDARY_SETUP_SECONDS = 600;   // 2차 비밀번호 설정 10분 (서버의 사전 인증 쿠키와 같다)

const Card = styled(MuiCard)(({ theme }) => ({
    display: 'flex',
    flexDirection: 'column',
    alignSelf: 'center',
    width: '100%',
    padding: theme.spacing(4),
    gap: theme.spacing(2),
    margin: 'auto',
    [theme.breakpoints.up('sm')]: {
        maxWidth: '450px',
    },
    boxShadow:
        'hsla(220, 30%, 5%, 0.05) 0px 5px 15px 0px, hsla(220, 25%, 10%, 0.05) 0px 15px 35px -5px',
    ...theme.applyStyles('dark', {
        boxShadow:
            'hsla(220, 30%, 5%, 0.5) 0px 5px 15px 0px, hsla(220, 25%, 10%, 0.08) 0px 15px 35px -5px',
    }),
}));

const SignInContainer = styled(Stack)(({ theme }) => ({
    height: 'calc((1 - var(--template-frame-height, 0)) * 100dvh)',
    minHeight: '100%',
    padding: theme.spacing(2),
    [theme.breakpoints.up('sm')]: {
        padding: theme.spacing(4),
    },
    '&::before': {
        content: '""',
        display: 'block',
        position: 'absolute',
        zIndex: -1,
        inset: 0,
        backgroundImage:
            'radial-gradient(ellipse at 50% 50%, hsl(210, 100%, 97%), hsl(0, 0%, 100%))',
        backgroundRepeat: 'no-repeat',
        ...theme.applyStyles('dark', {
            backgroundImage:
                'radial-gradient(at 50% 50%, hsla(210, 100%, 16%, 0.5), hsl(220, 30%, 5%))',
        }),
    },
}));

export default function Login(props: { disableCustomTheme?: boolean }) {
    const [loginId, setLoginId] = useState('');
    const [password, setPassword] = useState('');
    const [loginIdError, setLoginIdError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [errorMessage, setErrorMessage] = useState('');
    const [lockRemainingSeconds, setLockRemainingSeconds] = useState(0);
    const lockTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const [step, setStep] = useState<LoginStep>('credentials');
    const [totpCode, setTotpCode] = useState('');
    const [totpCodeError, setTotpCodeError] = useState('');
    const [qrCodeImage, setQrCodeImage] = useState('');
    const [remainingSeconds, setRemainingSeconds] = useState(0);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const [secondaryFirstInput, setSecondaryFirstInput] = useState('');   // 확인 입력과 비교할 첫 입력. 비어 있으면 첫 입력 차례
    const [keypadKey, setKeypadKey] = useState(0);                       // 바꾸면 숫자판을 비우고 숫자 배치를 새로 섞는다

    const { setAuth, isAuthenticated, isInitialized, defaultPath } = useAuth();
    const navigate = useNavigate();

    const clearLockTimer = useCallback(() => {
        if (lockTimerRef.current) {
            clearInterval(lockTimerRef.current);
            lockTimerRef.current = null;
        }
    }, []);

    const startLockTimer = useCallback((seconds: number) => {
        clearLockTimer();
        setLockRemainingSeconds(seconds);
        lockTimerRef.current = setInterval(() => {
            setLockRemainingSeconds(prev => {
                if (prev <= 1) {
                    clearLockTimer();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    }, [clearLockTimer]);

    const clearTimer = useCallback(() => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const startTimer = useCallback((seconds: number) => {
        clearTimer();
        setRemainingSeconds(seconds);
        timerRef.current = setInterval(() => {
            setRemainingSeconds(prev => {
                if (prev <= 1) {
                    clearTimer();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);
    }, [clearTimer]);

    // 카운트다운 만료 시 자동으로 credentials step 으로 복귀 — render 중 비교 패턴
    const expiryKey = `${remainingSeconds === 0}|${step}`;
    const [prevExpiryKey, setPrevExpiryKey] = useState('');
    if (expiryKey !== prevExpiryKey) {
        setPrevExpiryKey(expiryKey);
        if (remainingSeconds === 0 && step !== 'credentials') {
            setStep('credentials');
            setTotpCode('');
            setQrCodeImage('');
            setSecondaryFirstInput('');
            setErrorMessage('인증 시간이 만료되었습니다. 다시 로그인해주세요.');
        }
    }

    /** 처음 단계(아이디·비밀번호)로 돌아가 안내를 띄운다. 사전 인증이 끝나 다시 로그인해야 할 때 */
    const backToCredentials = (message: string) => {
        clearTimer();
        setStep('credentials');
        setTotpCode('');
        setQrCodeImage('');
        setSecondaryFirstInput('');
        setErrorMessage(message);
    };

    /** 토큰을 받았다. 로그인 상태로 바꾸고 첫 화면(비밀번호 변경 주기가 지났으면 변경 화면)으로 간다 */
    const finishLogin = (token: TokenRes) => {
        clearTimer();
        setAuth(
            { loginId, nickname: token.nickname, email: token.email, role: token.role, secondaryPasswordEnabled: token.secondaryPasswordEnabled, permissions: token.permissions ?? [] },
            token.passwordChangeRequired,
            token.defaultPath,
        );
        if (token.passwordChangeRequired) {
            navigate('/settings/change-password');
        } else {
            navigate(token.defaultPath ?? '/');
        }
    };

    useEffect(() => () => { clearTimer(); clearLockTimer(); }, [clearTimer, clearLockTimer]);

    const validate = () => {
        let valid = true;
        if (!loginId.trim()) {
            setLoginIdError('아이디를 입력해주세요.');
            valid = false;
        } else {
            setLoginIdError('');
        }
        if (!password || password.length < 4) {
            setPasswordError('비밀번호를 4자 이상 입력해주세요.');
            valid = false;
        } else {
            setPasswordError('');
        }
        return valid;
    };

    const totpSetupMutation = useMutation({
        mutationFn: async () =>
            requireOk(await totpSetup(), 'TOTP 설정'),
        onSuccess: (setup) => {
            if (setup) setQrCodeImage(setup.qrCodeImage);
            setStep('totp-setup');
        },
        onError: (err) => {
            console.error(err);
            setErrorMessage('TOTP 설정에 실패했습니다.');
        },
    });

    const loginMutation = useMutation({
        mutationFn: async (req: LoginReq) =>
            requireOk(await login(req), '로그인'),
        onSuccess: (preAuth) => {
            if (!preAuth) return;
            if (preAuth.totpSetupRequired) {
                startTimer(600); // 등록 10분
                totpSetupMutation.mutate();
            } else {
                startTimer(300); // 인증 5분
                setStep('totp-verify');
            }
        },
        onError: (err: unknown) => {
            console.error(err);
            const axiosErr = err as { response?: { data?: { code?: string; message?: string; result?: { lockRemainingSeconds?: number } } } };
            const code = axiosErr.response?.data?.code;
            const lockSeconds = axiosErr.response?.data?.result?.lockRemainingSeconds;
            switch (code) {
                case 'AUTH_4011':
                    setErrorMessage('아이디 또는 비밀번호가 올바르지 않습니다.');
                    break;
                case 'AUTH_4012':
                case 'AUTH_4013':
                    if (lockSeconds && lockSeconds > 0) {
                        startLockTimer(lockSeconds);
                    } else {
                        setErrorMessage(axiosErr.response?.data?.message ?? '계정이 잠금된 상태입니다.');
                    }
                    break;
                case 'AUTH_4014':
                    setErrorMessage('계정이 영구 잠금되었습니다. 관리자에게 문의하세요.');
                    break;
                default:
                    setErrorMessage('로그인에 실패했습니다.');
            }
        },
    });

    const totpVerifyMutation = useMutation({
        mutationFn: async (req: TotpVerifyReq) =>
            requireOk(await totpVerify(req), 'TOTP 인증'),
        onSuccess: (verify) => {
            if (!verify) return;
            if (verify.secondaryPasswordSetupRequired) {
                startTimer(SECONDARY_SETUP_SECONDS);
                setSecondaryFirstInput('');
                setKeypadKey(prev => prev + 1);
                setStep('secondary-setup');
                return;
            }
            if (verify.token) finishLogin(verify.token);
        },
        onError: (err: unknown) => {
            console.error(err);
            const axiosErr = err as {
                response?: {
                    data?: {
                        code?: string;
                        message?: string;
                        result?: { lockRemainingSeconds?: number; remainingAttempts?: number };
                    };
                };
            };
            const code = axiosErr.response?.data?.code;

            switch (code) {
                case 'AUTH_4031': {
                    const remaining = axiosErr.response?.data?.result?.remainingAttempts;
                    setErrorMessage(remaining != null
                        ? `인증 코드가 올바르지 않습니다. (계정 잠금까지 ${remaining}회 남음)`
                        : '인증 코드가 올바르지 않습니다.');
                    setTotpCode('');
                    break;
                }
                case 'AUTH_4032':
                    backToCredentials('인증 시간이 만료되었습니다. 다시 로그인해주세요.');
                    break;
                case 'AUTH_4012':
                case 'AUTH_4013': {
                    const lockSeconds = axiosErr.response?.data?.result?.lockRemainingSeconds;
                    backToCredentials('');
                    if (lockSeconds && lockSeconds > 0) {
                        startLockTimer(lockSeconds);
                    } else {
                        setErrorMessage(axiosErr.response?.data?.message ?? '계정이 잠금된 상태입니다.');
                    }
                    break;
                }
                case 'AUTH_4014':
                    backToCredentials('계정이 영구 잠금되었습니다. 관리자에게 문의하세요.');
                    break;
                default:
                    setErrorMessage('TOTP 인증에 실패했습니다.');
                    setTotpCode('');
            }
        },
    });

    const secondarySetupMutation = useMutation({
        mutationFn: async (password: string) =>
            requireOk(await setupSecondaryPasswordOnLogin({ password }), '2차 비밀번호 설정'),
        onSuccess: (token) => {
            if (token) finishLogin(token);
        },
        onError: (err: unknown) => {
            console.error(err);
            const code = (err as { response?: { data?: { code?: string } } }).response?.data?.code;
            // 서버는 받은 요청마다 설정 대기를 지우므로, 어떤 실패든 같은 로그인으로 다시 보낼 수 없다
            switch (code) {
                case 'AUTH_4032':
                    backToCredentials('인증 시간이 만료되었습니다. 다시 로그인해주세요.');
                    break;
                case 'AUTH_4014':
                    backToCredentials('계정이 영구 잠금되었습니다. 관리자에게 문의하세요.');
                    break;
                case 'AUTH_4045':
                    backToCredentials('2차 비밀번호가 이미 설정되어 있습니다. 다시 로그인해주세요.');
                    break;
                default:
                    backToCredentials('2차 비밀번호 설정에 실패했습니다. 다시 로그인해주세요.');
            }
        },
    });

    const loading = loginMutation.isPending || totpSetupMutation.isPending || totpVerifyMutation.isPending || secondarySetupMutation.isPending;

    const handleLoginSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validate()) return;
        setErrorMessage('');
        const req: LoginReq = { loginId, password };
        loginMutation.mutate(req);
    };

    const handleTotpVerify = (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!totpCode || totpCode.length !== 6) {
            setTotpCodeError('6자리 인증 코드를 입력해주세요.');
            return;
        }
        setTotpCodeError('');
        setErrorMessage('');
        const req: TotpVerifyReq = { code: totpCode };
        totpVerifyMutation.mutate(req);
    };

    // 2차 비밀번호는 두 번 입력해 같을 때만 보낸다 (2차 인증 창의 설정과 같은 방식)
    const handleSecondaryInput = (code: string) => {
        setErrorMessage('');
        setSecondaryFirstInput(code);
        setKeypadKey(prev => prev + 1);
    };

    const handleSecondaryConfirm = (code: string) => {
        if (code !== secondaryFirstInput) {
            setErrorMessage('비밀번호가 일치하지 않습니다. 다시 입력해주세요.');
            setSecondaryFirstInput('');
            setKeypadKey(prev => prev + 1);
            return;
        }
        setErrorMessage('');
        secondarySetupMutation.mutate(code);
    };

    const locked = lockRemainingSeconds > 0;

    const renderCredentialsStep = () => (
        <Box
            component="form"
            onSubmit={handleLoginSubmit}
            noValidate
            sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 2 }}
        >
            {locked && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                    로그인 실패 횟수 초과로 계정이 잠금되었습니다. {formatTime(lockRemainingSeconds)} 후에 다시 시도하세요.
                </Alert>
            )}
            <FormControl>
                <FormLabel htmlFor="loginId">아이디</FormLabel>
                <TextField
                    error={!!loginIdError}
                    helperText={loginIdError}
                    type="text"
                    id="loginId"
                    name="loginId"
                    placeholder="아이디"
                    autoComplete="username"
                    autoFocus
                    required
                    fullWidth
                    variant="outlined"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                />
            </FormControl>
            <FormControl>
                <FormLabel htmlFor="password">비밀번호</FormLabel>
                <TextField
                    error={!!passwordError}
                    helperText={passwordError}
                    type="password"
                    id="password"
                    name="password"
                    placeholder="비밀번호"
                    autoComplete="current-password"
                    required
                    fullWidth
                    variant="outlined"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                />
            </FormControl>
            <Button type="submit" fullWidth variant="contained" disabled={loading}>
                {loading ? '로그인 중...' : 'Sign in'}
            </Button>
        </Box>
    );

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${String(s).padStart(2, '0')}`;
    };

    const renderTotpSetupStep = () => (
        <Box
            component="form"
            onSubmit={handleTotpVerify}
            noValidate
            sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 2 }}
        >
            <Alert severity={remainingSeconds <= 60 ? 'warning' : 'info'}>
                Google Authenticator 앱에서 아래 QR코드를 스캔하세요. ({formatTime(remainingSeconds)})
            </Alert>
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                <img
                    src={qrCodeImage}
                    alt="TOTP QR Code"
                    width={200}
                    height={200}
                />
            </Box>
            <FormControl>
                <FormLabel htmlFor="totpCode">인증 코드</FormLabel>
                <TextField
                    error={!!totpCodeError}
                    helperText={totpCodeError}
                    type="text"
                    id="totpCode"
                    autoComplete="one-time-code"
                    placeholder="6자리 코드 입력"
                    autoFocus
                    required
                    fullWidth
                    variant="outlined"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    slotProps={{ htmlInput: { maxLength: 6, inputMode: 'numeric' } }}
                />
            </FormControl>
            <Button type="submit" fullWidth variant="contained" disabled={loading}>
                {loading ? '인증 중...' : '인증 완료'}
            </Button>
        </Box>
    );

    const renderTotpVerifyStep = () => (
        <Box
            component="form"
            onSubmit={handleTotpVerify}
            noValidate
            sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 2 }}
        >
            <Alert severity={remainingSeconds <= 60 ? 'warning' : 'info'}>
                Google Authenticator 앱에 표시된 6자리 코드를 입력하세요. ({formatTime(remainingSeconds)})
            </Alert>
            <FormControl>
                <FormLabel htmlFor="totpCode">인증 코드</FormLabel>
                <TextField
                    error={!!totpCodeError}
                    helperText={totpCodeError}
                    type="text"
                    id="totpCode"
                    autoComplete="one-time-code"
                    placeholder="6자리 코드 입력"
                    autoFocus
                    required
                    fullWidth
                    variant="outlined"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    slotProps={{ htmlInput: { maxLength: 6, inputMode: 'numeric' } }}
                />
            </FormControl>
            <Button type="submit" fullWidth variant="contained" disabled={loading}>
                {loading ? '인증 중...' : '인증 완료'}
            </Button>
        </Box>
    );

    const renderSecondarySetupStep = () => (
        <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%', gap: 2 }}>
            <Alert severity={remainingSeconds <= 60 ? 'warning' : 'info'}>
                {secondaryFirstInput
                    ? '확인을 위해 한 번 더 입력해주세요.'
                    : '계좌·자산 같은 보호된 화면에 쓸 2차 비밀번호(숫자 6자리)를 설정해주세요.'}
                {` (${formatTime(remainingSeconds)})`}
            </Alert>
            <SecurityKeypad
                key={keypadKey}
                onComplete={secondaryFirstInput ? handleSecondaryConfirm : handleSecondaryInput}
                disabled={loading}
            />
        </Box>
    );

    const getTitle = () => {
        if (step === 'credentials') return 'Sign in';
        if (step === 'totp-setup') return 'TOTP 설정';
        if (step === 'secondary-setup') return secondaryFirstInput ? '2차 비밀번호 확인' : '2차 비밀번호 설정';
        return 'TOTP 인증';
    };

    // 로그인 여부를 서버에 묻는 동안은 그리지 않는다. 이미 로그인했으면 다시 로그인하지 않고 첫 화면으로 보낸다
    // (로그인 중 TOTP 인증을 마친 경우는 아래 onSuccess 가 이동하므로 첫 단계에서만 본다)
    if (!isInitialized) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh">
                <CircularProgress />
            </Box>
        );
    }
    if (isAuthenticated && step === 'credentials') {
        return <Navigate to={defaultPath} replace />;
    }

    return (
        <AppTheme {...props}>
            <CssBaseline enableColorScheme />
            <SignInContainer direction="column" justifyContent="space-between">
                <ColorModeSelect sx={{ position: 'fixed', top: '1rem', right: '1rem' }} />
                <Card variant="outlined">
                    <Typography variant="h5" sx={{ fontWeight: 700, letterSpacing: 1 }}>
                        InvestFeed
                    </Typography>
                    <Typography
                        component="h1"
                        variant="h4"
                        sx={{ width: '100%', fontSize: 'clamp(2rem, 10vw, 2.15rem)' }}
                    >
                        {getTitle()}
                    </Typography>
                    {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
                    {step === 'credentials' && renderCredentialsStep()}
                    {step === 'totp-setup' && renderTotpSetupStep()}
                    {step === 'totp-verify' && renderTotpVerifyStep()}
                    {step === 'secondary-setup' && renderSecondarySetupStep()}
                </Card>
            </SignInContainer>
        </AppTheme>
    );
}
