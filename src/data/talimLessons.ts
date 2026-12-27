export interface TalimExercise {
  id: string;
  prompt: string;
  arabic?: string;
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
  exercises: TalimExercise[];
}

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
        prompt: 'Pilih bacaan yang tepat untuk rangkaian ini:',
        arabic: 'تَ بَ',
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
    exercises: [
      {
        id: 'j1-l2-e1',
        prompt: 'Bagaimana bunyi huruf tanpa titik di bawah ini?',
        arabic: 'حَ',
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
    exercises: [
      {
        id: 'j2-l1-e1',
        prompt: 'Bagaimana cara membaca kata berikut?',
        arabic: 'كُتِبَ',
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
    exercises: [
      {
        id: 'j3-l1-e1',
        prompt: 'Bagaimana cara membaca kata dengan tasydid ini?',
        arabic: 'رَبِّ',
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
    title: 'Mad Thabi\'i & Mad Wajib',
    subtitle: 'Menjaga kadar panjang 2, 4, hingga 6 harakat',
    xpReward: 30,
    arabicFocus: 'قَالَ قِيْلَ يَقُوْلُ',
    exercises: [
      {
        id: 'j4-l1-e1',
        prompt: 'Berapa harakat panjang bacaan Mad Thabi\'i?',
        arabic: 'قَالَ',
        options: ['1 harakat', '2 harakat', '4 harakat', '6 harakat'],
        correctIndex: 1,
        explanation: 'Mad Thabi\'i dibaca panjang satu alif atau 2 harakat secara stabil.',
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
    exercises: [
      {
        id: 'j5-l1-e1',
        prompt: 'Hukum bacaan pada kalimat berikut adalah:',
        arabic: 'مِنْ بَعْدِ',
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
