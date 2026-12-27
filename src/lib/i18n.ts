export type AppLanguage = 'id' | 'en' | 'ar';

export const LANGUAGE_OPTIONS: { code: AppLanguage; label: string; short: string }[] = [
  { code: 'id', label: 'Indonesia', short: 'ID' },
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'ar', label: 'العربية', short: 'ع' },
];

export interface UIStrings {
  brandSub: string;
  home: string;
  coreSection: string;
  ibadahSection: string;
  settings: string;
  menu: string;
  closeMenu: string;
  openMenu: string;
  login: string;
  account: string;
  toggleTheme: string;
  lightMode: string;
  darkMode: string;
  languageLabel: string;
  viewTitles: {
    home: string;
    talim: string;
    tadarus: string;
    tahfidz: string;
    tafhim: string;
    tadabbur: string;
    ustadz: string;
    kelas: string;
    ibadah: string;
    settings: string;
  };
  roleLabels: {
    institusi: string;
    guru: string;
    santri: string;
    orangtua: string;
  };
  switchRoleLabel: string;
  kelasNavLabel: string;
  pillars: {
    talim: { title: string; sub: string };
    tadarus: { title: string; sub: string };
    tahfidz: { title: string; sub: string };
    tafhim: { title: string; sub: string };
    tadabbur: { title: string; sub: string };
    ustadz: { title: string; sub: string };
  };
  askUstadzTooltip: string;
  ibadahLabels: {
    jadwal: string;
    jadwalFull: string;
    kiblat: string;
    kiblatFull: string;
    sholat: string;
    sholatFull: string;
    doa: string;
    doaFull: string;
    dzikir: string;
    dzikirFull: string;
    hadits: string;
    haditsFull: string;
    ramadhan: string;
    ramadhanFull: string;
    umroh: string;
    umrohFull: string;
    jenazah: string;
    jenazahFull: string;
  };
  dashboard: {
    greeting: string;
    greetingNamed: (name: string) => string;
    nextPrayer: (name: string, time: string, rem: string) => string;
    fallbackSubtitle: string;
    makkahClock: string;
    continueRead: (surah: string, ayah: number) => string;
    mainPrograms: string;
    talimCompleted: (done: number, total: number) => string;
    dailyWorship: string;
    allMenu: string;
    dailyVerseTab: string;
    dailyDoaTab: string;
    writeReflection: string;
    viewAllDoa: string;
    copiedDoa: string;
    copyDoaAria: string;
    prevSlideAria: string;
    nextSlideAria: string;
    pauseAutoAria: string;
    playAutoAria: string;
    streak: string;
    daysUnit: string;
    totalXp: string;
    tadarusLabel: string;
    pagesUnit: string;
    memorizeJournal: string;
    ramadhanLabel: string;
    ramadhanDays: (days: number) => string;
    qadhaLink: string;
    donationTitle: string;
    donationTag: string;
    donationBody: string;
    donationButton: string;
    donationModalTitle: string;
    donationModalSubtitle: string;
    donationTiersLabel: string;
    donationCustomNote: string;
    donationContactLabel: string;
    donationCopyEmail: string;
    donationCopiedEmail: string;
    donationClose: string;
    prayerNames: Record<string, string>;
  };
  settingsView: {
    eyebrow: string;
    heading: string;
    syncTitle: string;
    syncDesc: string;
    signInGoogle: string;
    signOut: string;
    defaultUser: string;
    themeTitle: string;
    themeDesc: string;
    langTitle: string;
    langDesc: string;
    cityTitle: string;
    cityDesc: string;
    pwaTitle: string;
    pwaDesc: string;
  };
}

