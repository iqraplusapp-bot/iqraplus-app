import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useApp, type AccountRole } from '../contexts/AppContext';
import type { AppLanguage } from '../lib/i18n';

const AUTH_COPY: Record<
  AppLanguage,
  {
    signInTab: string;
    signUpTab: string;
    signInTitle: string;
    signInSub: string;
    signUpTitle: string;
    signUpSub: string;
    resetTitle: string;
    resetSub: string;
    nameLabel: string;
    namePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    confirmLabel: string;
    confirmPlaceholder: string;
    roleLabel: string;
    forgotLink: string;
    signInBtn: string;
    signUpBtn: string;
    resetBtn: string;
    resetSent: string;
    backToSignIn: string;
    orDivider: string;
    googleBtn: string;
    noAccountPrompt: string;
    goSignUp: string;
    hasAccountPrompt: string;
    goSignIn: string;
    pwdMismatch: string;
    pwdShort: string;
    strengthLabels: [string, string, string];
    closeAria: string;
    roles: Record<AccountRole, string>;
  }
> = {
  id: {
    signInTab: 'Masuk',
    signUpTab: 'Daftar Akun',
    signInTitle: 'Selamat Datang Kembali',
    signInSub: 'Masuk untuk melanjutkan progres belajar dan langsung menuju dashboard iqra+.',
    signUpTitle: 'Buat Akun iqra+',
    signUpSub: 'Daftar gratis untuk sinkronisasi Ta\'lim, Tadarus AI, Tahfidz, dan kelas lintas perangkat.',
    resetTitle: 'Atur Ulang Kata Sandi',
    resetSub: 'Masukkan email terdaftar untuk menerima tautan pemulihan kata sandi.',
    nameLabel: 'Nama Lengkap',
    namePlaceholder: 'Contoh: Ahmad Fauzan',
    emailLabel: 'Alamat Email',
    emailPlaceholder: 'nama@email.com',
    passwordLabel: 'Kata Sandi',
    passwordPlaceholder: 'Minimal 6 karakter',
    confirmLabel: 'Konfirmasi Kata Sandi',
    confirmPlaceholder: 'Ulangi kata sandi',
    roleLabel: 'Peran Utama',
    forgotLink: 'Lupa kata sandi?',
    signInBtn: 'Masuk ke Dashboard',
    signUpBtn: 'Daftar & Mulai Belajar',
    resetBtn: 'Kirim Tautan Reset',
    resetSent: 'Tautan reset telah dikirim. Periksa kotak masuk atau folder spam email Anda.',
    backToSignIn: 'Kembali ke Masuk',
    orDivider: 'atau lanjutkan dengan',
    googleBtn: 'Lanjutkan dengan Google',
    noAccountPrompt: 'Belum punya akun?',
    goSignUp: 'Daftar sekarang',
    hasAccountPrompt: 'Sudah punya akun?',
    goSignIn: 'Masuk di sini',
    pwdMismatch: 'Konfirmasi kata sandi tidak cocok.',
    pwdShort: 'Kata sandi minimal 6 karakter.',
    strengthLabels: ['Lemah', 'Cukup', 'Kuat'],
    closeAria: 'Tutup jendela akun',
    roles: {
      santri: 'Santri',
      guru: 'Guru / Ustadz',
      orangtua: 'Orang Tua',
      institusi: 'Institusi',
    },
  },
  en: {
    signInTab: 'Sign In',
    signUpTab: 'Sign Up',
    signInTitle: 'Welcome Back',
    signInSub: 'Sign in to restore your learning progress and go straight to the iqra+ dashboard.',
    signUpTitle: 'Create Your iqra+ Account',
    signUpSub: 'Register free to sync Ta\'lim, AI Tadarus, Tahfidz, and classes across devices.',
    resetTitle: 'Reset Password',
    resetSub: 'Enter your registered email to receive a password reset link.',
    nameLabel: 'Full Name',
    namePlaceholder: 'e.g. Ahmad Fauzan',
    emailLabel: 'Email Address',
    emailPlaceholder: 'you@email.com',
    passwordLabel: 'Password',
    passwordPlaceholder: 'At least 6 characters',
    confirmLabel: 'Confirm Password',
    confirmPlaceholder: 'Re-enter password',
    roleLabel: 'Primary Role',
    forgotLink: 'Forgot password?',
    signInBtn: 'Sign In to Dashboard',
    signUpBtn: 'Create Account',
    resetBtn: 'Send Reset Link',
    resetSent: 'Reset link sent. Please check your inbox or spam folder.',
    backToSignIn: 'Back to Sign In',
    orDivider: 'or continue with',
    googleBtn: 'Continue with Google',
    noAccountPrompt: 'Don\'t have an account?',
    goSignUp: 'Sign up now',
    hasAccountPrompt: 'Already have an account?',
    goSignIn: 'Sign in here',
    pwdMismatch: 'Password confirmation does not match.',
    pwdShort: 'Password must be at least 6 characters.',
    strengthLabels: ['Weak', 'Fair', 'Strong'],
    closeAria: 'Close account dialog',
    roles: {
      santri: 'Student',
      guru: 'Teacher',
      orangtua: 'Parent',
      institusi: 'Institution',
    },
  },
  ar: {
    signInTab: 'تسجيل الدخول',
    signUpTab: 'إنشاء حساب',
    signInTitle: 'مرحباً بعودتك',
    signInSub: 'سجّل دخولك لمتابعة تقدمك والانتقال مباشرةً إلى لوحة تحكم iqra+.',
    signUpTitle: 'إنشاء حساب iqra+ جديد',
    signUpSub: 'سجّل مجاناً لمزامنة التعليم والتدارس والتحفيظ والفصول عبر أجهزتك.',
    resetTitle: 'إعادة تعيين كلمة المرور',
    resetSub: 'أدخل بريدك الإلكتروني المسجل لاستلام رابط استعادة كلمة المرور.',
    nameLabel: 'الاسم الكامل',
    namePlaceholder: 'مثال: أحمد فوزان',
    emailLabel: 'البريد الإلكتروني',
    emailPlaceholder: 'name@email.com',
    passwordLabel: 'كلمة المرور',
    passwordPlaceholder: '٦ أحرف على الأقل',
    confirmLabel: 'تأكيد كلمة المرور',
    confirmPlaceholder: 'أعد إدخال كلمة المرور',
    roleLabel: 'الدور الأساسي',
    forgotLink: 'نسيت كلمة المرور؟',
    signInBtn: 'الدخول إلى لوحة التحكم',
    signUpBtn: 'إنشاء الحساب',
    resetBtn: 'إرسال رابط الاستعادة',
    resetSent: 'تم إرسال الرابط. يرجى فحص البريد الوارد أو الرسائل غير المرغوب فيها.',
    backToSignIn: 'العودة إلى تسجيل الدخول',
    orDivider: 'أو المتابعة عبر',
    googleBtn: 'المتابعة باستخدام Google',
    noAccountPrompt: 'ليس لديك حساب؟',
    goSignUp: 'سجّل الآن',
    hasAccountPrompt: 'لديك حساب بالفعل؟',
    goSignIn: 'سجّل الدخول هنا',
    pwdMismatch: 'تأكيد كلمة المرور غير متطابق.',
    pwdShort: 'يجب أن تتكون كلمة المرور من ٦ أحرف على الأقل.',
    strengthLabels: ['ضعيفة', 'متوسطة', 'قوية'],
    closeAria: 'إغلاق نافذة الحساب',
    roles: {
      santri: 'طالب',
      guru: 'معلم',
      orangtua: 'ولي أمر',
      institusi: 'مؤسسة',
    },
  },
};

