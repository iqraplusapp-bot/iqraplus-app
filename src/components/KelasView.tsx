import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Download,
  GraduationCap,
  Info,
  KeyRound,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp, type AccountRole, type OrganizationItem, type RecitationSubmissionItem } from '../contexts/AppContext';
import { SURAHS } from '../data/surahs';
import { STRINGS, type AppLanguage } from '../lib/i18n';

const ROLE_OPTIONS: {
  id: AccountRole;
  icon: React.ComponentType<{ className?: string }>;
  tint: string;
}[] = [
  { id: 'institusi', icon: Building2, tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300' },
  { id: 'guru', icon: GraduationCap, tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
  { id: 'santri', icon: Users, tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
  { id: 'orangtua', icon: UserCheck, tint: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
];

const COPY: Record<
  AppLanguage,
  {
    eyebrow: string;
    subtitle: string;
    activeMode: string;
    pickMode: string;
    tokenCopied: (tok: string) => string;
    joinFirstMsg: string;
    // Institution
    orgCount: string;
    activeClasses: string;
    membersLabel: string;
    avgTarget: string;
    registerOrg: string;
    orgPlaceholder: string;
    cityPlaceholder: string;
    save: string;
    manageClass: string;
    orgTypes: Record<OrganizationItem['type'], string>;
    // Guru
    openClassTitle: string;
    classNamePlaceholder: string;
    targetVolume: (j: number) => string;
    schedulePlaceholder: string;
    openClassBtn: string;
    noOrgOption: string;
    myClassesTitle: (n: number) => string;
    noClassesYet: string;
    membersCount: (n: number) => string;
    inviteToken: string;
    copy: string;
    regenToken: string;
    removeMember: string;
    queueTitle: (pending: number) => string;
    queueDesc: string;
    filterAll: string;
    filterPending: string;
    filterReviewed: string;
    allClassesOption: string;
    searchPlaceholder: string;
    exportCsv: string;
    printReport: string;
    exportedToast: string;
    printTitle: string;
    queueStorageNote: string;
    queueEmpty: string;
    notesCount: (n: number) => string;
    studentLabel: string;
    teacherNoteLabel: string;
    close: string;
    editGrade: string;
    gradeBtn: string;
    deleteSub: string;
    reviewPlaceholder: string;
    saveReview: string;
    tagMumtaz: string;
    tagJayyid: string;
    tagUlang: string;
    // Santri
    joinClassTitle: string;
    joinClassDesc: string;
    tokenPlaceholder: string;
    joinBtn: string;
    joinedClassesTitle: (n: number) => string;
    talimSummaryTitle: string;
    placementLevelLabel: string;
    notTested: string;
    totalXp: string;
    continueTalim: (lvl: number) => string;
    takePretest: string;
    submitTitle: string;
    submitDesc: string;
    submitNotePlaceholder: string;
    submitBtn: string;
    myHistoryTitle: (n: number) => string;
    myHistoryEmpty: string;
    waiting: string;
    // Orang tua
    parentLinkTitle: string;
    parentLinkDesc: string;
    linkBtn: string;
    parentReportTitle: string;
    statTalim: string;
    statStreak: string;
    statTadarus: string;
    statTahfidz: string;
    linkedClassesNote: (n: number) => string;
    parentFeedTitle: (n: number) => string;
    parentFeedDesc: string;
    parentFeedNoClass: string;
    parentFeedEmpty: string;
    waitingReview: string;
    dayShort: string;
    pageShort: string;
    ayahShort: string;
    jilidShort: string;
    streakSuffix: string;
    csvHeaders: string[];
  }
> = {
  id: {
    eyebrow: 'Multi-Tenant Workspace',
    subtitle:
      "Beralih peran secara instan antara Institusi, Guru/Ustadz, Santri, dan Orang Tua dalam satu ekosistem belajar Al-Qur'an terintegrasi.",
    activeMode: 'Mode Aktif',
    pickMode: 'Pilih mode',
    tokenCopied: (tok) => `Token kelas ${tok} disalin.`,
    joinFirstMsg: 'Gabung kelas terlebih dahulu menggunakan token undangan.',
    orgCount: 'Lembaga Terdaftar',
    activeClasses: 'Kelas Aktif',
    membersLabel: 'Santri & Wali',
    avgTarget: 'Target Rata-rata',
    registerOrg: 'Daftarkan Institusi / Pesantren / TPQ',
    orgPlaceholder: 'Nama lembaga (mis. TPQ Al-Hidayah)',
    cityPlaceholder: 'Kota',
    save: 'Simpan',
    manageClass: 'Kelola Kelas →',
    orgTypes: {
      pesantren: 'Pesantren',
      madrasah: 'Madrasah / TPQ',
      sekolah: 'Sekolah Islam',
      komunitas: 'Komunitas Kajian',
    },
    openClassTitle: 'Buka Kelas Baru & Buat Token Undangan Santri',
    classNamePlaceholder: 'Nama kelas (mis. Halaqah Tahsin Pagi A)',
    targetVolume: (j) => `Target Jilid ${j}`,
    schedulePlaceholder: 'Jadwal / catatan singkat',
    openClassBtn: 'Buka Kelas',
    noOrgOption: 'Tanpa tautan institusi (kelas mandiri)',
    myClassesTitle: (n) => `Daftar Kelas Anda (${n})`,
    noClassesYet:
      'Belum ada kelas dibuka. Buat kelas di atas untuk mendapatkan token undangan 6 karakter bagi santri dan orang tua.',
    membersCount: (n) => `${n} anggota`,
    inviteToken: 'Token Undangan',
    copy: 'Salin',
    regenToken: 'Buat token baru',
    removeMember: 'Hapus anggota',
    queueTitle: (pending) => `Antrean Koreksi Setoran (${pending} menunggu)`,
    queueDesc: 'Tinjau ringkasan setoran santri dari Tadarus & Tahfidz, lalu berikan tag nilai dan catatan.',
    filterAll: 'Semua',
    filterPending: 'Menunggu',
    filterReviewed: 'Selesai',
    allClassesOption: 'Semua Kelas',
    searchPlaceholder: 'Cari nama santri atau surah...',
    exportCsv: 'Ekspor CSV',
    printReport: 'Cetak Laporan',
    exportedToast: 'Laporan CSV berhasil diunduh.',
    printTitle: 'Laporan Perkembangan Setoran Santri — iqra+',
    queueStorageNote:
      'Rekaman audio diputar lokal di perangkat santri. Untuk berbagi berkas audio lintas perangkat ke guru, aktifkan Firebase Storage pada proyek Firebase. Antrean ini menyimpan metadata ayat, sumber mesin, jumlah catatan tajwid, dan evaluasi guru secara realtime.',
    queueEmpty: 'Belum ada setoran pada filter ini.',
    notesCount: (n) => `${n} catatan tajwid`,
    studentLabel: 'Santri',
    teacherNoteLabel: 'Catatan Guru',
    close: 'Tutup',
    editGrade: 'Edit Nilai',
    gradeBtn: 'Beri Nilai',
    deleteSub: 'Hapus setoran',
    reviewPlaceholder: 'Tulis catatan koreksi makhraj, mad, atau penguatan hafalan...',
    saveReview: 'Simpan Koreksi',
    tagMumtaz: 'Mumtaz',
    tagJayyid: 'Jayyid',
    tagUlang: 'Perlu Ulang',
    joinClassTitle: 'Gabung Kelas dengan Token Undangan',
    joinClassDesc:
      'Masukkan 6 karakter token dari guru atau ustadz Anda agar progres belajar terhubung langsung ke kelas.',
    tokenPlaceholder: 'MIS. IQ7K3M',
    joinBtn: 'Gabung',
    joinedClassesTitle: (n) => `Kelas yang Diikuti (${n})`,
    talimSummaryTitle: "Level Ta'lim & Ringkasan Belajar",
    placementLevelLabel: 'Level Penempatan',
    notTested: 'Belum tes',
    totalXp: 'Total XP',
    continueTalim: (lvl) => `Lanjutkan Ta'lim Jilid ${lvl}`,
    takePretest: "Ikuti Pre-Test Penempatan Ta'lim",
    submitTitle: 'Kirim Setoran ke Guru',
    submitDesc:
      'Catat ayat yang sudah dibaca atau kirim langsung dari menu Tadarus / Tahfidz agar ringkasan mesin ikut terkirim.',
    submitNotePlaceholder: 'Catatan singkat untuk guru (opsional)',
    submitBtn: 'Kirim Setoran',
    myHistoryTitle: (n) => `Riwayat Setoran ke Guru (${n})`,
    myHistoryEmpty: 'Belum ada setoran yang dikirim ke guru.',
    waiting: 'Menunggu',
    parentLinkTitle: 'Hubungkan Kelas Anak',
    parentLinkDesc:
      'Masukkan token kelas dari guru/ustadz untuk memantau kegiatan belajar dan kehadiran santri.',
    linkBtn: 'Tautkan',
    parentReportTitle: 'Laporan Perkembangan Belajar',
    statTalim: "Level Ta'lim",
    statStreak: 'Streak',
    statTadarus: 'Tadarus',
    statTahfidz: 'Hafalan',
    linkedClassesNote: (n) => `Kelas terhubung: ${n} kelas.`,
    parentFeedTitle: (n) => `Riwayat Bacaan & Setoran Anak (${n})`,
    parentFeedDesc:
      'Menampilkan setoran ayat, ringkasan tajwid, dan catatan guru dari kelas yang terhubung (tanpa data email pribadi).',
    parentFeedNoClass: 'Tautkan token kelas anak di atas untuk memantau riwayat setoran secara langsung.',
    parentFeedEmpty: 'Belum ada riwayat setoran tercatat di kelas yang terhubung.',
    waitingReview: 'Menunggu koreksi guru',
    dayShort: 'hr',
    pageShort: 'hlm',
    ayahShort: 'ayat',
    jilidShort: 'Jilid',
    streakSuffix: 'hari streak',
    csvHeaders: ['Tanggal', 'Kelas', 'Santri', 'Surah', 'Ayat', 'Sumber', 'Catatan Tajwid', 'Status', 'Predikat', 'Catatan Guru'],
  },
  en: {
    eyebrow: 'Multi-Tenant Workspace',
    subtitle:
      "Switch roles instantly between Institution, Teacher, Student, and Parent in one integrated Qur'an learning ecosystem.",
    activeMode: 'Active Mode',
    pickMode: 'Switch role',
    tokenCopied: (tok) => `Class token ${tok} copied.`,
    joinFirstMsg: 'Please join a class first using an invite token.',
    orgCount: 'Registered Institutions',
    activeClasses: 'Active Classes',
    membersLabel: 'Students & Parents',
    avgTarget: 'Avg. Target',
    registerOrg: 'Register Institution / School / Madrasah',
    orgPlaceholder: 'Institution name (e.g. Al-Hidayah Academy)',
    cityPlaceholder: 'City',
    save: 'Save',
    manageClass: 'Manage Classes →',
    orgTypes: {
      pesantren: 'Boarding School',
      madrasah: 'Madrasah / TPQ',
      sekolah: 'Islamic School',
      komunitas: 'Study Community',
    },
    openClassTitle: 'Create Class & Generate Student Invite Token',
    classNamePlaceholder: 'Class name (e.g. Morning Tahsin Circle A)',
    targetVolume: (j) => `Target Vol. ${j}`,
    schedulePlaceholder: 'Schedule / short note',
    openClassBtn: 'Create Class',
    noOrgOption: 'No institution link (independent class)',
    myClassesTitle: (n) => `Your Classes (${n})`,
    noClassesYet:
      'No classes created yet. Create a class above to generate a 6-character invite token for students and parents.',
    membersCount: (n) => `${n} members`,
    inviteToken: 'Invite Token',
    copy: 'Copy',
    regenToken: 'Generate new token',
    removeMember: 'Remove member',
    queueTitle: (pending) => `Submission Review Queue (${pending} pending)`,
    queueDesc: 'Review student recitations from Tadarus & Tahfidz, then assign grades and feedback notes.',
    filterAll: 'All',
    filterPending: 'Pending',
    filterReviewed: 'Reviewed',
    allClassesOption: 'All Classes',
    searchPlaceholder: 'Search student or surah...',
    exportCsv: 'Export CSV',
    printReport: 'Print Report',
    exportedToast: 'CSV report downloaded.',
    printTitle: 'Student Recitation Progress Report — iqra+',
    queueStorageNote:
      'Recordings play locally on the student device. Enable Firebase Storage to share raw audio across devices. This queue syncs ayah metadata, engine source, tajwid flags, and teacher evaluations in real time.',
    queueEmpty: 'No submissions match these filters.',
    notesCount: (n) => `${n} tajwid flags`,
    studentLabel: 'Student',
    teacherNoteLabel: 'Teacher Note',
    close: 'Close',
    editGrade: 'Edit Grade',
    gradeBtn: 'Grade',
    deleteSub: 'Delete submission',
    reviewPlaceholder: 'Write notes on makhraj, elongation, or memorization...',
    saveReview: 'Save Review',
    tagMumtaz: 'Mumtaz',
    tagJayyid: 'Jayyid',
    tagUlang: 'Needs Retry',
    joinClassTitle: 'Join a Class with Invite Token',
    joinClassDesc: 'Enter the 6-character token from your teacher to link your progress directly to the class.',
    tokenPlaceholder: 'E.G. IQ7K3M',
    joinBtn: 'Join',
    joinedClassesTitle: (n) => `Joined Classes (${n})`,
    talimSummaryTitle: "Ta'lim Level & Study Summary",
    placementLevelLabel: 'Placement Level',
    notTested: 'Not tested',
    totalXp: 'Total XP',
    continueTalim: (lvl) => `Continue Ta'lim Vol. ${lvl}`,
    takePretest: "Take Ta'lim Placement Pre-Test",
    submitTitle: 'Send Submission to Teacher',
    submitDesc: 'Log verses you recited or submit directly from Tadarus / Tahfidz to attach engine metrics.',
    submitNotePlaceholder: 'Short note for teacher (optional)',
    submitBtn: 'Submit',
    myHistoryTitle: (n) => `Submitted Recitations (${n})`,
    myHistoryEmpty: 'No recitations submitted to a teacher yet.',
    waiting: 'Pending',
    parentLinkTitle: "Link Child's Class",
    parentLinkDesc: "Enter the class token from the teacher to monitor your child's learning activity.",
    linkBtn: 'Link',
    parentReportTitle: 'Learning Progress Overview',
    statTalim: "Ta'lim Level",
    statStreak: 'Streak',
    statTadarus: 'Tadarus',
    statTahfidz: 'Memorized',
    linkedClassesNote: (n) => `Linked classes: ${n}.`,
    parentFeedTitle: (n) => `Child Recitation History (${n})`,
    parentFeedDesc:
      'Displays ayah submissions, tajwid flag counts, and teacher feedback from linked classes (without private emails).',
    parentFeedNoClass: "Link your child's class token above to view recitation history live.",
    parentFeedEmpty: 'No submissions recorded in linked classes yet.',
    waitingReview: 'Awaiting teacher review',
    dayShort: 'd',
    pageShort: 'pg',
    ayahShort: 'ayahs',
    jilidShort: 'Vol.',
    streakSuffix: 'day streak',
    csvHeaders: ['Date', 'Class', 'Student', 'Surah', 'Ayah', 'Source', 'Tajwid Flags', 'Status', 'Grade', 'Teacher Note'],
  },
  ar: {
    eyebrow: 'بيئة عمل متعددة الأدوار',
    subtitle: 'بدّل دورك فوراً بين المؤسسة والمعلم والطالب وولي الأمر في منظومة واحدة متكاملة لتعلم القرآن.',
    activeMode: 'الوضع النشط',
    pickMode: 'اختر الدور',
    tokenCopied: (tok) => `تم نسخ رمز الفصل ${tok}.`,
    joinFirstMsg: 'انضم إلى فصل أولاً باستخدام رمز الدعوة.',
    orgCount: 'المؤسسات المسجلة',
    activeClasses: 'الفصول النشطة',
    membersLabel: 'الطلاب وأولياء الأمور',
    avgTarget: 'متوسط الهدف',
    registerOrg: 'تسجيل مؤسسة / مدرسة / معهد',
    orgPlaceholder: 'اسم المؤسسة (مثال: مركز الهداية)',
    cityPlaceholder: 'المدينة',
    save: 'حفظ',
    manageClass: 'إدارة الفصول ←',
    orgTypes: {
      pesantren: 'معهد داخلي',
      madrasah: 'مدرسة قرآنية',
      sekolah: 'مدرسة إسلامية',
      komunitas: 'حلقة مجتمعية',
    },
    openClassTitle: 'إنشاء فصل جديد وتوليد رمز دعوة',
    classNamePlaceholder: 'اسم الفصل (مثال: حلقة التحسين الصباحية)',
    targetVolume: (j) => `هدف المستوى ${j}`,
    schedulePlaceholder: 'الجدول أو ملاحظة مختصرة',
    openClassBtn: 'إنشاء فصل',
    noOrgOption: 'بدون ارتباط بمؤسسة (فصل مستقل)',
    myClassesTitle: (n) => `فصولك (${n})`,
    noClassesYet: 'لا توجد فصول بعد. أنشئ فصلاً بالأعلى للحصول على رمز دعوة من ٦ أحرف.',
    membersCount: (n) => `${n} عضو`,
    inviteToken: 'رمز الدعوة',
    copy: 'نسخ',
    regenToken: 'توليد رمز جديد',
    removeMember: 'إزالة العضو',
    queueTitle: (pending) => `قائمة مراجعة التلاوات (${pending} قيد الانتظار)`,
    queueDesc: 'راجع ملخصات تلاوات الطلاب من التدارس والحفظ ثم أضف التقييم والملاحظات.',
    filterAll: 'الكل',
    filterPending: 'قيد الانتظار',
    filterReviewed: 'تمت المراجعة',
    allClassesOption: 'جميع الفصول',
    searchPlaceholder: 'ابحث باسم الطالب أو السورة...',
    exportCsv: 'تصدير CSV',
    printReport: 'طباعة التقرير',
    exportedToast: 'تم تنزيل تقرير CSV.',
    printTitle: 'تقرير متابعة تلاوات الطلاب — iqra+',
    queueStorageNote:
      'تُشغّل التسجيلات محلياً على جهاز الطالب. لتبادل الصوت عبر الأجهزة فعّل Firebase Storage. تحفظ هذه القائمة بيانات الآيات والمحرك وملاحظات المعلم لحظياً.',
    queueEmpty: 'لا توجد تلاوات مطابقة لهذه التصفية.',
    notesCount: (n) => `${n} ملاحظة تجويد`,
    studentLabel: 'الطالب',
    teacherNoteLabel: 'ملاحظة المعلم',
    close: 'إغلاق',
    editGrade: 'تعديل التقييم',
    gradeBtn: 'تقييم',
    deleteSub: 'حذف الإرسال',
    reviewPlaceholder: 'اكتب ملاحظات المخارج أو المد أو الحفظ...',
    saveReview: 'حفظ التقييم',
    tagMumtaz: 'ممتاز',
    tagJayyid: 'جيد',
    tagUlang: 'يحتاج إعادة',
    joinClassTitle: 'الانضمام إلى فصل عبر رمز الدعوة',
    joinClassDesc: 'أدخل الرمز المكون من ٦ أحرف من معلمك لربط تقدمك بالفصل مباشرة.',
    tokenPlaceholder: 'مثال: IQ7K3M',
    joinBtn: 'انضمام',
    joinedClassesTitle: (n) => `الفصول المنضم إليها (${n})`,
    talimSummaryTitle: 'مستوى التعليم وملخص التعلم',
    placementLevelLabel: 'مستوى البداية',
    notTested: 'لم يُختبر',
    totalXp: 'مجموع XP',
    continueTalim: (lvl) => `مواصلة التعليم — المستوى ${lvl}`,
    takePretest: 'إجراء اختبار تحديد المستوى',
    submitTitle: 'إرسال تلاوة للمعلم',
    submitDesc: 'سجل الآيات المقروءة أو أرسلها مباشرة من التدارس أو الحفظ لإرفاق ملخص المحرك.',
    submitNotePlaceholder: 'ملاحظة مختصرة للمعلم (اختياري)',
    submitBtn: 'إرسال',
    myHistoryTitle: (n) => `سجل التلاوات المرسلة (${n})`,
    myHistoryEmpty: 'لم ترسل أي تلاوة إلى المعلم بعد.',
    waiting: 'قيد الانتظار',
    parentLinkTitle: 'ربط فصل الابن',
    parentLinkDesc: 'أدخل رمز الفصل من المعلم لمتابعة تقدم الأبناء في التلاوة والحفظ.',
    linkBtn: 'ربط',
    parentReportTitle: 'ملخص التقدم الدراسي',
    statTalim: 'مستوى التعليم',
    statStreak: 'السلسلة',
    statTadarus: 'التدارس',
    statTahfidz: 'المحفوظ',
    linkedClassesNote: (n) => `الفصول المرتبطة: ${n}.`,
    parentFeedTitle: (n) => `سجل قراءة وتلاوات الأبناء (${n})`,
    parentFeedDesc: 'يعرض إرسالات الآيات وملخص التجويد وملاحظات المعلم دون عرض البريد الشخصي.',
    parentFeedNoClass: 'اربط رمز فصل الابن بالأعلى لمتابعة سجل التلاوات مباشرة.',
    parentFeedEmpty: 'لا توجد تلاوات مسجلة في الفصول المرتبطة بعد.',
    waitingReview: 'بانتظار مراجعة المعلم',
    dayShort: 'ي',
    pageShort: 'ص',
    ayahShort: 'آية',
    jilidShort: 'مستوى',
    streakSuffix: 'يوم متواصل',
    csvHeaders: ['التاريخ', 'الفصل', 'الطالب', 'السورة', 'الآية', 'المصدر', 'ملاحظات التجويد', 'الحالة', 'التقييم', 'ملاحظة المعلم'],
  },
};

function escapeCsvCell(v: string | number): string {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const KelasView: React.FC = () => {
  const {
    language,
    activeRole,
    setActiveRole,
    setView,
    xp,
    streakDays,
    placementLevel,
    tadarusLogs,
    tahfidzItems,
    organizations,
    createOrganization,
    myClasses,
    joinedClasses,
    teacherClassMembers,
    createClassroom,
    regenerateClassToken,
    joinClassByToken,
    removeClassMember,
    mySubmissions,
    teacherSubmissions,
    parentSubmissions,
    submitRecitationForReview,
    reviewRecitationSubmission,
    deleteRecitationSubmission,
    showToast,
  } = useApp();

  const t = STRINGS[language];
  const c = COPY[language];

  // Institution form
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrganizationItem['type']>('pesantren');
  const [orgCity, setOrgCity] = useState('');

  // Teacher classroom form
  const [className, setClassName] = useState('');
  const [classDesc, setClassDesc] = useState('');
  const [targetJilid, setTargetJilid] = useState(1);
  const [selectedOrgId, setSelectedOrgId] = useState('');

  // Santri / Parent join form
  const [tokenInput, setTokenInput] = useState('');
  const [joinFeedback, setJoinFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [joining, setJoining] = useState(false);

  // Guru review queue filters & state
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending' | 'reviewed'>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [reviewTagInput, setReviewTagInput] = useState<'mumtaz' | 'jayyid' | 'ulang'>('jayyid');
  const [reviewNoteInput, setReviewNoteInput] = useState('');

  // Santri manual recitation submission state
  const [subClassId, setSubClassId] = useState('');
  const [subSurah, setSubSurah] = useState(1);
  const [subAyah, setSubAyah] = useState(1);
  const [subNote, setSubNote] = useState('');
  const [subFeedback, setSubFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const sourceBadge = (source: RecitationSubmissionItem['source']) => {
    if (source === 'nabr') return 'Nabr Live';
    if (source === 'quranlab') return 'Quran Lab';
    return 'Manual';
  };

  const tagStyle = (tag?: RecitationSubmissionItem['reviewTag']) => {
    if (tag === 'mumtaz') return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    if (tag === 'ulang') return 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300';
    return 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300';
  };

  const tagLabel = (tag?: RecitationSubmissionItem['reviewTag']) => {
    if (tag === 'mumtaz') return c.tagMumtaz;
    if (tag === 'ulang') return c.tagUlang;
    return c.tagJayyid;
  };

  const handleSaveReview = async (submissionId: string) => {
    await reviewRecitationSubmission(submissionId, reviewTagInput, reviewNoteInput);
    setActiveSubId(null);
    setReviewNoteInput('');
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const santriClasses = joinedClasses.filter((m) => m.memberRole === 'santri');
    const chosenClassId = subClassId || santriClasses[0]?.classId || '';
    if (!chosenClassId) {
      setSubFeedback({ ok: false, message: c.joinFirstMsg });
      return;
    }
    const meta = SURAHS.find((s) => s.number === subSurah) ?? SURAHS[0];
    const safeAyah = Math.min(meta.ayahCount, Math.max(1, subAyah));
    const res = await submitRecitationForReview({
      classId: chosenClassId,
      surahNumber: meta.number,
      ayahNumber: safeAyah,
      surahName: meta.name,
      source: 'manual',
      flagCount: 0,
      durationSec: 0,
      studentNote: subNote.trim() || undefined,
    });
    setSubFeedback(res);
    if (res.ok) setSubNote('');
  };

  const filteredTeacherSubs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teacherSubmissions.filter((s) => {
      if (queueFilter !== 'all' && s.status !== queueFilter) return false;
      if (classFilter !== 'all' && s.classId !== classFilter) return false;
      if (q) {
        const hay = `${s.studentName} ${s.surahName} ${s.className} ${s.dateKey}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [teacherSubmissions, queueFilter, classFilter, searchQuery]);

  const pendingTeacherCount = teacherSubmissions.filter((s) => s.status === 'pending').length;

  const handleExportCsv = () => {
    const rows = [
      c.csvHeaders.map(escapeCsvCell).join(','),
      ...filteredTeacherSubs.map((s) =>
        [
          s.dateKey,
          s.className,
          s.studentName,
          s.surahName,
          s.ayahNumber,
          sourceBadge(s.source),
          s.flagCount,
          s.status,
          s.reviewTag ? tagLabel(s.reviewTag) : '',
          s.teacherNote ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iqraplus-laporan-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(c.exportedToast);
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) return;
    await createOrganization(orgName, orgType, orgCity);
    setOrgName('');
    setOrgCity('');
  };

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!className.trim()) return;
    await createClassroom(className, targetJilid, classDesc, selectedOrgId || undefined);
    setClassName('');
    setClassDesc('');
    setTargetJilid(1);
  };

  const handleJoin = async (e: React.FormEvent, role: 'santri' | 'orangtua') => {
    e.preventDefault();
    setJoining(true);
    setJoinFeedback(null);
    const res = await joinClassByToken(tokenInput, role);
    setJoinFeedback(res);
    if (res.ok) setTokenInput('');
    setJoining(false);
  };

  const copyToken = (token: string) => {
    navigator.clipboard?.writeText(token);
    showToast(c.tokenCopied(token));
  };

  const pagesRead = tadarusLogs.reduce((acc, l) => acc + l.pagesRead, 0);

  return (
    <div className="space-y-6 pb-10">
      {/* Header + Switchable Multi-Tenant Role Cards */}
      <div className="space-y-4 print:hidden">
        <div>
          <p className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A]">{c.eyebrow}</p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#17211C] dark:text-[#EEF2EE]">
            {t.viewTitles.kelas}
          </h1>
          <p className="mt-1 text-sm text-[#4F5E56] dark:text-[#9FB0A7] max-w-2xl">{c.subtitle}</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {ROLE_OPTIONS.map((r) => {
            const Icon = r.icon;
            const active = activeRole === r.id;
            return (
              <button
                key={r.id}
                onClick={() => setActiveRole(r.id)}
                className={`rounded-2xl border p-4 text-start transition-all flex items-center gap-3 ${
                  active
                    ? 'border-[#0F5132] bg-[#E8F1EC] dark:border-[#7BC49A] dark:bg-[#173024] ring-1 ring-[#0F5132]/20'
                    : 'border-[#E3E9E4] dark:border-[#212C27] bg-white dark:bg-[#131A17] hover:border-[#0F5132]/50'
                }`}
              >
                <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${r.tint}`}>
                  <Icon className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE] truncate">
                    {t.roleLabels[r.id]}
                  </p>
                  <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">
                    {active ? c.activeMode : c.pickMode}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Print-only title */}
      <div className="hidden print:block pb-3 border-b border-gray-300">
        <h1 className="text-xl font-bold text-black">{c.printTitle}</h1>
        <p className="text-xs text-gray-600">{new Date().toISOString().slice(0, 10)}</p>
      </div>

      {/* 1. INSTITUSI DASHBOARD */}
      {activeRole === 'institusi' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.orgCount}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F5132] dark:text-[#7BC49A]">
                {organizations.length}
              </p>
            </div>
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.activeClasses}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{myClasses.length}</p>
            </div>
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.membersLabel}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">{teacherClassMembers.length}</p>
            </div>
            <div className="rounded-2xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5">
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.avgTarget}</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
                {c.jilidShort}{' '}
                {myClasses.length
                  ? Math.round(myClasses.reduce((a, cl) => a + cl.targetJilid, 0) / myClasses.length)
                  : 1}
              </p>
            </div>
          </div>

          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.registerOrg}</h2>
            <form onSubmit={handleCreateOrg} className="grid sm:grid-cols-12 gap-3">
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder={c.orgPlaceholder}
                className="sm:col-span-5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <select
                value={orgType}
                onChange={(e) => setOrgType(e.target.value as OrganizationItem['type'])}
                className="sm:col-span-3 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2.5 text-sm"
              >
                <option value="pesantren">{c.orgTypes.pesantren}</option>
                <option value="madrasah">{c.orgTypes.madrasah}</option>
                <option value="sekolah">{c.orgTypes.sekolah}</option>
                <option value="komunitas">{c.orgTypes.komunitas}</option>
              </select>
              <input
                type="text"
                value={orgCity}
                onChange={(e) => setOrgCity(e.target.value)}
                placeholder={c.cityPlaceholder}
                className="sm:col-span-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] text-white px-4 py-2.5 text-sm font-medium hover:bg-[#0B3E26]"
              >
                <Plus className="w-4 h-4" />
                <span>{c.save}</span>
              </button>
            </form>

            {organizations.length > 0 && (
              <div className="pt-4 border-t border-[#ECEFEC] dark:border-[#1E2823] grid sm:grid-cols-2 gap-3">
                {organizations.map((org) => (
                  <div
                    key={org.orgId}
                    className="rounded-2xl border border-[#E3E9E4] dark:border-[#212C27] bg-[#F8FAF8] dark:bg-[#17201C] p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{org.name}</p>
                      <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                        {c.orgTypes[org.type]}
                        {org.city ? ` · ${org.city}` : ''}
                      </p>
                    </div>
                    <button
                      onClick={() => setActiveRole('guru')}
                      className="text-xs font-semibold text-[#0F5132] dark:text-[#7BC49A] hover:underline whitespace-nowrap"
                    >
                      {c.manageClass}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2. GURU / USTADZ DASHBOARD */}
      {activeRole === 'guru' && (
        <div className="space-y-6">
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4 print:hidden">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.openClassTitle}</h2>
            <form onSubmit={handleCreateClass} className="grid sm:grid-cols-12 gap-3">
              <input
                type="text"
                required
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder={c.classNamePlaceholder}
                className="sm:col-span-5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <select
                value={targetJilid}
                onChange={(e) => setTargetJilid(Number(e.target.value))}
                className="sm:col-span-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2.5 text-sm"
              >
                {[1, 2, 3, 4, 5, 6].map((j) => (
                  <option key={j} value={j}>
                    {c.targetVolume(j)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={classDesc}
                onChange={(e) => setClassDesc(e.target.value)}
                placeholder={c.schedulePlaceholder}
                className="sm:col-span-3 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0F5132] text-white px-4 py-2.5 text-sm font-medium hover:bg-[#0B3E26]"
              >
                <Plus className="w-4 h-4" />
                <span>{c.openClassBtn}</span>
              </button>
              {organizations.length > 0 && (
                <select
                  value={selectedOrgId}
                  onChange={(e) => setSelectedOrgId(e.target.value)}
                  className="sm:col-span-4 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                >
                  <option value="">{c.noOrgOption}</option>
                  {organizations.map((org) => (
                    <option key={org.orgId} value={org.orgId}>
                      {org.name}
                    </option>
                  ))}
                </select>
              )}
            </form>
          </section>

          <section className="space-y-4 print:hidden">
            <h2 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
              {c.myClassesTitle(myClasses.length)}
            </h2>
            {myClasses.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#CFD8D1] dark:border-[#2C3A33] p-8 text-center text-sm text-[#5E6E66] dark:text-[#8FA097]">
                {c.noClassesYet}
              </div>
            ) : (
              <div className="grid md:grid-cols-2 gap-4">
                {myClasses.map((cls) => {
                  const members = teacherClassMembers.filter((m) => m.classId === cls.classId);
                  return (
                    <article
                      key={cls.classId}
                      className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
                            {c.targetVolume(cls.targetJilid)} · {c.membersCount(members.length)}
                          </p>
                          <h3 className="mt-0.5 text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                            {cls.name}
                          </h3>
                          {cls.description && (
                            <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] mt-1">{cls.description}</p>
                          )}
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <KeyRound className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A] shrink-0" />
                          <div>
                            <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.inviteToken}</p>
                            <p className="font-mono text-lg font-bold tracking-[0.2em] text-[#0F5132] dark:text-[#8AD1A8]">
                              {cls.inviteToken}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => copyToken(cls.inviteToken)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F5132] text-white text-xs font-medium hover:bg-[#0B3E26]"
                          >
                            <Copy className="w-3.5 h-3.5" />
                            <span>{c.copy}</span>
                          </button>
                          <button
                            onClick={() => regenerateClassToken(cls.classId)}
                            title={c.regenToken}
                            aria-label={c.regenToken}
                            className="p-1.5 rounded-lg border border-[#CFD8D1] dark:border-[#2C3A33] text-[#4F5E56] dark:text-[#9FB0A7] hover:bg-black/5"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {members.length > 0 && (
                        <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823] text-xs">
                          {members.map((m) => (
                            <div key={m.memberId} className="py-2 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-medium text-[#17211C] dark:text-[#EEF2EE]">
                                  {m.displayName}{' '}
                                  <span className="text-[#5E6E66] font-normal">({t.roleLabels[m.memberRole]})</span>
                                </p>
                                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                                  {c.jilidShort} {m.currentJilid} · {m.xp} XP · {m.streakDays} {c.streakSuffix}
                                </p>
                              </div>
                              <button
                                onClick={() => removeClassMember(m.memberId)}
                                aria-label={c.removeMember}
                                className="p-1.5 rounded-lg text-[#5E6E66] hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Guru Recitation Review Queue with Filters, Search & Printable Reports */}
          <section className="rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center shrink-0 print:hidden">
                  <ClipboardCheck className="w-4 h-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                    {c.queueTitle(pendingTeacherCount)}
                  </h2>
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.queueDesc}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredTeacherSubs.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] text-xs font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.04] disabled:opacity-40"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{c.exportCsv}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={filteredTeacherSubs.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8] text-xs font-semibold hover:bg-[#D7E8DE] dark:hover:bg-[#1E402F] disabled:opacity-40"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{c.printReport}</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center gap-2.5 print:hidden">
              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#E9EEEA] dark:bg-[#19221E]">
                {([
                  { id: 'all', label: c.filterAll },
                  { id: 'pending', label: c.filterPending },
                  { id: 'reviewed', label: c.filterReviewed },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setQueueFilter(f.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      queueFilter === f.id
                        ? 'bg-white dark:bg-[#0D1210] text-[#0F5132] dark:text-[#7BC49A] shadow-xs'
                        : 'text-[#5E6E66] dark:text-[#8FA097]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {myClasses.length > 1 && (
                <select
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-1.5 text-xs font-medium"
                >
                  <option value="all">{c.allClassesOption}</option>
                  {myClasses.map((cl) => (
                    <option key={cl.classId} value={cl.classId}>
                      {cl.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-[#708077] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={c.searchPlaceholder}
                  className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] ps-8 pe-3 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-[#4F5E56] dark:text-[#9FB0A7] print:hidden">
              <Info className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#7BC49A] shrink-0 mt-0.5" />
              <span>{c.queueStorageNote}</span>
            </div>

            {filteredTeacherSubs.length === 0 ? (
              <p className="text-sm text-[#5E6E66] dark:text-[#8FA097] py-4 text-center">{c.queueEmpty}</p>
            ) : (
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                {filteredTeacherSubs.map((sub) => {
                  const isEditing = activeSubId === sub.submissionId;
                  return (
                    <div key={sub.submissionId} className="py-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                              {sub.studentName}
                            </p>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]">
                              {sourceBadge(sub.source)}
                            </span>
                            {sub.status === 'reviewed' && sub.reviewTag && (
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${tagStyle(sub.reviewTag)}`}
                              >
                                {tagLabel(sub.reviewTag)}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
                            {sub.className} · <strong>QS. {sub.surahName}:{sub.ayahNumber}</strong> · {sub.dateKey} ·{' '}
                            {c.notesCount(sub.flagCount)}
                            {sub.durationSec > 0 ? ` · ${sub.durationSec}s` : ''}
                          </p>
                          {sub.studentNote && (
                            <p className="text-xs italic text-[#5E6E66] dark:text-[#8FA097]">
                              {c.studentLabel}: &ldquo;{sub.studentNote}&rdquo;
                            </p>
                          )}
                          {sub.status === 'reviewed' && sub.teacherNote && !isEditing && (
                            <p className="text-xs text-[#0F5132] dark:text-[#8AD1A8]">
                              {c.teacherNoteLabel}: {sub.teacherNote}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 print:hidden">
                          <button
                            onClick={() => {
                              if (isEditing) {
                                setActiveSubId(null);
                              } else {
                                setActiveSubId(sub.submissionId);
                                setReviewTagInput(sub.reviewTag || 'jayyid');
                                setReviewNoteInput(sub.teacherNote || '');
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                          >
                            {isEditing ? c.close : sub.status === 'reviewed' ? c.editGrade : c.gradeBtn}
                          </button>
                          <button
                            onClick={() => deleteRecitationSubmission(sub.submissionId)}
                            aria-label={c.deleteSub}
                            className="p-1.5 rounded-xl text-[#5E6E66] hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19221E] p-3.5 space-y-3 print:hidden">
                          <div className="flex flex-wrap gap-2">
                            {([
                              { id: 'mumtaz', label: c.tagMumtaz },
                              { id: 'jayyid', label: c.tagJayyid },
                              { id: 'ulang', label: c.tagUlang },
                            ] as const).map((tg) => (
                              <button
                                key={tg.id}
                                type="button"
                                onClick={() => setReviewTagInput(tg.id)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                  reviewTagInput === tg.id
                                    ? 'border-[#0F5132] bg-[#0F5132] text-white'
                                    : 'border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210]'
                                }`}
                              >
                                {tg.label}
                              </button>
                            ))}
                          </div>
                          <textarea
                            rows={2}
                            maxLength={500}
                            value={reviewNoteInput}
                            onChange={(e) => setReviewNoteInput(e.target.value)}
                            placeholder={c.reviewPlaceholder}
                            className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-white dark:bg-[#0D1210] px-3 py-2 text-xs"
                          />
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleSaveReview(sub.submissionId)}
                              className="px-4 py-1.5 rounded-xl bg-[#0F5132] text-white text-xs font-semibold hover:bg-[#0B3E26]"
                            >
                              {c.saveReview}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 3. SANTRI DASHBOARD */}
      {activeRole === 'santri' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-6 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.joinClassTitle}</h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">{c.joinClassDesc}</p>
            <form onSubmit={(e) => handleJoin(e, 'santri')} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                placeholder={c.tokenPlaceholder}
                className="flex-1 min-w-0 font-mono uppercase tracking-[0.2em] rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={joining || tokenInput.trim().length !== 6}
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] disabled:opacity-50"
              >
                {c.joinBtn}
              </button>
            </form>
            {joinFeedback && (
              <p
                className={`text-xs rounded-xl px-3 py-2 ${
                  joinFeedback.ok
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                {joinFeedback.message}
              </p>
            )}

            <div className="pt-3 border-t border-[#ECEFEC] dark:border-[#1E2823] space-y-2">
              <p className="text-xs font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {c.joinedClassesTitle(joinedClasses.filter((m) => m.memberRole === 'santri').length)}
              </p>
              {joinedClasses
                .filter((m) => m.memberRole === 'santri')
                .map((m) => (
                  <div
                    key={m.memberId}
                    className="rounded-xl bg-[#F8FAF8] dark:bg-[#17201C] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">{m.className}</p>
                      <p className="text-[#5E6E66] dark:text-[#8FA097] font-mono">Token: {m.inviteToken}</p>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-[#0F5132] dark:text-[#7BC49A]" />
                  </div>
                ))}
            </div>
          </section>

          <section className="lg:col-span-6 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.talimSummaryTitle}</h2>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-4">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.placementLevelLabel}</p>
                <p className="font-mono text-xl font-semibold text-[#0F5132] dark:text-[#7BC49A] mt-1">
                  {placementLevel ? `${c.jilidShort} ${placementLevel}` : c.notTested}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-4">
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.totalXp}</p>
                <p className="font-mono text-xl font-semibold mt-1 tabular-nums">{xp}</p>
              </div>
            </div>
            <button
              onClick={() => setView('talim')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F5132] text-white py-2.5 text-sm font-medium hover:bg-[#0B3E26]"
            >
              <BookOpen className="w-4 h-4" />
              <span>{placementLevel ? c.continueTalim(placementLevel) : c.takePretest}</span>
            </button>
          </section>

          <section className="lg:col-span-12 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-5">
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleManualSubmit} className="lg:col-span-5 space-y-3">
                <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.submitTitle}</h2>
                <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.submitDesc}</p>
                {joinedClasses.filter((m) => m.memberRole === 'santri').length > 0 && (
                  <select
                    value={subClassId || joinedClasses.filter((m) => m.memberRole === 'santri')[0]?.classId || ''}
                    onChange={(e) => setSubClassId(e.target.value)}
                    className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                  >
                    {joinedClasses
                      .filter((m) => m.memberRole === 'santri')
                      .map((m) => (
                        <option key={m.classId} value={m.classId}>
                          {m.className}
                        </option>
                      ))}
                  </select>
                )}
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={subSurah}
                    onChange={(e) => setSubSurah(Number(e.target.value))}
                    className="col-span-2 rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                  >
                    {SURAHS.map((s) => (
                      <option key={s.number} value={s.number}>
                        {s.number}. {s.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={286}
                    value={subAyah}
                    onChange={(e) => setSubAyah(Number(e.target.value))}
                    className="rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs font-mono tabular-nums"
                  />
                </div>
                <input
                  type="text"
                  maxLength={240}
                  value={subNote}
                  onChange={(e) => setSubNote(e.target.value)}
                  placeholder={c.submitNotePlaceholder}
                  className="w-full rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3E26]"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{c.submitBtn}</span>
                </button>
                {subFeedback && (
                  <p
                    className={`text-xs ${
                      subFeedback.ok ? 'text-[#0F5132] dark:text-[#7BC49A]' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {subFeedback.message}
                  </p>
                )}
              </form>

              <div className="lg:col-span-7 space-y-3">
                <h3 className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                  {c.myHistoryTitle(mySubmissions.length)}
                </h3>
                {mySubmissions.length === 0 ? (
                  <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.myHistoryEmpty}</p>
                ) : (
                  <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823] max-h-[300px] overflow-y-auto">
                    {mySubmissions.map((sub) => (
                      <div key={sub.submissionId} className="py-3 flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div className="space-y-0.5">
                          <p className="font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                            QS. {sub.surahName}:{sub.ayahNumber}{' '}
                            <span className="font-normal text-[#5E6E66] dark:text-[#8FA097]">· {sub.className}</span>
                          </p>
                          <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097] tabular-nums">
                            {sub.dateKey} · {sourceBadge(sub.source)} · {c.notesCount(sub.flagCount)}
                          </p>
                          {sub.teacherNote && (
                            <p className="text-[11px] text-[#0F5132] dark:text-[#8AD1A8]">
                              {c.teacherNoteLabel}: {sub.teacherNote}
                            </p>
                          )}
                        </div>
                        {sub.status === 'reviewed' && sub.reviewTag ? (
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${tagStyle(sub.reviewTag)}`}>
                            {tagLabel(sub.reviewTag)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                            <Clock className="w-3 h-3" />
                            {c.waiting}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 4. ORANG TUA DASHBOARD */}
      {activeRole === 'orangtua' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-5 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.parentLinkTitle}</h2>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097] leading-relaxed">{c.parentLinkDesc}</p>
            <form onSubmit={(e) => handleJoin(e, 'orangtua')} className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                placeholder={c.tokenPlaceholder}
                className="flex-1 min-w-0 font-mono uppercase tracking-[0.2em] rounded-xl border border-[#CFD8D1] dark:border-[#2C3A33] bg-[#FAFBF9] dark:bg-[#0D1210] px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={joining || tokenInput.trim().length !== 6}
                className="px-5 py-2.5 rounded-xl bg-[#0F5132] text-white text-sm font-medium hover:bg-[#0B3E26] disabled:opacity-50"
              >
                {c.linkBtn}
              </button>
            </form>
            {joinFeedback && (
              <p
                className={`text-xs rounded-xl px-3 py-2 ${
                  joinFeedback.ok
                    ? 'bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                }`}
              >
                {joinFeedback.message}
              </p>
            )}
          </section>

          <section className="lg:col-span-7 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">{c.parentReportTitle}</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.statTalim}</p>
                <p className="font-mono text-lg font-semibold mt-1">
                  {c.jilidShort} {placementLevel ?? 1}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.statStreak}</p>
                <p className="font-mono text-lg font-semibold mt-1 tabular-nums">
                  {streakDays} {c.dayShort}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.statTadarus}</p>
                <p className="font-mono text-lg font-semibold mt-1 tabular-nums">
                  {pagesRead.toFixed(1)} {c.pageShort}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F4F7F4] dark:bg-[#19231E] p-3.5">
                <p className="text-[11px] text-[#5E6E66] dark:text-[#8FA097]">{c.statTahfidz}</p>
                <p className="font-mono text-lg font-semibold mt-1 tabular-nums">
                  {tahfidzItems.length} {c.ayahShort}
                </p>
              </div>
            </div>
            <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">
              {c.linkedClassesNote(joinedClasses.filter((m) => m.memberRole === 'orangtua').length)}
            </p>
          </section>

          <section className="lg:col-span-12 rounded-3xl border border-[#DCE3DD] dark:border-[#24302A] bg-white dark:bg-[#131A17] p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#17211C] dark:text-[#EEF2EE]">
                {c.parentFeedTitle(parentSubmissions.length)}
              </h2>
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.parentFeedDesc}</p>
            </div>
            {joinedClasses.filter((m) => m.memberRole === 'orangtua').length === 0 ? (
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.parentFeedNoClass}</p>
            ) : parentSubmissions.length === 0 ? (
              <p className="text-xs text-[#5E6E66] dark:text-[#8FA097]">{c.parentFeedEmpty}</p>
            ) : (
              <div className="divide-y divide-[#ECEFEC] dark:divide-[#1E2823]">
                {parentSubmissions.map((sub) => (
                  <div key={sub.submissionId} className="py-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-[#17211C] dark:text-[#EEF2EE]">{sub.studentName}</p>
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#E8F1EC] dark:bg-[#173024] text-[#0F5132] dark:text-[#8AD1A8]">
                          {sourceBadge(sub.source)}
                        </span>
                      </div>
                      <p className="text-[#4F5E56] dark:text-[#9FB0A7] tabular-nums">
                        {sub.dateKey} · {sub.className} · <strong>QS. {sub.surahName}:{sub.ayahNumber}</strong> ·{' '}
                        {c.notesCount(sub.flagCount)}
                      </p>
                      {sub.teacherNote && (
                        <p className="text-[#0F5132] dark:text-[#8AD1A8]">
                          {c.teacherNoteLabel}: {sub.teacherNote}
                        </p>
                      )}
                    </div>
                    {sub.status === 'reviewed' && sub.reviewTag ? (
                      <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${tagStyle(sub.reviewTag)}`}>
                        {tagLabel(sub.reviewTag)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-700 dark:text-amber-300">
                        <Clock className="w-3 h-3" />
                        {c.waitingReview}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