export const STRINGS: Record<AppLanguage, UIStrings> = {
  id: {
    brandSub: "Al-Qur'an & Ibadah",
    home: 'Beranda',
    coreSection: "6 Pilar Utama",
    ibadahSection: 'Sarana Ibadah',
    settings: 'Pengaturan',
    menu: 'Menu',
    closeMenu: 'Tutup menu',
    openMenu: 'Buka menu navigasi',
    login: 'Masuk',
    account: 'Akun',
    toggleTheme: 'Ubah tema',
    lightMode: 'Terang',
    darkMode: 'Gelap',
    languageLabel: 'Bahasa',
    viewTitles: {
      home: 'Beranda',
      talim: "Ta'lim · Belajar Baca",
      tadarus: 'Tadarus & AI Tahsin',
      tahfidz: 'Tahfidz & Murojaah',
      tafhim: 'Tafhim · Mushaf 30 Juz',
      tadabbur: 'Tadabbur · Jurnal Ayat',
      ustadz: 'AI Ustadz · Forum Tanya Jawab',
      kelas: 'Kelas & Multi-Tenant',
      ibadah: 'Sarana Ibadah',
      settings: 'Pengaturan',
    },
    roleLabels: {
      institusi: 'Institusi',
      guru: 'Guru / Ustadz',
      santri: 'Santri',
      orangtua: 'Orang Tua',
    },
    switchRoleLabel: 'Ganti Mode Akun',
    kelasNavLabel: 'Kelas & Lembaga',
    pillars: {
      talim: { title: "Ta'lim", sub: 'Belajar Baca' },
      tadarus: { title: 'Tadarus', sub: 'AI Tahsin' },
      tahfidz: { title: 'Tahfidz', sub: 'Hafalan' },
      tafhim: { title: 'Tafhim', sub: '30 Juz & Tafsir' },
      tadabbur: { title: 'Tadabbur', sub: 'Jurnal Ayat' },
      ustadz: { title: 'AI Ustadz', sub: 'Forum Islami' },
    },
    askUstadzTooltip: 'Tanya Ustadz',
    ibadahLabels: {
      jadwal: 'Jadwal',
      jadwalFull: 'Jadwal Sholat',
      kiblat: 'Kiblat',
      kiblatFull: 'Arah Kiblat',
      sholat: 'Sholat',
      sholatFull: 'Panduan Sholat',
      doa: 'Doa',
      doaFull: 'Doa Harian',
      dzikir: 'Tasbih',
      dzikirFull: 'Dzikir & Tasbih',
      hadits: 'Hadits',
      haditsFull: 'Kuis Hadits',
      ramadhan: 'Qadha',
      ramadhanFull: 'Ramadhan & Qadha',
      umroh: 'Umroh',
      umrohFull: 'Panduan Umroh',
      jenazah: 'Jenazah',
      jenazahFull: 'Panduan Jenazah',
    },
    dashboard: {
      greeting: "Assalamu'alaikum",
      greetingNamed: (name) => `Assalamu'alaikum, ${name}`,
      nextPrayer: (name, time, rem) => `Menuju ${name} pukul ${time} (${rem})`,
      fallbackSubtitle: 'Lanjutkan rutinitas belajar, tadarus, dan ibadah harian Anda.',
      makkahClock: 'Makkah (AST)',
      continueRead: (surah, ayah) => `Lanjut ${surah}:${ayah}`,
      mainPrograms: "Program Utama Al-Qur'an",
      talimCompleted: (done, total) => `${done}/${total} Ta'lim selesai`,
      dailyWorship: 'Menu Ibadah Harian',
      allMenu: 'Semua menu',
      dailyVerseTab: 'Ayat Hari Ini',
      dailyDoaTab: 'Doa Pilihan',
      writeReflection: 'Tulis refleksi',
      viewAllDoa: 'Lihat semua doa',
      copiedDoa: 'Doa lengkap (Arab & arti) disalin.',
      copyDoaAria: 'Salin doa',
      prevSlideAria: 'Sebelumnya',
      nextSlideAria: 'Berikutnya',
      pauseAutoAria: 'Jeda geser otomatis',
      playAutoAria: 'Jalankan geser otomatis',
      streak: 'Konsistensi',
      daysUnit: 'hari',
      totalXp: 'Total XP',
      tadarusLabel: 'Tadarus',
      pagesUnit: 'hlm',
      memorizeJournal: 'Hafalan & Jurnal',
      ramadhanLabel: 'Menuju 1 Ramadhan:',
      ramadhanDays: (d) => `${d} hari`,
      qadhaLink: 'Qadha',
      donationTitle: 'Dukung Pengembangan iqra+',
      donationTag: 'Infaq Jariyah',
      donationBody:
        "Bantu iqra+ tetap bebas iklan, ringan, dan dapat diakses gratis oleh lebih banyak pembelajar Al-Qur'an.",
      donationButton: 'Dukung Sekarang',
      donationModalTitle: 'Dukung iqra+',
      donationModalSubtitle:
        'Setiap dukungan Anda membantu biaya server, pengembangan AI Tahsin, dan pemeliharaan fitur gratis untuk umat.',
      donationTiersLabel: 'Pilihan Nominal Infaq (Referensi)',
      donationCustomNote:
        'Untuk menjaga keamanan dan transparansi, kami belum mencantumkan nomor rekening otomatis di aplikasi. Hubungi tim resmi iqra+ melalui email di bawah untuk informasi kanal donasi/QRIS terverifikasi.',
      donationContactLabel: 'Kontak Resmi Donasi',
      donationCopyEmail: 'Salin Email',
      donationCopiedEmail: 'Email resmi disalin.',
      donationClose: 'Tutup',
      prayerNames: {
        Subuh: 'Subuh',
        Dzuhur: 'Dzuhur',
        Ashar: 'Ashar',
        Maghrib: 'Maghrib',
        Isya: 'Isya',
      },
    },
    settingsView: {
      eyebrow: 'Pengaturan',
      heading: 'Akun & Preferensi iqra+',
      syncTitle: 'Sinkronisasi Akun',
      syncDesc:
        "Masuk dengan Google untuk menyinkronkan progres Ta'lim, setoran Tadarus, jadwal Tahfidz, dan jurnal Tadabbur secara real-time di Firestore.",
      signInGoogle: 'Masuk dengan Google',
      signOut: 'Keluar',
      defaultUser: 'Pengguna iqra+',
      themeTitle: 'Tema Tampilan',
      themeDesc: 'Pilih mode terang atau gelap yang nyaman di mata.',
      langTitle: 'Bahasa Antarmuka',
      langDesc: 'Tersedia dalam Bahasa Indonesia, English, dan العربية.',
      cityTitle: 'Kota Jadwal Sholat',
      cityDesc: 'Digunakan untuk waktu sholat & arah kiblat.',
      pwaTitle: 'Aplikasi Offline (PWA)',
      pwaDesc: 'Pasang iqra+ ke layar utama perangkat Anda.',
    },
  },
  en: {
    brandSub: "Qur'an & Worship",
    home: 'Home',
    coreSection: "6 Core Pillars",
    ibadahSection: 'Daily Worship',
    settings: 'Settings',
    menu: 'Menu',
    closeMenu: 'Close menu',
    openMenu: 'Open navigation menu',
    login: 'Sign In',
    account: 'Account',
    toggleTheme: 'Toggle theme',
    lightMode: 'Light',
    darkMode: 'Dark',
    languageLabel: 'Language',
    viewTitles: {
      home: 'Home',
      talim: "Ta'lim · Learn to Read",
      tadarus: 'Tadarus & AI Tahsin',
      tahfidz: 'Tahfidz & Review',
      tafhim: 'Tafhim · 30 Juz Mushaf',
      tadabbur: 'Tadabbur · Verse Journal',
      ustadz: 'AI Ustadz · Islamic Q&A Forum',
      kelas: 'Classes & Institution',
      ibadah: 'Daily Worship',
      settings: 'Settings',
    },
    roleLabels: {
      institusi: 'Institution',
      guru: 'Teacher / Ustadz',
      santri: 'Student',
      orangtua: 'Parent',
    },
    switchRoleLabel: 'Switch Account Role',
    kelasNavLabel: 'Classes & Org',
    pillars: {
      talim: { title: "Ta'lim", sub: 'Learn to Read' },
      tadarus: { title: 'Tadarus', sub: 'AI Tahsin' },
      tahfidz: { title: 'Tahfidz', sub: 'Memorize' },
      tafhim: { title: 'Tafhim', sub: '30 Juz & Tafsir' },
      tadabbur: { title: 'Tadabbur', sub: 'Verse Journal' },
      ustadz: { title: 'AI Ustadz', sub: 'Islamic Q&A' },
    },
    askUstadzTooltip: 'Ask Ustadz',
    ibadahLabels: {
      jadwal: 'Prayer',
      jadwalFull: 'Prayer Times',
      kiblat: 'Qibla',
      kiblatFull: 'Qibla Compass',
      sholat: 'Salah',
      sholatFull: 'Salah Guide',
      doa: 'Duas',
      doaFull: 'Daily Duas',
      dzikir: 'Tasbih',
      dzikirFull: 'Dhikr & Tasbih',
      hadits: 'Hadith',
      haditsFull: 'Hadith Quiz',
      ramadhan: 'Qadha',
      ramadhanFull: 'Ramadan & Qadha',
      umroh: 'Umrah',
      umrohFull: 'Umrah Guide',
      jenazah: 'Janazah',
      jenazahFull: 'Janazah Guide',
    },
    dashboard: {
      greeting: "Assalamu'alaikum",
      greetingNamed: (name) => `Assalamu'alaikum, ${name}`,
      nextPrayer: (name, time, rem) => `Next: ${name} at ${time} (${rem})`,
      fallbackSubtitle: "Continue your daily Qur'an learning, recitation, and worship routine.",
      makkahClock: 'Makkah (AST)',
      continueRead: (surah, ayah) => `Resume ${surah}:${ayah}`,
      mainPrograms: "Core Qur'an Programs",
      talimCompleted: (done, total) => `${done}/${total} Ta'lim done`,
      dailyWorship: 'Daily Worship Tools',
      allMenu: 'All tools',
      dailyVerseTab: 'Verse of the Day',
      dailyDoaTab: 'Featured Dua',
      writeReflection: 'Write reflection',
      viewAllDoa: 'Browse all duas',
      copiedDoa: 'Full dua (Arabic & meaning) copied.',
      copyDoaAria: 'Copy dua',
      prevSlideAria: 'Previous slide',
      nextSlideAria: 'Next slide',
      pauseAutoAria: 'Pause auto-slide',
      playAutoAria: 'Play auto-slide',
      streak: 'Streak',
      daysUnit: 'days',
      totalXp: 'Total XP',
      tadarusLabel: 'Tadarus',
      pagesUnit: 'pg',
      memorizeJournal: 'Memorized & Journal',
      ramadhanLabel: 'Until 1 Ramadan:',
      ramadhanDays: (d) => `${d} days`,
      qadhaLink: 'Qadha',
      donationTitle: 'Support iqra+ Development',
      donationTag: 'Sadaqah Jariyah',
      donationBody:
        "Help keep iqra+ ad-free, fast, and freely accessible for more Qur'an learners around the world.",
      donationButton: 'Support Now',
      donationModalTitle: 'Support iqra+',
      donationModalSubtitle:
        'Your support helps cover hosting, AI Tahsin features, and ongoing free maintenance for the community.',
      donationTiersLabel: 'Suggested Support Amounts',
      donationCustomNote:
        'For security and transparency, no bank account details are hardcoded in this app. Contact the official iqra+ team below to request verified transfer or QRIS details.',
      donationContactLabel: 'Official Support Email',
      donationCopyEmail: 'Copy Email',
      donationCopiedEmail: 'Support email copied.',
      donationClose: 'Close',
      prayerNames: {
        Subuh: 'Fajr',
        Dzuhur: 'Dhuhr',
        Ashar: 'Asr',
        Maghrib: 'Maghrib',
        Isya: 'Isha',
      },
    },
    settingsView: {
      eyebrow: 'Settings',
      heading: 'Account & Preferences',
      syncTitle: 'Account Sync',
      syncDesc:
        "Sign in with Google to sync your Ta'lim progress, Tadarus logs, Tahfidz schedule, and Tadabbur journal in real time.",
      signInGoogle: 'Sign in with Google',
      signOut: 'Sign Out',
      defaultUser: 'iqra+ Learner',
      themeTitle: 'Appearance Theme',
      themeDesc: 'Choose a comfortable light or dark mode.',
      langTitle: 'Interface Language',
      langDesc: 'Available in Bahasa Indonesia, English, and العربية.',
      cityTitle: 'Prayer Times City',
      cityDesc: 'Used for prayer schedules and Qibla direction.',
      pwaTitle: 'Offline App (PWA)',
      pwaDesc: 'Install iqra+ to your device home screen.',
    },
  },
  ar: {
    brandSub: 'القرآن والعبادات',
    home: 'الرئيسية',
    coreSection: 'الأركان الستة الرئيسية',
    ibadahSection: 'العبادات اليومية',
    settings: 'الإعدادات',
    menu: 'القائمة',
    closeMenu: 'إغلاق القائمة',
    openMenu: 'فتح القائمة',
    login: 'دخول',
    account: 'حسابي',
    toggleTheme: 'تغيير المظهر',
    lightMode: 'فاتح',
    darkMode: 'داكن',
    languageLabel: 'اللغة',
    viewTitles: {
      home: 'الرئيسية',
      talim: 'التعليم · تعلّم القراءة',
      tadarus: 'التدارس وتحسين التلاوة',
      tahfidz: 'التحفيظ والمراجعة',
      tafhim: 'التفهيم · المصحف والتفسير',
      tadabbur: 'التدبر · يوميات الآيات',
      ustadz: 'أستاذ الذكاء · منتدى الأسئلة الإسلامية',
      kelas: 'الفصول والمؤسسات',
      ibadah: 'العبادات اليومية',
      settings: 'الإعدادات',
    },
    roleLabels: {
      institusi: 'مؤسسة',
      guru: 'معلم / أستاذ',
      santri: 'طالب',
      orangtua: 'ولي أمر',
    },
    switchRoleLabel: 'تبديل نوع الحساب',
    kelasNavLabel: 'الفصول والمؤسسة',
    pillars: {
      talim: { title: 'التعليم', sub: 'تعلّم القراءة' },
      tadarus: { title: 'التدارس', sub: 'تحسين ذكي' },
      tahfidz: { title: 'التحفيظ', sub: 'حفظ ومراجعة' },
      tafhim: { title: 'التفهيم', sub: '٣٠ جزءاً وتفسير' },
      tadabbur: { title: 'التدبر', sub: 'يوميات الآيات' },
      ustadz: { title: 'أستاذ الذكاء', sub: 'منتدى إسلامي' },
    },
    askUstadzTooltip: 'اسأل الأستاذ',
    ibadahLabels: {
      jadwal: 'الصلاة',
      jadwalFull: 'مواقيت الصلاة',
      kiblat: 'القبلة',
      kiblatFull: 'اتجاه القبلة',
      sholat: 'صفة الصلاة',
      sholatFull: 'دليل الصلاة',
      doa: 'الأدعية',
      doaFull: 'الأدعية اليومية',
      dzikir: 'التسبيح',
      dzikirFull: 'الأذكار والتسبيح',
      hadits: 'الحديث',
      haditsFull: 'مسابقة الحديث',
      ramadhan: 'القضاء',
      ramadhanFull: 'رمضان والقضاء',
      umroh: 'العمرة',
      umrohFull: 'دليل العمرة',
      jenazah: 'الجنازة',
      jenazahFull: 'أحكام الجنازة',
    },
    dashboard: {
      greeting: 'السلام عليكم',
      greetingNamed: (name) => `السلام عليكم، ${name}`,
      nextPrayer: (name, time, rem) => `الصلاة القادمة: ${name} الساعة ${time} (${rem})`,
      fallbackSubtitle: 'واصل روتينك اليومي في تعلم القرآن وتلاوته وعباداتك.',
      makkahClock: 'مكة المكرمة',
      continueRead: (surah, ayah) => `متابعة ${surah}:${ayah}`,
      mainPrograms: 'برامج القرآن الأساسية',
      talimCompleted: (done, total) => `${done}/${total} دروس مكتملة`,
      dailyWorship: 'أدوات العبادة اليومية',
      allMenu: 'كل الأدوات',
      dailyVerseTab: 'آية اليوم',
      dailyDoaTab: 'دعاء مختار',
      writeReflection: 'اكتب تدبرك',
      viewAllDoa: 'عرض كل الأدعية',
      copiedDoa: 'تم نسخ الدعاء كاملاً.',
      copyDoaAria: 'نسخ الدعاء',
      prevSlideAria: 'السابق',
      nextSlideAria: 'التالي',
      pauseAutoAria: 'إيقاف التبديل التلقائي',
      playAutoAria: 'تشغيل التبديل التلقائي',
      streak: 'الاستمرارية',
      daysUnit: 'يوم',
      totalXp: 'مجموع النقاط',
      tadarusLabel: 'التدارس',
      pagesUnit: 'صفحة',
      memorizeJournal: 'الحفظ واليوميات',
      ramadhanLabel: 'المتبقي لرمضان:',
      ramadhanDays: (d) => `${d} يوماً`,
      qadhaLink: 'القضاء',
      donationTitle: 'ادعم تطوير تطبيق iqra+',
      donationTag: 'صدقة جارية',
      donationBody:
        'ساهم في بقاء التطبيق خالياً من الإعلانات ومجانياً ليصل إلى أكبر عدد من متعلمي القرآن الكريم.',
      donationButton: 'ادعم التطبيق',
      donationModalTitle: 'دعم تطبيق iqra+',
      donationModalSubtitle:
        'مساهمتك تساعد في تغطية تكاليف الخوادم وميزات التحسين الذكي واستمرار التطبيق مجاناً.',
      donationTiersLabel: 'مبالغ دعم مقترحة',
      donationCustomNote:
        'حرصاً على الشفافية والأمان، لم نضع أرقام حسابات مصرفية ثابتة داخل التطبيق. تواصل عبر البريد الرسمي أدناه للحصول على قنوات التبرع الموثقة.',
      donationContactLabel: 'البريد الرسمي للدعم',
      donationCopyEmail: 'نسخ البريد',
      donationCopiedEmail: 'تم نسخ البريد الرسمي.',
      donationClose: 'إغلاق',
      prayerNames: {
        Subuh: 'الفجر',
        Dzuhur: 'الظهر',
        Ashar: 'العصر',
        Maghrib: 'المغرب',
        Isya: 'العشاء',
      },
    },
    settingsView: {
      eyebrow: 'الإعدادات',
      heading: 'الحساب والتفضيلات',
      syncTitle: 'مزامنة الحساب',
      syncDesc:
        'سجّل الدخول عبر Google لمزامنة تقدم التعليم والتدارس والتحفيظ ويوميات التدبر بشكل فوري.',
      signInGoogle: 'تسجيل الدخول عبر Google',
      signOut: 'تسجيل الخروج',
      defaultUser: 'مستخدم iqra+',
      themeTitle: 'مظهر التطبيق',
      themeDesc: 'اختر الوضع الفاتح أو الداكن المريح للعين.',
      langTitle: 'لغة الواجهة',
      langDesc: 'متوفر باللغة الإندونيسية والإنجليزية والعربية.',
      cityTitle: 'مدينة مواقيت الصلاة',
      cityDesc: 'تُستخدم لحساب أوقات الصلاة واتجاه القبلة.',
      pwaTitle: 'التطبيق دون إنترنت (PWA)',
      pwaDesc: 'ثبّت تطبيق iqra+ على الشاشة الرئيسية لجهازك.',
    },
  },
};
