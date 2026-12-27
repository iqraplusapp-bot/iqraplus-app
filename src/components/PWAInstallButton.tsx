import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, CheckCircle2, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useApp } from '../contexts/AppContext';

const PWA_COPY = {
  id: {
    installBtn: 'Install Aplikasi',
    installShort: 'Install',
    installedBadge: 'Terpasang',
    guideTitle: 'Pasang iqra+ di Perangkat Anda',
    guideSubtitle: 'Akses lebih cepat, layar penuh, dan tetap bisa dibuka saat offline.',
    iosStep1: 'Ketuk ikon Bagikan (Share) pada bilah bawah Safari.',
    iosStep2: 'Gulir lalu pilih Tambahkan ke Layar Utama.',
    iosStep3: 'Ketuk Tambah untuk membuka iqra+ seperti aplikasi penuh.',
    desktopStep1: 'Di Chrome atau Edge, buka menu titik tiga (⋮) atau klik ikon Install di bilah alamat.',
    desktopStep2: 'Pilih "Install iqra+" atau "Tambahkan ke Layar Utama".',
    desktopStep3: 'Jika Anda membuka melalui pratinjau embedded, buka tautan aplikasi di tab browser baru terlebih dahulu.',
    close: 'Mengerti',
  },
  en: {
    installBtn: 'Install App',
    installShort: 'Install',
    installedBadge: 'Installed',
    guideTitle: 'Install iqra+ on Your Device',
    guideSubtitle: 'Faster launch, full-screen experience, and offline access anytime.',
    iosStep1: 'Tap the Share icon at the bottom of Safari.',
    iosStep2: 'Scroll down and choose Add to Home Screen.',
    iosStep3: 'Tap Add to launch iqra+ as a full standalone app.',
    desktopStep1: 'In Chrome or Edge, open the menu (⋮) or click the Install icon in the address bar.',
    desktopStep2: 'Select "Install iqra+" or "Add to Home Screen".',
    desktopStep3: 'If viewing inside an embedded preview, open the app link in a new browser tab first.',
    close: 'Got it',
  },
  ar: {
    installBtn: 'تثبيت التطبيق',
    installShort: 'تثبيت',
    installedBadge: 'مثبّت',
    guideTitle: 'تثبيت تطبيق iqra+ على جهازك',
    guideSubtitle: 'وصول أسرع، شاشة كاملة، وعمل متواصل دون اتصال بالإنترنت.',
    iosStep1: 'اضغط على أيقونة المشاركة في أسفل متصفح Safari.',
    iosStep2: 'اختر «إضافة إلى الشاشة الرئيسية».',
    iosStep3: 'اضغط «إضافة» لفتح التطبيق بوضع ملء الشاشة.',
    desktopStep1: 'في Chrome أو Edge، افتح القائمة (⋮) أو اضغط على أيقونة التثبيت في شريط العنوان.',
    desktopStep2: 'اختر «تثبيت iqra+» أو «إضافة إلى الشاشة الرئيسية».',
    desktopStep3: 'إذا كنت تستخدم نافذة المعاينة، افتح رابط التطبيق في علامة تبويب جديدة أولاً.',
    close: 'حسناً',
  },
};

export const PWAInstallButton: React.FC<{
  compact?: boolean;
  headerMode?: boolean;
}> = ({ compact = false, headerMode = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { language } = useApp();
  const [showGuide, setShowGuide] = useState(false);

  const c = PWA_COPY[language];

  if (isInstalled) {
    if (headerMode) return null;
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132] dark:text-[#7BC49A]">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>{c.installedBadge}</span>
      </span>
    );
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        onClick={handleClick}
        title={c.installBtn}
        className={
          headerMode
            ? 'inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[#0F5132]/30 dark:border-[#4E9F72]/45 bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] text-xs font-semibold transition-colors whitespace-nowrap shrink-0'
            : `inline-flex items-center gap-2 rounded-lg border border-[#0F5132]/25 dark:border-[#4E9F72]/40 text-[#0F5132] dark:text-[#8AD1A8] hover:bg-[#0F5132]/8 transition-colors whitespace-nowrap shrink-0 ${
                compact ? 'px-3 py-1.5 text-xs font-medium' : 'px-4 py-2 text-sm font-medium'
              }`
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={headerMode ? 'hidden sm:inline' : ''}>{c.installBtn}</span>
        {headerMode && <span className="sm:hidden">{c.installShort}</span>}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => setShowGuide(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />
          <div
            role="dialog"
            aria-modal="true"
            className="relative z-10 w-full max-w-sm rounded-3xl bg-white dark:bg-[#131A17] border border-[#DCE3DD] dark:border-[#24302A] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img src="/icon.svg" alt="iqra+" className="w-10 h-10 rounded-xl shrink-0" />
                <div>
                  <h3 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    {c.guideTitle}
                  </h3>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">PWA · Offline Ready</p>
                </div>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                aria-label={c.close}
                className="p-1.5 rounded-lg text-[#4F5E56] hover:bg-black/5 dark:hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#4F5E56] dark:text-[#B4C2BA] leading-relaxed">
              {c.guideSubtitle}
            </p>

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-[#314038] dark:text-[#D1DDD6]">
                <li className="flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
                  <span>{c.iosStep1}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
                  <span>{c.iosStep2}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
                  <span>{c.iosStep3}</span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-[#314038] dark:text-[#D1DDD6]">
                <li className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
                  <span>{c.desktopStep1}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Download className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
                  <span>{c.desktopStep2}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] mt-0.5 shrink-0" />
                  <span>{c.desktopStep3}</span>
                </li>
              </ol>
            )}

            <button
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-[#0F5132] py-2.5 text-sm font-medium text-white hover:bg-[#0B3E26] transition-colors"
            >
              {c.close}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
