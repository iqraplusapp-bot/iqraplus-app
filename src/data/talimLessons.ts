export type TalimMethodId =
  | 'iqro'
  | 'qiroati'
  | 'ummi'
  | 'tilawati'
  | 'yanbua'
  | 'baghdadi'
  | 'wafa';

export interface TalimMethod {
  id: TalimMethodId;
  name: string;
  arabicName: string;
  origin: string;
  tagline: string;
  description: string;
  approach: string;
  rhythmGuide: string;
  targetAudience: string;
  volumes: number;
  tint: string;
  volumeTips: Record<number, string>;
}

export interface TalimDrillPhrase {
  arabic: string;
  latin: string;
  focus: string;
  surahNumber?: number;
  ayahNumber?: number;
}

export interface TalimExercise {
  id: string;
  prompt: string;
  arabic?: string;
  audioHint?: boolean;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TalimLesson {
  id: string;
  volume: number;
  title: string;
  subtitle: string;
  xpReward: number;
  arabicFocus: string;
  drillPhrases: TalimDrillPhrase[];
  exercises: TalimExercise[];
}

export const TALIM_METHODS: TalimMethod[] = [
  {
    id: 'iqro',
    name: "Iqro'",
    arabicName: 'إقرأ',
    origin: 'Yogyakarta (TPA/TPQ)',
    tagline: 'Belajar cepat langsung baca tanpa mengeja',
    description:
      'Metode bertahap 6 jilid yang membiasakan santri langsung membaca bunyi huruf berharokat tanpa perlu mengeja satu per satu.',
    approach: 'CBSA (Cara Belajar Santri Aktif) & privat baca-simak',
    rhythmGuide: 'Tempo sedang, fokus ketepatan huruf & panjang-pendek (mad)',
    targetAudience: 'Anak TPQ, pemula remaja & dewasa',
    volumes: 6,
    tint: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    volumeTips: {
      1: "Iqro' 1: Baca langsung putus-putus dengan tegas (A-Ba-Ta), jangan diseret panjang.",
      2: "Iqro' 2: Mulai latih huruf sambung & bedakan bacaan pendek vs panjang 2 harakat.",
      3: "Iqro' 3: Jernihkan vokal kasrah (i) & dammah (u) tanpa mencampurkan bunyi.",
      4: "Iqro' 4: Mantapkan tanwin, huruf sukun, serta pantulan Qalqalah ringan.",
      5: "Iqro' 5: Latih waqaf, tasydid, dan hukum dengung ghunnah 2 harakat.",
      6: "Iqro' 6: Terapkan hukum Idgham, Iqlab, Ikhfa, dan tanda waqaf pada potongan ayat.",
    },
  },
  {
    id: 'qiroati',
    name: "Qiro'ati",
    arabicName: 'قراءتي',
    origin: 'Semarang (Pesantren & TPQ)',
    tagline: 'Disiplin makhraj, sifat huruf & tartil',
    description:
      'Menekankan ketepatan makharijul huruf dan sifat huruf sejak pertemuan pertama dengan prinsip langsung, praktis, dan berstandar guru bersyahadah.',
    approach: 'Privat & klasikal dengan disiplin koreksi makhraj ketat',
    rhythmGuide: 'Tartil mantap, konsisten menjaga tempo dan ketebalan huruf',
    targetAudience: 'TPQ terstruktur & santri yang mengejar tartil presisi',
    volumes: 6,
    tint: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
    volumeTips: {
      1: "Qiro'ati 1: Perhatikan makhraj setiap huruf dengan bibir & lidah tepat pada posisinya.",
      2: "Qiro'ati 2: Hindari bunyi miring (imalah) pada huruf tebal seperti ص ض ط ظ.",
      3: "Qiro'ati 3: Pastikan alif mati sesudah fathah dibaca stabil 2 harakat tanpa goyang.",
      4: "Qiro'ati 4: Tekan huruf bertasydid dengan jelas sebelum melanjutkan ke huruf berikutnya.",
      5: "Qiro'ati 5: Jaga ukuran dengung nun/mim tasydid secara merata dan seimbang.",
      6: "Qiro'ati 6: Latih bacaan Gharib/Musykilat (Imalah, Isymam, Naql, Saktah) dengan tartil.",
    },
  },
  {
    id: 'ummi',
    name: 'Ummi',
    arabicName: 'أمي',
    origin: 'Surabaya (Sekolah & Keluarga)',
    tagline: 'Mudah, menyenangkan & menyentuh hati',
    description:
      'Mengusung prinsip langsung (talaqqi) dengan nuansa hangat dan irama murattal yang konsisten sehingga santri nyaman mengulang sampai lancar.',
    approach: 'Talaqqi, musyafahah, klasikal baca-simak & evaluasi bertahap',
    rhythmGuide: 'Murattal tenang, lembut, dan mudah diikuti anak maupun dewasa',
    targetAudience: 'Sekolah Islam, majelis taklim & keluarga',
    volumes: 6,
    tint: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300',
    volumeTips: {
      1: 'Ummi 1: Dengarkan contoh suara terlebih dahulu, lalu tirukan dengan rileks & tersenyum.',
      2: 'Ummi 2: Ulangi pola huruf sambung bersama irama murattal hingga mengalir alami.',
      3: 'Ummi 3: Latih panjang 2 harakat (fathah panjang, ya sukun, waw sukun) secara konsisten.',
      4: 'Ummi 4: Rasakan perbedaan tegas antara huruf sukun, tasydid, dan bunyi tanwin.',
      5: 'Ummi 5: Perhalus dengung pada lafadz Allah (tafkhim/tarqiq) & bacaan bertajwid.',
      6: 'Ummi 6: Padukan kefasihan waqaf, ibtida, dan irama murattal pada ayat pilihan.',
    },
  },
  {
    id: 'tilawati',
    name: 'Tilawati',
    arabicName: 'تلاوتي',
    origin: 'Surabaya (Klasikal & Irama)',
    tagline: 'Ciri khas lagu Rost (datar, naik, turun)',
    description:
      'Memadukan pembelajaran klasikal menggunakan peraga dan baca-simak dengan pola irama Rost 3 nada agar proses belajar lebih hidup dan seirama.',
    approach: 'Klasikal 3 nada Rost + privat baca-simak bergiliran',
    rhythmGuide: 'Lagu Rost 3 nada: Datar → Naik → Turun secara teratur',
    targetAudience: 'Kelas kelompok, madrasah & halaqah dewasa',
    volumes: 6,
    tint: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    volumeTips: {
      1: 'Tilawati 1: Gunakan nada Datar untuk baris pertama, Naik di baris kedua, Turun di penutup.',
      2: 'Tilawati 2: Jaga ketukan stabil saat menyambung huruf dengan irama Rost.',
      3: 'Tilawati 3: Naikkan intonasi halus pada vokal kasrah & dammah agar bunyi terdengar bulat.',
      4: 'Tilawati 4: Pertahankan dengung 2 ketukan penuh tanpa terburu-buru menurunkan nada.',
      5: 'Tilawati 5: Latih peralihan waqaf dan baca-simak berjamaah secara serempak.',
      6: 'Tilawati 6: Terapkan nada Rost pada ayat pendek Juz Amma dengan tajwid utuh.',
    },
  },
  {
    id: 'yanbua',
    name: "Yanbu'a",
    arabicName: 'ينبوع',
    origin: 'Kudus (Pesantren Tahfidz)',
    tagline: 'Baca, tulis & hafal standar Rasm Utsmani',
    description:
      'Thoriqoh belajar membaca, menulis pegon/Arab, dan menghafal Al-Qur’an yang disusun mengikuti standar Mushaf Rasm Utsmani dari tingkat dasar.',
    approach: 'Talaqqi musyafahah, latihan tulis & pengenalan tanda Rasm Utsmani',
    rhythmGuide: 'Tartil tegas, menghormati setiap tanda waqaf Rasm Utsmani',
    targetAudience: 'Pesantren, madrasah diniyah & penghafal Al-Qur’an',
    volumes: 6,
    tint: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
    volumeTips: {
      1: "Yanbu'a 1: Perhatikan bentuk huruf asli Rasm Utsmani beserta titik dan cara penulisannya.",
      2: "Yanbu'a 2: Latih huruf sambung serta perhatikan tanda sukun bundar/oval Utsmani.",
      3: "Yanbu'a 3: Bedakan hamzah washal dan hamzah qatha' saat mulai membaca ayat.",
      4: "Yanbu'a 4: Jaga kestabilan mad thabi'i & alif kecil (fathah tegak) pada kata Arab.",
      5: "Yanbu'a 5: Latih nun/mim sukun, idgham, dan bacaan ikhfa dengan dengung pas.",
      6: "Yanbu'a 6: Kuasai bacaan Gharib & adab waqaf-ibtida sebagai bekal hafalan.",
    },
  },
  {
    id: 'baghdadi',
    name: 'Al-Baghdadi',
    arabicName: 'البغدادي',
    origin: 'Tradisi Pesantren Nusantara',
    tagline: 'Metode klasik ejaan huruf & harakat',
    description:
      'Metode klasik tertua (Qa\'idah Baghdadiyah) yang membangun ketelitian struktural dengan mengeja huruf, harakat, dan bunyi akhirnya secara sistematis.',
    approach: 'Eja analitis → susun suku kata → lancar juz awal',
    rhythmGuide: 'Berirama klasik (ejaan berulang) untuk memperkuat daya ingat huruf',
    targetAudience: 'Pesantren salaf, pembelajar analitis & pelestari tradisi',
    volumes: 6,
    tint: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
    volumeTips: {
      1: 'Al-Baghdadi 1: Sebut nama hurufnya dahulu (Alif-Ba-Ta) lalu kenali posisi titiknya.',
      2: 'Al-Baghdadi 2: Eja harakatnya (Ba fathah ba, Ba kasrah bi, Ba dammah bu).',
      3: 'Al-Baghdadi 3: Latih perpaduan tanwin (an, in, un) & tasydid secara berulang.',
      4: 'Al-Baghdadi 4: Rangkai dua hingga tiga suku kata menjadi kata utuh yang lancar.',
      5: 'Al-Baghdadi 5: Kenali hukum tajwid pokok sebelum beralih ke ayat panjang.',
      6: 'Al-Baghdadi 6: Uji kelancaran membaca surah-surah Juz Amma tanpa lagi mengeja.',
    },
  },
  {
    id: 'wafa',
    name: 'Wafa',
    arabicName: 'وفا',
    origin: 'Surabaya (Otak Kanan & Hijaz)',
    tagline: 'Belajar ceria ramah otak kanan & lagu Hijaz',
    description:
      'Menghadirkan pengalaman belajar hangat dengan dukungan cerita visual, gerakan makhraj, dan irama Hijaz khas sehingga mudah melekat bagi pemula.',
    approach: 'Visual, auditori & kinestetik dengan nada Hijaz ceria',
    rhythmGuide: 'Irama Hijaz lembut yang membantu konsistensi panjang-pendek bacaan',
    targetAudience: 'Anak usia dini, keluarga & pemula yang suka audio-visual',
    volumes: 6,
    tint: 'bg-cyan-50 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
    volumeTips: {
      1: 'Wafa 1: Bayangkan asosiasi bentuk huruf & dengarkan suara agar cepat menempel.',
      2: 'Wafa 2: Ikuti irama ceria saat menghubungkan dua huruf berharokat fathah.',
      3: 'Wafa 3: Ayunkan suara 2 ketukan penuh saat menemukan tanda baca panjang.',
      4: 'Wafa 4: Gunakan penanda gerak bibir untuk membedakan kasrah, dammah, & sukun.',
      5: 'Wafa 5: Nikmati alunan ghunnah dengan tenang saat berlatih dengung & tasydid.',
      6: 'Wafa 6: Satukan nada Hijaz dengan hukum tajwid lengkap pada potongan ayat.',
    },
  },
];

export const HIJAIYAH_LETTERS = [
  { ar: 'ا', name: 'Alif', makhraj: 'Jauf (rongga tenggorokan)' },
  { ar: 'ب', name: 'Ba', makhraj: 'Syafatan (dua bibir)' },
  { ar: 'ت', name: 'Ta', makhraj: 'Ujung lidah & pangkal gigi seri atas' },
  { ar: 'ث', name: 'Tsa', makhraj: 'Ujung lidah & tepi gigi seri atas' },
  { ar: 'ج', name: 'Jim', makhraj: 'Tengah lidah & langit-langit' },
  { ar: 'ح', name: 'Ha', makhraj: 'Tengah tenggorokan' },
  { ar: 'خ', name: 'Kha', makhraj: 'Atas tenggorokan' },
  { ar: 'د', name: 'Dal', makhraj: 'Ujung lidah & pangkal gigi seri atas' },
  { ar: 'ذ', name: 'Dzal', makhraj: 'Ujung lidah & tepi gigi seri atas' },
  { ar: 'ر', name: 'Ra', makhraj: 'Punggung ujung lidah & gusi atas' },
  { ar: 'ز', name: 'Zay', makhraj: 'Ujung lidah & gigi seri bawah' },
  { ar: 'س', name: 'Sin', makhraj: 'Ujung lidah & gigi seri bawah' },
  { ar: 'ش', name: 'Syin', makhraj: 'Tengah lidah & langit-langit' },
  { ar: 'ص', name: 'Shad', makhraj: 'Ujung lidah & gigi bawah (tebal)' },
  { ar: 'ض', name: 'Dhad', makhraj: 'Sisi lidah & geraham atas' },
  { ar: 'ط', name: 'Tha', makhraj: 'Ujung lidah & pangkal gigi atas (tebal)' },
  { ar: 'ظ', name: 'Zha', makhraj: 'Ujung lidah & tepi gigi atas (tebal)' },
  { ar: 'ع', name: 'Ain', makhraj: 'Tengah tenggorokan' },
  { ar: 'غ', name: 'Ghain', makhraj: 'Atas tenggorokan' },
  { ar: 'ف', name: 'Fa', makhraj: 'Bibir bawah & ujung gigi seri atas' },
  { ar: 'ق', name: 'Qaf', makhraj: 'Pangkal lidah & langit-langit lunak' },
  { ar: 'ك', name: 'Kaf', makhraj: 'Pangkal lidah agak depan' },
  { ar: 'ل', name: 'Lam', makhraj: 'Sisi ujung lidah & gusi atas' },
  { ar: 'م', name: 'Mim', makhraj: 'Dua bibir disertai dengung' },
  { ar: 'ن', name: 'Nun', makhraj: 'Ujung lidah & gusi atas (dengung)' },
  { ar: 'و', name: 'Waw', makhraj: 'Memonyongkan dua bibir' },
  { ar: 'ه', name: 'Ha Besar', makhraj: 'Pangkal tenggorokan' },
  { ar: 'ي', name: 'Ya', makhraj: 'Tengah lidah & langit-langit' },
];

export const TALIM_LESSONS: TalimLesson[] = [
  {
    id: 'j1-l1',
    volume: 1,
    title: 'Huruf Hijaiyah & Fathah',
    subtitle: 'Mengenal bunyi dasar A, Ba, Ta, Tsa',
    xpReward: 20,
    arabicFocus: 'اَ بَ تَ ثَ',
    drillPhrases: [
      { arabic: 'اَ بَ تَ ثَ', latin: 'A - Ba - Ta - Tsa', focus: 'Tempo pendek 1 ketukan, tegas & bersih' },
      { arabic: 'تَ بَ اَ', latin: 'Ta - Ba - A', focus: 'Latih urutan baca kanan ke kiri' },
    ],
    exercises: [
      {
        id: 'j1-l1-e1',
        prompt: 'Bagaimana cara membaca huruf berikut?',
        arabic: 'بَ',
        options: ['Ba', 'Ta', 'Na', 'Ya'],
        correctIndex: 0,
        explanation: 'Huruf Ba memiliki satu titik di bawah; tanda fathah di atas dibaca "a".',
      },
      {
        id: 'j1-l1-e2',
        prompt: 'Dengarkan pelafalan lalu pilih bacaan yang tepat:',
        arabic: 'تَ بَ',
        audioHint: true,
        options: ['Ba - Ta', 'Ta - Ba', 'Tsa - Ba', 'Ta - Na'],
        correctIndex: 1,
        explanation: 'Ingat arah baca Arab dari kanan ke kiri: تَ (Ta) lalu بَ (Ba).',
      },
      {
        id: 'j1-l1-e3',
        prompt: 'Huruf manakah yang memiliki 3 titik di atas?',
        options: ['بَ (Ba)', 'تَ (Ta)', 'ثَ (Tsa)', 'نَ (Na)'],
        correctIndex: 2,
        explanation: 'Tsa (ث) memiliki 3 titik di atas dengan ujung lidah sedikit menyentuh tepi gigi seri atas.',
      },
    ],
  },
  {
    id: 'j1-l2',
    volume: 1,
    title: 'Huruf Tenggorokan Halus & Tebal',
    subtitle: 'Membedakan Jim, Ha, dan Kha',
    xpReward: 25,
    arabicFocus: 'جَ حَ خَ',
    drillPhrases: [
      { arabic: 'جَ حَ خَ', latin: 'Ja - Ha - Kha', focus: 'Bedakan makhraj tengah lidah, tengah & atas tenggorokan' },
      { arabic: 'خَ جَ حَ', latin: 'Kha - Ja - Ha', focus: 'Jangan tertukar bunyi Ha (ح) dengan Kha (خ)' },
    ],
    exercises: [
      {
        id: 'j1-l2-e1',
        prompt: 'Bagaimana bunyi huruf tanpa titik di bawah ini?',
        arabic: 'حَ',
        audioHint: true,
        options: ['Ja', 'Ha (tengah tenggorokan)', 'Kha', 'Gha'],
        correctIndex: 1,
        explanation: 'Ha (ح) tidak bertitik dan diucapkan bersih dari tengah tenggorokan.',
      },
      {
        id: 'j1-l2-e2',
        prompt: 'Manakah yang berbunyi "Kha - Ja - Ha"?',
        options: ['جَ حَ خَ', 'خَ جَ حَ', 'حَ خَ جَ', 'خَ حَ جَ'],
        correctIndex: 1,
        explanation: 'Kha (خ) titik di atas, Jim (ج) titik di tengah/bawah, Ha (ح) tanpa titik.',
      },
      {
        id: 'j1-l2-e3',
        prompt: 'Di manakah makhraj huruf Kha (خ)?',
        options: ['Dua bibir', 'Atas tenggorokan', 'Ujung lidah', 'Rongga hidung'],
        correctIndex: 1,
        explanation: 'Kha dan Ghain keluar dari bagian atas tenggorokan (adnal halq).',
      },
    ],
  },
  {
    id: 'j2-l1',
    volume: 2,
    title: 'Harokat Kasrah & Dammah',
    subtitle: 'Bunyi vokal i dan u yang jernih',
    xpReward: 25,
    arabicFocus: 'بِ بُ تِ تُ',
    drillPhrases: [
      { arabic: 'كُتِبَ', latin: 'Kutiba', focus: 'Vokal u-i-a jelas tanpa diseret panjang' },
      { arabic: 'سُمِعَ', latin: 'Sumi‘a', focus: 'Huruf Ain diucapkan tegas dari tengah tenggorokan' },
    ],
    exercises: [
      {
        id: 'j2-l1-e1',
        prompt: 'Bagaimana cara membaca kata berikut?',
        arabic: 'كُتِبَ',
        audioHint: true,
        options: ['Kataba', 'Kutiba', 'Kitabu', 'Kutabu'],
        correctIndex: 1,
        explanation: 'Kaf dammah (ku), Ta kasrah (ti), Ba fathah (ba) → Kutiba.',
      },
      {
        id: 'j2-l1-e2',
        prompt: 'Harokat dammah (ـُ) menghasilkan bunyi vokal:',
        options: ['a', 'i', 'u', 'an'],
        correctIndex: 2,
        explanation: 'Dammah ditulis di atas huruf menyerupai waw kecil dan dibaca "u" dengan bibir membulat.',
      },
      {
        id: 'j2-l1-e3',
        prompt: 'Baca dengan tepat dari kanan ke kiri:',
        arabic: 'سُمِعَ',
        options: ['Sama’a', 'Sumi’a', 'Sami’u', 'Sumu’a'],
        correctIndex: 1,
        explanation: 'Sin dammah (su), Mim kasrah (mi), Ain fathah (‘a).',
      },
    ],
  },
  {
    id: 'j3-l1',
    volume: 3,
    title: 'Tanwin, Sukun & Tasydid',
    subtitle: 'Membaca huruf mati dan penekanan ganda',
    xpReward: 30,
    arabicFocus: 'مِنْ رَبِّ اَحَدٌ',
    drillPhrases: [
      { arabic: 'رَبِّ الْعَالَمِيْنَ', latin: 'Rabbil-‘ālamīn', focus: 'Tekan tasydid Ba ganda dengan mantap' },
      { arabic: 'قُلْ هُوَ اللّٰهُ اَحَدٌ', latin: 'Qul huwallāhu aḥad', focus: 'Bunyi tanwin dhammatain jelas sebelum waqaf', surahNumber: 112, ayahNumber: 1 },
    ],
    exercises: [
      {
        id: 'j3-l1-e1',
        prompt: 'Bagaimana cara membaca kata dengan tasydid ini?',
        arabic: 'رَبِّ',
        audioHint: true,
        options: ['Rabi', 'Rabbi', 'Rabun', 'Ruba'],
        correctIndex: 1,
        explanation: 'Tasydid (ـّ) menunjukkan dua huruf sama: pertama sukun, kedua berharokat.',
      },
      {
        id: 'j3-l1-e2',
        prompt: 'Tanda tanwin dhammatain (ـٌ) pada akhir kata dibaca:',
        options: ['an', 'in', 'un', 'u'],
        correctIndex: 2,
        explanation: 'Seperti pada اَحَدٌ yang dibaca Aḥadun.',
      },
    ],
  },
  {
    id: 'j4-l1',
    volume: 4,
    title: "Mad Thabi'i & Mad Wajib",
    subtitle: 'Menjaga kadar panjang 2, 4, hingga 6 harakat',
    xpReward: 30,
    arabicFocus: 'قَالَ قِيْلَ يَقُوْلُ',
    drillPhrases: [
      { arabic: 'قَالَ قِيْلَ يَقُوْلُ', latin: 'Qāla - Qīla - Yaqūlu', focus: 'Kadar panjang stabil 2 harakat (Mad Thabi‘i)' },
      { arabic: 'وَلَا الضَّاۤلِّيْنَ', latin: 'Wa laḍ-ḍāllīn', focus: 'Mad Lazim Mutsaqqal Kilmi dibaca 6 harakat' },
    ],
    exercises: [
      {
        id: 'j4-l1-e1',
        prompt: "Berapa harakat panjang bacaan Mad Thabi'i?",
        arabic: 'قَالَ',
        audioHint: true,
        options: ['1 harakat', '2 harakat', '4 harakat', '6 harakat'],
        correctIndex: 1,
        explanation: "Mad Thabi'i dibaca panjang satu alif atau 2 harakat secara stabil.",
      },
      {
        id: 'j4-l1-e2',
        prompt: 'Tanda gelombang (~) pada الضَّاۤلِّيْنَ menandakan:',
        arabic: 'الضَّاۤلِّيْنَ',
        options: ['Qalqalah Kubra', 'Mad Lazim Mutsaqqal Kilmi (6 harakat)', 'Idzhar Halqi', 'Waqaf Lazim'],
        correctIndex: 1,
        explanation: 'Huruf mad bertemu huruf bertasydid dalam satu kata dibaca panjang 6 harakat.',
      },
    ],
  },
  {
    id: 'j5-l1',
    volume: 5,
    title: 'Hukum Nun Mati & Tanwin',
    subtitle: 'Idzhar, Idgham, Iqlab, dan Ikhfa',
    xpReward: 35,
    arabicFocus: 'مِنْ بَعْدِ · مَنْ يَقُوْلُ',
    drillPhrases: [
      { arabic: 'مِنْ بَعْدِ', latin: 'Mim ba‘di', focus: 'Iqlab: nun mati lebur menjadi mim tipis + dengung 2 harakat' },
      { arabic: 'مَنْ يَّقُوْلُ', latin: 'May yaqūlu', focus: 'Idgham Bighunnah: masuk ke Ya disertai dengung' },
    ],
    exercises: [
      {
        id: 'j5-l1-e1',
        prompt: 'Hukum bacaan pada kalimat berikut adalah:',
        arabic: 'مِنْ بَعْدِ',
        audioHint: true,
        options: ['Idzhar Halqi', 'Iqlab', 'Idgham Bilaghunnah', 'Qalqalah'],
        correctIndex: 1,
        explanation: 'Nun sukun bertemu Ba (ب) dibaca Iqlab: dilebur menjadi bunyi mim tipis disertai dengung 2 harakat.',
      },
      {
        id: 'j5-l1-e2',
        prompt: 'Huruf-huruf Idgham Bighunnah disingkat menjadi:',
        options: ['ب ج د ط ق', 'ي ن م و (yanmu)', 'ل ر', 'ع ح ه خ غ'],
        correctIndex: 1,
        explanation: 'Idgham Bighunnah terjadi bila nun mati/tanwin bertemu Ya, Nun, Mim, atau Waw.',
      },
    ],
  },
  {
    id: 'j6-l1',
    volume: 6,
    title: 'Qalqalah & Tanda Waqaf',
    subtitle: 'Pantulan mantap dan adab berhenti membaca',
    xpReward: 35,
    arabicFocus: 'قُطْبُ جَدٍّ',
    drillPhrases: [
      { arabic: 'قُلْ اَعُوْذُ بِرَبِّ الْفَلَقِ', latin: 'Qul a‘ūdzu birabbil-falaq', focus: 'Qalqalah Kubra mantap saat waqaf pada huruf Qaf', surahNumber: 113, ayahNumber: 1 },
      { arabic: 'مِنْ شَرِّ مَا خَلَقَ', latin: 'Min syarri mā khalaq', focus: 'Jaga dengung Ikhfa (min syarri) lalu pantulan Qaf', surahNumber: 113, ayahNumber: 2 },
    ],
    exercises: [
      {
        id: 'j6-l1-e1',
        prompt: 'Manakah yang merupakan kumpulan huruf Qalqalah?',
        options: ['ق ط ب ج د', 'س ش ص ض ط', 'ي ر م ل و ن', 'ف ق ك ل م'],
        correctIndex: 0,
        explanation: 'Huruf Qalqalah disingkat "Ba-Ju-Di-To-Qo" (ق ط ب ج د).',
      },
      {
        id: 'j6-l1-e2',
        prompt: 'Jika menemukan tanda waqaf (مـ) di atas ayat, artinya:',
        options: ['Harus berhenti (Waqaf Lazim)', 'Dilarang berhenti', 'Boleh terus atau berhenti', 'Lanjut lebih utama'],
        correctIndex: 0,
        explanation: 'Tanda mim kecil (مـ) disebut Waqaf Lazim, wajib berhenti agar makna ayat tetap tepat.',
      },
    ],
  },
];