function passwordStrength(pwd: string): 0 | 1 | 2 {
  if (pwd.length < 6) return 0;
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd) || /[0-9]/.test(pwd)) score++;
  if (/[^a-zA-Z0-9]/.test(pwd)) score++;
  if (score >= 2) return 2;
  return 1;
}

export const AuthModal: React.FC = () => {
  const {
    language,
    user,
    authModalOpen,
    authModalMode,
    closeAuthModal,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useApp();

  const c = AUTH_COPY[language];
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(authModalMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<AccountRole>('santri');
  const [showPwd, setShowPwd] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | undefined>(undefined);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setErrorMsg(null);
      setErrorCode(undefined);
      setResetDone(false);
    }
  }, [authModalOpen, authModalMode]);

  // Never show login modal when a user is already authenticated
  useEffect(() => {
    if (user && authModalOpen) {
      closeAuthModal();
    }
  }, [user, authModalOpen, closeAuthModal]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen || user) return null;

  const strength = passwordStrength(password);

  const switchMode = (next: 'signin' | 'signup' | 'reset') => {
    setMode(next);
    setErrorMsg(null);
    setErrorCode(undefined);
    setResetDone(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setErrorCode(undefined);

    if (mode === 'reset') {
      setSubmitting(true);
      const res = await sendPasswordReset(email);
      setSubmitting(false);
      if (res.ok) {
        setResetDone(true);
      } else {
        setErrorMsg(res.message || 'Gagal mengirim tautan reset.');
        setErrorCode(res.errorCode);
      }
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setErrorMsg(c.pwdShort);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(c.pwdMismatch);
        return;
      }
      setSubmitting(true);
      const res = await signUpWithEmail(fullName, email, password, role);
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.message || 'Pendaftaran gagal.');
        setErrorCode(res.errorCode);
      } else {
        setPassword('');
        setConfirmPassword('');
      }
      return;
    }

    setSubmitting(true);
    const res = await signInWithEmail(email, password);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.message || 'Gagal masuk.');
      setErrorCode(res.errorCode);
    } else {
      setPassword('');
    }
  };

  const roleChoices: { id: AccountRole; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'santri', icon: GraduationCap },
    { id: 'guru', icon: Users },
    { id: 'orangtua', icon: UserCheck },
    { id: 'institusi', icon: Building2 },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] shadow-2xl p-6 sm:p-7 space-y-5 my-auto relative">
        <button
          onClick={closeAuthModal}
          aria-label={c.closeAria}
          className="absolute top-4 end-4 w-9 h-9 rounded-full flex items-center justify-center text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Heading */}
        <div className="space-y-1 pe-8">
          <h2 id="auth-modal-title" className="text-xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {mode === 'signin' ? c.signInTitle : mode === 'signup' ? c.signUpTitle : c.resetTitle}
          </h2>
          <p className="text-xs sm:text-[13px] text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">
            {mode === 'signin' ? c.signInSub : mode === 'signup' ? c.signUpSub : c.resetSub}
          </p>
        </div>

        {/* Mode Switcher Tabs (Sign In | Sign Up) */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EDF2EE] dark:bg-[#1B2420]" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              onClick={() => switchMode('signin')}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                mode === 'signin'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
              }`}
            >
              {c.signInTab}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              onClick={() => switchMode('signup')}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                mode === 'signup'
                  ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                  : 'text-[#5E6E66] dark:text-[#8FA097] hover:text-[#17211C] dark:hover:text-[#EEF2EE]'
              }`}
            >
              {c.signUpTab}
            </button>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {mode === 'signup' && (
            <div className="space-y-1">
              <label htmlFor="auth-name" className="block text-xs font-medium text-[#314038] dark:text-[#C4D3CB]">
                {c.nameLabel}
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#7C8C84] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  id="auth-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={100}
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={c.namePlaceholder}
                  className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] ps-10 pe-3.5 py-2.5 text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30 focus:border-[#0F5132]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="block text-xs font-medium text-[#314038] dark:text-[#C4D3CB]">
              {c.emailLabel}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#7C8C84] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={c.emailPlaceholder}
                className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] ps-10 pe-3.5 py-2.5 text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30 focus:border-[#0F5132]"
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#314038] dark:text-[#C4D3CB]">
                  {c.passwordLabel}
                </label>
                {mode === 'signin' && (
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-[11px] font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline"
                  >
                    {c.forgotLink}
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#7C8C84] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                <input
                  id="auth-password"
                  type={showPwd ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={c.passwordPlaceholder}
                  className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] ps-10 pe-10 py-2.5 text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30 focus:border-[#0F5132]"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((p) => !p)}
                  aria-label={showPwd ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="absolute top-1/2 -translate-y-1/2 end-2.5 p-1 text-[#7C8C84] hover:text-[#17211C] dark:hover:text-[#EEF2EE]"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {mode === 'signup' && password.length > 0 && (
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex-1 grid grid-cols-3 gap-1 h-1">
                    {[0, 1, 2].map((lvl) => (
                      <span
                        key={lvl}
                        className={`rounded-full transition-colors ${
                          lvl <= strength
                            ? strength === 0
                              ? 'bg-rose-500'
                              : strength === 1
                                ? 'bg-amber-500'
                                : 'bg-emerald-600'
                            : 'bg-[#E2E8E3] dark:bg-[#232F29]'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-medium text-[#5E6E66] dark:text-[#8FA097]">
                    {c.strengthLabels[strength]}
                  </span>
                </div>
              )}
            </div>
          )}

          {mode === 'signup' && (
            <>
              <div className="space-y-1">
                <label htmlFor="auth-confirm" className="block text-xs font-medium text-[#314038] dark:text-[#C4D3CB]">
                  {c.confirmLabel}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#7C8C84] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
                  <input
                    id="auth-confirm"
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={c.confirmPlaceholder}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] ps-10 pe-3.5 py-2.5 text-sm text-[#17211C] dark:text-[#EEF2EE] focus:outline-none focus:ring-2 focus:ring-[#0F5132]/30 focus:border-[#0F5132]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#314038] dark:text-[#C4D3CB]">{c.roleLabel}</p>
                <div className="grid grid-cols-2 gap-2">
                  {roleChoices.map((rc) => {
                    const Icon = rc.icon;
                    const active = role === rc.id;
                    return (
                      <button
                        key={rc.id}
                        type="button"
                        onClick={() => setRole(rc.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#0F5132] bg-[#E8F1EC] text-[#0F5132] dark:border-[#7BC49A] dark:bg-[#173024] dark:text-[#8AD1A8]'
                            : 'border-[#DCE3DD] dark:border-[#24302A] text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/[0.03] dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{c.roles[rc.id]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {resetDone && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{c.resetSent}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-3 text-xs text-rose-700 dark:text-rose-300 space-y-1.5">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {errorCode === 'auth/email-already-in-use' && (
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className="text-[11px] font-semibold underline ms-6"
                >
                  {c.goSignIn}
                </button>
              )}
              {(errorCode === 'auth/user-not-found' || errorCode === 'auth/invalid-credential') && (
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-[11px] font-semibold underline ms-6"
                >
                  {c.goSignUp}
                </button>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3E26] disabled:opacity-60 transition-colors"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{mode === 'signin' ? c.signInBtn : mode === 'signup' ? c.signUpBtn : c.resetBtn}</span>
          </button>
        </form>

        {mode === 'reset' ? (
          <button
            type="button"
            onClick={() => switchMode('signin')}
            className="w-full text-center text-xs font-medium text-[#0F5132] dark:text-[#7BC49A] hover:underline"
          >
            {c.backToSignIn}
          </button>
        ) : (
          <>
            <div className="flex items-center gap-3 text-[11px] text-[#7C8C84]">
              <span className="flex-1 h-px bg-[#E3E9E4] dark:bg-[#212C27]" />
              <span>{c.orDivider}</span>
              <span className="flex-1 h-px bg-[#E3E9E4] dark:bg-[#212C27]" />
            </div>

            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full inline-flex items-center justify-center gap-2.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-4 py-2.5 text-sm font-medium text-[#17211C] dark:text-[#EEF2EE] hover:bg-black/[0.03] dark:hover:bg-white/[0.03] transition-colors"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              <span>{c.googleBtn}</span>
            </button>

            <p className="text-center text-xs text-[#5E6E66] dark:text-[#8FA097]">
              {mode === 'signin' ? c.noAccountPrompt : c.hasAccountPrompt}{' '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
                className="font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline"
              >
                {mode === 'signin' ? c.goSignUp : c.goSignIn}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
};
