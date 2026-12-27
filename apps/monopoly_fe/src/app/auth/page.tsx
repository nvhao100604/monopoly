'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { apiService, ApiRequestError } from '@/game/services/api.service';
import { broadcastTabEvent, subscribeTabEvents } from '@/game/utils/tabSync';
import { useViewportMode } from '@/game/hooks/useViewportMode';
import { Dices, Send, CheckCircle2, ArrowLeft, RotateCw } from 'lucide-react';

type AuthStep = 'email' | 'otp';

export default function AuthPage() {
  const router = useRouter();
  const { isMobileLandscape, isTouch } = useViewportMode();
  const [authStep, setAuthStep] = useState<AuthStep>('email');

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);

  // Nếu đã có JWT hợp lệ → redirect ngay sang lobby (chỉ xóa JWT khi lỗi 401/403, không xóa khi lỗi mạng tạm thời)
  useEffect(() => {
    const token = localStorage.getItem('monopoly_jwt');
    if (!token) return;
    apiService
      .getMe()
      .then(() => router.replace('/lobby'))
      .catch((err: unknown) => {
        if (
          err instanceof ApiRequestError &&
          (err.status === 401 || err.status === 403)
        ) {
          localStorage.removeItem('monopoly_jwt');
        }
      });
  }, [router]);

  // Đồng bộ đa tab: nếu người dùng vừa đăng nhập hoặc vào phòng ở tab khác thì tự chuyển trang ngay
  useEffect(() => {
    return subscribeTabEvents((event) => {
      if (event.type === 'AUTH_LOGIN') {
        router.replace('/lobby');
      } else if (event.type === 'ROOM_JOINED') {
        const serialized = JSON.stringify({
          sessionId: event.sessionId,
          playerId: event.playerId,
          role: event.role,
        });
        sessionStorage.setItem('monopoly_session', serialized);
        router.replace('/game');
      }
    });
  }, [router]);

  // Đếm ngược resend OTP
  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const handleSendOtp = async () => {
    if (!email || !email.includes('@')) {
      setError('Vui lòng nhập email hợp lệ');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await apiService.sendOtp(email);
      setAuthStep('otp');
      setCountdown(60);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message || 'Không thể gửi OTP');
    }
    setLoading(false);
  };

  const handleVerifyOtp = async () => {
    if (!otp || otp.length !== 6) {
      setError('Vui lòng nhập mã OTP 6 số');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await apiService.verifyOtp(email, otp);
      localStorage.setItem('monopoly_jwt', result.access_token);
      broadcastTabEvent({ type: 'AUTH_LOGIN', token: result.access_token });
      router.replace('/lobby');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      setError(message || 'OTP không đúng');
    }
    setLoading(false);
  };

  return (
    <main
      className="h-dvh w-screen overflow-y-auto custom-scrollbar bg-gradient-to-br from-sky-400 via-blue-500 to-indigo-600 flex"
      style={{
        paddingTop: 'max(12px, var(--safe-top))',
        paddingBottom: 'max(12px, var(--safe-bottom))',
        paddingLeft: 'max(16px, var(--safe-left))',
        paddingRight: 'max(16px, var(--safe-right))',
      }}
    >
      <div
        className={`m-auto bg-white/95 text-slate-900 shadow-[0_20px_50px_rgba(0,0,0,0.2)] w-full border-4 border-white/60 backdrop-blur-md relative overflow-hidden ${
          isMobileLandscape
            ? 'max-w-md p-4 rounded-2xl'
            : 'max-w-sm p-6 sm:p-8 rounded-3xl'
        }`}
      >
        {/* Cartoonish background glow accent */}
        <div className="absolute -top-20 -right-20 w-40 h-40 bg-emerald-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-20 -left-20 w-40 h-40 bg-amber-400/20 rounded-full blur-3xl pointer-events-none" />

        {/* Logo Header */}
        <div
          className={`relative z-10 ${
            isMobileLandscape
              ? 'flex items-center gap-3 mb-3'
              : 'text-center mb-6 sm:mb-8'
          }`}
        >
          <div
            className={`bg-gradient-to-tr from-emerald-500 via-emerald-400 to-amber-400 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30 border-2 border-white shrink-0 ${
              isMobileLandscape ? 'w-11 h-11' : 'w-16 h-16 mx-auto mb-3'
            }`}
          >
            <Dices
              className={`${
                isMobileLandscape ? 'w-6 h-6' : 'w-8 h-8'
              } text-white drop-shadow-md`}
            />
          </div>
          <div>
            <h1
              className={`${
                isMobileLandscape ? 'text-xl' : 'text-3xl'
              } font-display font-black text-slate-900 tracking-wide uppercase drop-shadow-sm leading-tight`}
            >
              Monopoly
            </h1>
            <p className="text-slate-500 text-xs mt-0.5 font-bold tracking-wider uppercase">
              Đăng nhập chơi Realtime
            </p>
          </div>
        </div>

        {error && (
          <div
            className={`bg-red-100 border-2 border-red-400 text-red-700 text-sm rounded-2xl font-bold animate-shake ${
              isMobileLandscape ? 'px-3 py-2 mb-3 text-xs' : 'px-4 py-3 mb-5'
            }`}
          >
            {error}
          </div>
        )}

        {authStep === 'email' ? (
          <div className={`${isMobileLandscape ? 'space-y-2.5' : 'space-y-4'} relative z-10`}>
            <div>
              <label className="text-slate-600 text-xs font-extrabold mb-1.5 block uppercase tracking-widest">
                Email của bạn
              </label>
              <input
                id="email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendOtp()}
                placeholder="ten@example.com"
                className={`w-full bg-sky-50/80 border-2 border-sky-200 rounded-2xl px-4 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all placeholder:text-slate-400 font-medium ${
                  isMobileLandscape ? 'py-2.5' : 'py-3.5'
                }`}
                autoFocus={!isTouch}
              />
            </div>
            <button
              id="send-otp-btn"
              onClick={handleSendOtp}
              disabled={loading}
              className={`btn-3d-base btn-3d-emerald w-full gap-2 ${
                isMobileLandscape ? 'py-2.5 text-sm' : 'py-4 text-base'
              }`}
            >
              <Send className="w-4 h-4" />
              {loading ? 'ĐANG GỬI...' : 'GỬI MÃ OTP'}
            </button>
            <p className="text-slate-500 text-xs text-center leading-relaxed font-medium">
              Tài khoản sẽ được tự động tạo nếu là lần đầu đăng nhập.
            </p>
          </div>
        ) : (
          <div className={`${isMobileLandscape ? 'space-y-2.5' : 'space-y-4'} relative z-10`}>
            <div>
              <label className="text-slate-600 text-xs font-extrabold mb-1.5 block uppercase tracking-widest truncate">
                Mã OTP (đã gửi đến {email})
              </label>
              <input
                id="otp-input"
                type="text"
                inputMode="numeric"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                onKeyDown={(e) => e.key === 'Enter' && handleVerifyOtp()}
                placeholder="_ _ _ _ _ _"
                maxLength={6}
                className={`w-full bg-sky-50/80 border-2 border-sky-200 rounded-2xl px-4 text-amber-600 text-center font-display tracking-widest focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-all font-bold ${
                  isMobileLandscape ? 'py-2 text-xl' : 'py-3.5 text-2xl'
                }`}
                autoFocus={!isTouch}
              />
              {!isMobileLandscape && (
                <p className="text-slate-500 text-xs mt-2 font-medium">
                  Mã OTP có hiệu lực trong 5 phút.
                </p>
              )}
            </div>

            <button
              id="verify-otp-btn"
              onClick={handleVerifyOtp}
              disabled={loading || otp.length !== 6}
              className={`btn-3d-base btn-3d-gold w-full gap-2 ${
                isMobileLandscape ? 'py-2.5 text-sm' : 'py-4 text-base'
              }`}
            >
              <CheckCircle2 className="w-5 h-5" />
              {loading ? 'ĐANG XÁC THỰC...' : 'XÁC NHẬN'}
            </button>

            <div className="flex items-center justify-between pt-1">
              <button
                onClick={() => { setAuthStep('email'); setOtp(''); setError(''); }}
                className="text-slate-500 hover:text-slate-900 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Đổi email
              </button>
              <button
                id="resend-otp-btn"
                onClick={handleSendOtp}
                disabled={countdown > 0 || loading}
                className="text-emerald-600 hover:text-emerald-700 text-xs font-bold transition-colors cursor-pointer disabled:text-slate-400 disabled:cursor-not-allowed flex items-center gap-1"
              >
                <RotateCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                {countdown > 0 ? `Gửi lại (${countdown}s)` : 'Gửi lại OTP'}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
