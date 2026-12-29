import React from 'react';
import { Award, Printer, X } from 'lucide-react';
import type { AppLanguage } from '../lib/i18n';

interface TalimCertificateModalProps {
  open: boolean;
  learnerName: string;
  methodName: string;
  completedVolumes: number[];
  totalVolumes: number;
  language: AppLanguage;
  onClose: () => void;
}

export const TalimCertificateModal: React.FC<TalimCertificateModalProps> = ({
  open,
  learnerName,
  methodName,
  completedVolumes,
  totalVolumes,
  language,
  onClose,
}) => {
  if (!open) return null;

  const isFullGrad = completedVolumes.length >= totalVolumes;
  const dateLabel = new Date().toLocaleDateString(
    language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'id-ID',
    { year: 'numeric', month: 'long', day: 'numeric' }
  );

  const c =
    language === 'en'
      ? {
          heading: isFullGrad ? 'Certificate of Completion' : 'Progress Certificate',
          presentedTo: 'This certificate is awarded to',
          body: isFullGrad
            ? `for successfully completing all ${totalVolumes} levels of the ${methodName} curriculum on iqra+.`
            : `for completing ${completedVolumes.length} of ${totalVolumes} levels (${completedVolumes.join(', ')}) of the ${methodName} curriculum on iqra+.`,
          print: 'Print / Save PDF',
          close: 'Close',
          issued: 'Issued on',
        }
      : language === 'ar'
        ? {
            heading: isFullGrad ? 'شهادة إتمام المنهج' : 'شهادة تقدّم دراسي',
            presentedTo: 'تُمنح هذه الشهادة إلى',
            body: isFullGrad
              ? `لإتمام جميع المستويات (${totalVolumes}) من منهج ${methodName} عبر منصة iqra+.`
              : `لإتمام ${completedVolumes.length} من أصل ${totalVolumes} مستويات (${completedVolumes.join('، ')}) في منهج ${methodName} عبر منصة iqra+.`,
            print: 'طباعة / حفظ PDF',
            close: 'إغلاق',
            issued: 'تاريخ الإصدار',
          }
        : {
            heading: isFullGrad ? 'Sertifikat Kelulusan' : 'Sertifikat Progres Belajar',
            presentedTo: 'Diberikan dengan bangga kepada',
            body: isFullGrad
              ? `atas keberhasilan menyelesaikan seluruh ${totalVolumes} Jilid metode ${methodName} di iqra+.`
              : `atas pencapaian menyelesaikan ${completedVolumes.length} dari ${totalVolumes} Jilid (${completedVolumes.join(', ')}) metode ${methodName} di iqra+.`,
            print: 'Cetak / Simpan PDF',
            close: 'Tutup',
            issued: 'Diterbitkan pada',
          };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-[#FFFEFA] dark:bg-[#131A17] border border-[#DFC27D] dark:border-[#8A6D2F] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-[#ECE6D5] dark:border-[#24302A] print:hidden">
          <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#8A6D2F] dark:text-[#DFC27D]">
            <Award className="w-4 h-4" />
            <span>iqra+ · {c.heading}</span>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{c.print}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={c.close}
              className="p-1.5 rounded-lg text-[#5E6E66] hover:bg-black/5 dark:hover:bg-white/5"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Certificate Surface */}
        <div className="p-8 sm:p-12 text-center space-y-5 relative">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#E8F1EC] dark:bg-[#173024] border border-[#DFC27D] flex items-center justify-center text-[#0F5132] dark:text-[#8AD1A8]">
            <Award className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <p className="font-arabic text-2xl text-[#0F5132] dark:text-[#8AD1A8]">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
            <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
              {c.heading}
            </h2>
          </div>

          <div className="space-y-2 py-2 border-t border-b border-[#ECE6D5] dark:border-[#24302A]">
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.presentedTo}</p>
            <p className="text-xl sm:text-2xl font-bold text-[#0F5132] dark:text-[#8AD1A8]">
              {learnerName}
            </p>
            <p className="text-sm text-[#3F4D46] dark:text-[#B8C7BF] max-w-md mx-auto leading-relaxed">
              {c.body}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {completedVolumes.map((v) => (
              <span
                key={v}
                className="px-3 py-1 rounded-full bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold font-mono"
              >
                Jilid {v}
              </span>
            ))}
          </div>

          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
            {c.issued}: {dateLabel}
          </p>
        </div>
      </div>
    </div>
  );
};
