export interface DoaItem {
  id: string;
  category: string;
  title: string;
  arabic: string;
  latin: string;
  translation: string;
}

export const DOA_CATEGORIES = [
  'Semua',
  'Pagi & Petang',
  'Sholat',
  'Rumah',
  'Perjalanan',
  'Makan & Minum',
  'Ibadah',
  'Perlindungan',
  'Kebaikan',
  'Tobat',
];

export const DOA_LIST: DoaItem[] = [
  {
    id: 'doa-1',
    category: 'Pagi & Petang',
    title: 'Doa Pagi Memohon Ilmu Bermanfaat',
    arabic: 'اَللّٰهُمَّ اِنِّيْ اَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
    latin: 'Allāhumma innī as’aluka ‘ilman nāfi‘an, wa rizqan ṭayyiban, wa ‘amalan mutaqabbalā.',
    translation: 'Ya Allah, sungguh aku memohon kepada-Mu ilmu yang bermanfaat, rezeki yang baik, dan amal yang diterima.',
  },
  {
    id: 'doa-2',
    category: 'Sholat',
    title: 'Doa Mohon Diteguhkan Hati',
    arabic: 'يَا مُقَلِّبَ الْقُلُوْبِ ثَبِّتْ قَلْبِيْ عَلٰى دِيْنِكَ',
    latin: 'Yā muqallibal-qulūbi ṡabbit qalbī ‘alā dīnik.',
    translation: 'Wahai Dzat yang membolak-balikkan hati, teguhkanlah hatiku di atas agama-Mu.',
  },
  {
    id: 'doa-3',
    category: 'Rumah',
    title: 'Doa Keluar Rumah',
    arabic: 'بِسْمِ اللّٰهِ تَوَكَّلْتُ عَلَى اللّٰهِ وَلَا حَوْلَ وَلَا قُوَّةَ اِلَّا بِاللّٰهِ',
    latin: 'Bismillāhi tawakkaltu ‘alallāhi wa lā ḥaula wa lā quwwata illā billāh.',
    translation: 'Dengan nama Allah, aku bertawakal kepada Allah. Tiada daya dan upaya kecuali dengan pertolongan Allah.',
  },
  {
    id: 'doa-4',
    category: 'Perjalanan',
    title: 'Doa Naik Kendaraan',
    arabic: 'سُبْحَانَ الَّذِيْ سَخَّرَ لَنَا هٰذَا وَمَا كُنَّا لَهٗ مُقْرِنِيْنَ، وَاِنَّآ اِلٰى رَبِّنَا لَمُنْقَلِبُوْنَ',
    latin: 'Subḥānallażī sakhkhara lanā hāżā wa mā kunnā lahū muqrinīn, wa innā ilā rabbinā lamunqalibūn.',
    translation: 'Maha Suci Allah yang telah menundukkan ini bagi kami padahal sebelumnya kami tidak mampu menguasainya, dan kepada Tuhan kamilah kami kembali.',
  },
  {
    id: 'doa-5',
    category: 'Makan & Minum',
    title: 'Doa Sebelum Makan',
    arabic: 'بِسْمِ اللّٰهِ وَعَلٰى بَرَكَةِ اللّٰهِ',
    latin: 'Bismillāhi wa ‘alā barakatillāh.',
    translation: 'Dengan menyebut nama Allah dan atas keberkahan Allah.',
  },
  {
    id: 'doa-6',
    category: 'Ibadah',
    title: 'Doa Kelapangan Dada',
    arabic: 'رَبِّ اشْرَحْ لِيْ صَدْرِيْ وَيَسِّرْ لِيْٓ اَمْرِيْ وَاحْلُلْ عُقْدَةً مِّنْ لِّسَانِيْ يَفْقَهُوْا قَوْلِيْ',
    latin: 'Rabbisyraḥ lī ṣadrī wa yassir lī amrī waḥlul ‘uqdatam mil lisānī yafqahū qaulī.',
    translation: 'Ya Tuhanku, lapangkanlah dadaku, mudahkanlah urusanku, dan lepaskanlah kekakuan lidahku agar mereka mengerti perkataanku.',
  },
  {
    id: 'doa-7',
    category: 'Perlindungan',
    title: 'Doa Perlindungan dari Rasa Sedih & Lemah',
    arabic: 'اَللّٰهُمَّ اِنِّيْ اَعُوْذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ وَالْعَجْزِ وَالْكَسَلِ',
    latin: 'Allāhumma innī a‘ūżu bika minal-hammi wal-ḥazani wal-‘ajzi wal-kasal.',
    translation: 'Ya Allah, aku berlindung kepada-Mu dari kegelisahan, kesedihan, kelemahan, dan rasa malas.',
  },
  {
    id: 'doa-8',
    category: 'Kebaikan',
    title: 'Doa Sapu Jagat',
    arabic: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ',
    latin: 'Rabbanā ātinā fid-dunyā ḥasanatan wa fil-ākhirati ḥasanatan wa qinā ‘ażāban-nār.',
    translation: 'Ya Tuhan kami, berilah kami kebaikan di dunia dan kebaikan di akhirat, serta lindungilah kami dari azab neraka.',
  },
  {
    id: 'doa-9',
    category: 'Tobat',
    title: 'Sayyidul Istighfar (Ringkas)',
    arabic: 'رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ',
    latin: 'Rabbanā ẓalamnā anfusanā wa illam tagfir lanā wa tarḥamnā lanakūnanna minal-khāsirīn.',
    translation: 'Ya Tuhan kami, kami telah menzalimi diri kami sendiri. Jika Engkau tidak mengampuni dan merahmati kami, niscaya kami termasuk orang-orang yang rugi.',
  },
];

export const DZIKIR_ITEMS = [
  { id: 'dz-1', period: 'Pagi & Petang', title: 'Subhanallah', arabic: 'سُبْحَانَ اللّٰهِ', latin: 'Subḥānallāh', target: 33, meaning: 'Maha Suci Allah' },
  { id: 'dz-2', period: 'Pagi & Petang', title: 'Alhamdulillah', arabic: 'اَلْحَمْدُ لِلّٰهِ', latin: 'Alḥamdulillāh', target: 33, meaning: 'Segala puji bagi Allah' },
  { id: 'dz-3', period: 'Pagi & Petang', title: 'Allahu Akbar', arabic: 'اَللّٰهُ اَكْبَرُ', latin: 'Allāhu Akbar', target: 33, meaning: 'Allah Maha Besar' },
  { id: 'dz-4', period: 'Pagi & Petang', title: 'Istighfar', arabic: 'أَسْتَغْفِرُ اللّٰهَ الْعَظِيْمَ', latin: 'Astaghfirullāhal-‘aẓīm', target: 100, meaning: 'Aku memohon ampun kepada Allah Yang Maha Agung' },
  { id: 'dz-5', period: 'Pagi', title: 'Sayyidul Tasbih Pagi', arabic: 'سُبْحَانَ اللّٰهِ وَبِحَمْدِهِ', latin: 'Subḥānallāhi wa biḥamdih', target: 100, meaning: 'Maha Suci Allah dan segala puji bagi-Nya' },
  { id: 'dz-6', period: 'Petang', title: 'Shalawat Nabi', arabic: 'اَللّٰهُمَّ صَلِّ عَلٰى مُحَمَّدٍ', latin: 'Allāhumma ṣalli ‘alā Muḥammad', target: 10, meaning: 'Ya Allah limpahkanlah shalawat kepada Nabi Muhammad' },
];

export interface PrayerGuideStep {
  title: string;
  postureKey: 'standing' | 'takbir' | 'ruku' | 'sujud' | 'sitting' | 'salam';
  arabic: string;
  latin: string;
  translation: string;
  note: string;
}

export const PRAYER_GUIDES: { id: string; category: string; title: string; summary: string; steps: PrayerGuideStep[] }[] = [
  {
    id: 'wajib',
    category: 'Sholat Wajib',
    title: 'Tata Cara Sholat Fardhu',
    summary: 'Urutan gerakan dan bacaan pokok sholat lima waktu sesuai tuntunan.',
    steps: [
      { title: 'Niat & Takbiratul Ihram', postureKey: 'takbir', arabic: 'اَللّٰهُ اَكْبَرُ', latin: 'Allāhu Akbar', translation: 'Allah Maha Besar.', note: 'Angkat kedua tangan sejajar bahu atau telinga, pandangan ke tempat sujud.' },
      { title: 'Berdiri & Membaca Al-Fatihah', postureKey: 'standing', arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ', latin: 'Bismillāhir-raḥmānir-raḥīm…', translation: 'Dengan nama Allah Yang Maha Pengasih lagi Maha Penyayang…', note: 'Bersedekap di atas dada/pusar lalu membaca Al-Fatihah dan surah pilihan.' },
      { title: 'Ruku\' dengan Tuma\'ninah', postureKey: 'ruku', arabic: 'سُبْحَانَ رَبِّيَ الْعَظِيْمِ وَبِحَمْدِهِ', latin: 'Subḥāna rabbiyal-‘aẓīmi wa biḥamdih (3x)', translation: 'Maha Suci Tuhanku Yang Maha Agung dan dengan memuji-Nya.', note: 'Punggung rata sejajar, tangan memegang lutut.' },
      { title: 'Sujud Pertama & Kedua', postureKey: 'sujud', arabic: 'سُبْحَانَ رَبِّيَ الْأَعْلٰى وَبِحَمْدِهِ', latin: 'Subḥāna rabbiyal-a‘lā wa biḥamdih (3x)', translation: 'Maha Suci Tuhanku Yang Maha Tinggi dan dengan memuji-Nya.', note: 'Tujuh anggota tubuh menempel: dahi/hidung, dua telapak tangan, dua lutut, ujung kedua kaki.' },
      { title: 'Duduk di Antara Dua Sujud', postureKey: 'sitting', arabic: 'رَبِّ اغْفِرْ لِيْ وَارْحَمْنِيْ وَاجْبُرْنِيْ وَارْزُقْنِيْ', latin: 'Rabbighfirlī warḥamnī wajburnī warzuqnī', translation: 'Ya Tuhanku ampunilah aku, rahmatilah aku, cukupkanlah aku, dan berilah rezeki.', note: 'Duduk iftirasy dengan tenang (tuma\'ninah).' },
      { title: 'Tasyahud & Salam', postureKey: 'salam', arabic: 'السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللّٰهِ', latin: 'Assalāmu ‘alaikum wa raḥmatullāh', translation: 'Semoga keselamatan dan rahmat Allah tercurah atas kalian.', note: 'Menoleh ke kanan lalu ke kiri sebagai penutup sholat.' },
    ],
  },
  {
    id: 'sunnah',
    category: 'Sholat Sunnah',
    title: 'Sholat Dhuha & Tahajud',
    summary: 'Panduan singkat sholat sunnah dua rakaat salam.',
    steps: [
      { title: 'Niat Sholat Dhuha', postureKey: 'takbir', arabic: 'أُصَلِّيْ سُنَّةَ الضُّحٰى رَكْعَتَيْنِ لِلّٰهِ تَعَالٰى', latin: 'Uṣallī sunnataḍ-ḍuḥā rak‘ataini lillāhi ta‘ālā', translation: 'Aku berniat sholat sunnah Dhuha dua rakaat karena Allah Ta\'ala.', note: 'Dilaksanakan mulai ±15 menit setelah terbit matahari hingga menjelang Dzuhur.' },
      { title: 'Niat Sholat Tahajud', postureKey: 'standing', arabic: 'أُصَلِّيْ سُنَّةَ التَّهَجُّدِ رَكْعَتَيْنِ لِلّٰهِ تَعَالٰى', latin: 'Uṣallī sunnatat-tahajjudi rak‘ataini lillāhi ta‘ālā', translation: 'Aku berniat sholat sunnah Tahajud dua rakaat karena Allah Ta\'ala.', note: 'Dikerjakan di malam hari setelah bangun tidur, ditutup dengan Witir ganjil.' },
    ],
  },
  {
    id: 'jamak',
    category: 'Jamak & Qashar',
    title: 'Keringanan Sholat Musafir',
    summary: 'Menggabungkan Dzuhur-Ashar atau Maghrib-Isya serta meringkas 4 rakaat menjadi 2.',
    steps: [
      { title: 'Syarat Safar', postureKey: 'standing', arabic: 'وَاِذَا ضَرَبْتُمْ فِى الْاَرْضِ فَلَيْسَ عَلَيْكُمْ جُنَاحٌ اَنْ تَقْصُرُوْا مِنَ الصَّلٰوةِ', latin: 'An-Nisa: 101', translation: 'Apabila kamu bepergian di muka bumi, tidak mengapa kamu mengqashar sholat.', note: 'Berlaku untuk safar dengan jarak tempuh memenuhi syarat (±80–85 km).' },
      { title: 'Niat Jamak Taqdim Qashar Dzuhur', postureKey: 'takbir', arabic: 'أُصَلِّيْ فَرْضَ الظُّهْرِ رَكْعَتَيْنِ قَصْرًا مَجْمُوْعًا إِلَيْهِ الْعَصْرُ', latin: 'Uṣallī farḍaẓ-ẓuhri rak‘ataini qaṣran majmū‘an ilaihil-‘aṣr', translation: 'Aku niat sholat fardhu Dzuhur 2 rakaat qashar dijamak bersama Ashar.', note: 'Dilanjutkan Ashar 2 rakaat setelah salam tanpa jeda lama.' },
    ],
  },
  {
    id: 'gerhana',
    category: 'Sholat Gerhana',
    title: 'Sholat Kusuf / Khusuf',
    summary: 'Dua rakaat dengan dua kali ruku\' dan dua kali berdiri pada setiap rakaat.',
    steps: [
      { title: 'Dua Ruku\' per Rakaat', postureKey: 'ruku', arabic: 'اَللّٰهُ اَكْبَرُ', latin: 'Rakaat 1: Al-Fatihah → Surah → Ruku\' 1 → I\'tidal → Al-Fatihah → Surah → Ruku\' 2 → Sujud', translation: 'Sholat gerhana matahari/bulan dianjurkan berjamaah diikuti khutbah.', note: 'Disunnahkan memperbanyak dzikir, istighfar, dan sedekah.' },
    ],
  },
];

export interface HadithQuestion {
  id: string;
  narrator: 'Bukhari' | 'Muslim' | 'Abu Dawud' | 'Tirmidzi';
  topic: string;
  question: string;
  hadithSnippet: string;
  options: string[];
  correctIndex: number;
}

export const HADITH_QUIZ_BANK: HadithQuestion[] = [
  {
    id: 'hq-1',
    narrator: 'Bukhari',
    topic: 'Niat',
    question: 'Menurut hadits terkenal riwayat Bukhari, sah dan bernilainya setiap amal bergantung pada…',
    hadithSnippet: 'إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ',
    options: ['Jumlahnya', 'Niatnya', 'Waktunya', 'Pujian manusia'],
    correctIndex: 1,
    },
  {
    id: 'hq-2',
    narrator: 'Bukhari',
    topic: 'Belajar Al-Qur\'an',
    question: 'Siapakah manusia terbaik menurut hadits riwayat Al-Bukhari?',
    hadithSnippet: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    options: ['Orang yang paling banyak hartanya', 'Orang yang belajar dan mengajarkan Al-Qur\'an', 'Orang yang paling cepat membaca', 'Orang yang paling tinggi jabatannya'],
    correctIndex: 1,
  },
  {
    id: 'hq-3',
    narrator: 'Muslim',
    topic: 'Kebersihan',
    question: 'Kebersihan (thaharah) dalam hadits riwayat Muslim disebut sebagai…',
    hadithSnippet: 'الطُّهُورُ شَطْرُ الإِيمَانِ',
    options: ['Setengah dari iman', 'Hiasan dunia', 'Syarat safar', 'Pengganti puasa'],
    correctIndex: 0,
  },
  {
    id: 'hq-4',
    narrator: 'Tirmidzi',
    topic: 'Akhlak',
    question: 'Dalam hadits riwayat At-Tirmidzi, tersenyum di hadapan saudaramu bernilai…',
    hadithSnippet: 'تَبَسُّمُكَ فِي وَجْهِ أَخِيكَ لَكَ صَدَقَةٌ',
    options: ['Biasa saja', 'Sedekah', 'Wajib', 'Makruh'],
    correctIndex: 1,
  },
  {
    id: 'hq-5',
    narrator: 'Abu Dawud',
    topic: 'Menuntut Ilmu',
    question: 'Orang yang menempuh jalan untuk mencari ilmu, maka Allah akan…',
    hadithSnippet: 'مَنْ سَلَكَ طَرِيقًا يَلْتَمِسُ فِيهِ عِلْمًا',
    options: ['Memudahkan jalannya menuju surga', 'Menghapus semua kewajiban', 'Menjauhkan dari teman', 'Menjamin kekayaan instan'],
    correctIndex: 0,
  },
  {
    id: 'hq-6',
    narrator: 'Muslim',
    topic: 'Doa & Syukur',
    question: 'Perkara orang beriman selalu menakjubkan: bila mendapat nikmat ia bersyukur, bila ditimpa musibah ia…',
    hadithSnippet: 'إِنْ أَصَابَتْهُ ضَرَّاءُ صَبَرَ',
    options: ['Berputus asa', 'Bersabar', 'Mengeluh', 'Melupakan doa'],
    correctIndex: 1,
  },
];

export const UMROH_STEPS = [
  { step: 1, title: 'Ihram & Niat di Miqat', detail: 'Mandi sunnah, mengenakan pakaian ihram, lalu mengucapkan niat: Labbaikallāhumma ‘Umratan.', arabic: 'لَبَّيْكَ اللّٰهُمَّ عُمْرَةً' },
  { step: 2, title: 'Talbiyah Menuju Makkah', detail: 'Memperbanyak bacaan Talbiyah hingga melihat Ka\'bah dan memulai thawaf.', arabic: 'لَبَّيْكَ اللّٰهُمَّ لَبَّيْكَ، لَبَّيْكَ لَا شَرِيْكَ لَكَ لَبَّيْكَ' },
  { step: 3, title: 'Thawaf 7 Putaran', detail: 'Mengelilingi Ka\'bah berlawanan arah jarum jam dimulai dan diakhiri sejajar Hajar Aswad.', arabic: 'بِسْمِ اللّٰهِ وَاللّٰهُ اَكْبَرُ' },
  { step: 4, title: 'Sholat Sunnah di Maqam Ibrahim', detail: 'Melaksanakan sholat sunnah 2 rakaat dan meminum air Zamzam disertai doa.', arabic: 'وَاتَّخِذُوْا مِنْ مَّقَامِ اِبْرٰهِيْمَ مُصَلًّى' },
  { step: 5, title: 'Sa\'i Shafa ke Marwah (7 Kali)', detail: 'Berjalan dari Bukit Shafa menuju Marwah sebanyak 7 lintasan (berakhir di Marwah).', arabic: 'اِنَّ الصَّفَا وَالْمَرْوَةَ مِنْ شَعَاۤىِٕرِ اللّٰهِ' },
  { step: 6, title: 'Tahallul (Memotong Rambut)', detail: 'Mencukur habis atau memotong sebagian rambut sebagai tanda selesai rangkaian umroh.', arabic: 'اَللّٰهُمَّ اغْفِرْ لِلْمُحَلِّقِيْنَ وَالْمُقَصِّرِيْنَ' },
];

export const UMROH_CHECKLIST = [
  { id: 'u1', label: 'Paspor (masa berlaku min. 6 bulan) & Visa Umroh' },
  { id: 'u2', label: 'Tiket PP & voucher hotel Makkah/Madinah' },
  { id: 'u3', label: 'Kain Ihram (2 set) & sabuk tanpa jahitan (pria)' },
  { id: 'u4', label: 'Mukena nyaman, hijab & alas kaki mudah dilepas' },
  { id: 'u5', label: 'Obat-obatan pribadi, pelembap tanpa pewangi' },
  { id: 'u6', label: 'Tas kecil selempang untuk sandal & botol Zamzam' },
  { id: 'u7', label: 'Kartu/roaming internet & charger adaptor universal' },
];

export const UMROH_PROHIBITIONS = [
  'Memakai wewangian setelah berniat ihram.',
  'Memotong kuku atau mencukur/mencabut rambut.',
  'Pria: memakai pakaian berjahit atau penutup kepala.',
  'Wanita: memakai cadar (niqab) atau sarung tangan.',
  'Berburu hewan darat atau memotong tanaman Tanah Haram.',
  'Berdebat kasar, berkata kotor, atau melakukan maksiat.',
];

export const UMROH_ARABIC_PHRASES = [
  { ar: 'بِكَمْ هٰذَا؟', latin: 'Bikam hādzā?', id: 'Berapa harga ini?' },
  { ar: 'أَيْنَ الْمَسْجِدُ؟', latin: 'Ainal-masjid?', id: 'Di mana letak masjid?' },
  { ar: 'مَاءٌ، مِنْ فَضْلِكَ', latin: 'Mā’un, min faḍlik', id: 'Air minum, tolong' },
  { ar: 'شُكْرًا جَزِيْلًا', latin: 'Syukran jazīlan', id: 'Terima kasih banyak' },
  { ar: 'أَيْنَ بَوَّابَةُ الْمَلِكِ فَهْدٍ؟', latin: 'Aina bawwābatul-Malik Fahd?', id: 'Di mana Pintu King Fahd?' },
];

export const UMROH_ZIARAH = [
  { city: 'Makkah', place: 'Jabal Nur (Gua Hira)', note: 'Tempat turunnya wahyu pertama QS. Al-\'Alaq 1–5.' },
  { city: 'Makkah', place: 'Jabal Rahmah (Arafah)', note: 'Tugu bersejarah puncak wukuf haji.' },
  { city: 'Makkah', place: 'Masjid Tan\'im', note: 'Miqat terdekat bagi jamaah di dalam kota Makkah.' },
  { city: 'Madinah', place: 'Raudhah (Masjid Nabawi)', note: 'Area antara mimbar dan makam Rasulullah ﷺ.' },
  { city: 'Madinah', place: 'Masjid Quba', note: 'Masjid pertama dalam sejarah Islam; sholat 2 rakaat bernilai pahala umroh.' },
  { city: 'Madinah', place: 'Jabal Uhud & Syuhada', note: 'Mengenang keteguhan para sahabat Nabi ﷺ.' },
];

export const THAWAF_LAP_PRAYERS = [
  'Subḥānallāh wal-ḥamdulillāh wa lā ilāha illallāhu wallāhu akbar.',
  'Allāhumma inna hāżal-baita baituk wal-ḥarama ḥaramuk.',
  'Allāhumma innī a‘ūżu bika minasy-syakki wasy-syirki wasy-syiqāq.',
  'Allāhummaj‘alhu ḥajjan mabrūran wa sa‘yan masykūran wa żanban magfūrā.',
  'Allāhumma aẓillanī taḥta ẓilli ‘arsyika yauma lā ẓilla illā ẓilluk.',
  'Allāhumma inna laka ‘alayya ḥuqūqan kaṡīrah fagfirhā lī.',
  'Rabbanā ātinā fid-dunyā ḥasanatan wa fil-ākhirati ḥasanatan wa qinā ‘ażāban-nār.',
];

export const JENAZAH_STAGES = [
  {
    stage: 1,
    title: 'Memandikan Jenazah',
    summary: 'Fardhu kifayah membersihkan jenazah dengan lembut dan menjaga aurat.',
    points: [
      'Dilakukan oleh orang yang amanah dan berjenis kelamin sama (kecuali pasangan suami/istri atau anak kecil).',
      'Membersihkan najis, mewudhukan jenazah, lalu memandikan dengan bilangan ganjil (3, 5, atau 7 kali).',
      'Siraman terakhir dianjurkan dicampur sedikit kapur barus.',
    ],
  },
  {
    stage: 2,
    title: 'Mengkafani Jenazah',
    summary: 'Membungkus tubuh dengan kain bersih berwarna putih.',
    points: [
      'Jenazah laki-laki dianjurkan 3 lapis kain putih.',
      'Jenazah perempuan dianjurkan 5 lapis (sarung, kerudung, gamis, dan 2 lembar pembungkus).',
      'Ikat secukupnya di ujung kepala, dada, pinggang, lutut, dan kaki.',
    ],
  },
  {
    stage: 3,
    title: 'Mensholatkan Jenazah',
    summary: 'Sholat 4 kali takbir tanpa ruku\' dan tanpa sujud.',
    points: [
      'Takbir 1: Membaca Surah Al-Fatihah.',
      'Takbir 2: Membaca Shalawat Nabi ﷺ.',
      'Takbir 3: Doa khusus jenazah (Allāhummaghfirlahū warḥamhū wa ‘āfihī wa‘fu ‘anhu).',
      'Takbir 4: Doa ringkas lalu salam ke kanan dan kiri.',
    ],
  },
  {
    stage: 4,
    title: 'Menguburkan Jenazah',
    summary: 'Memasukkan jenazah ke liang lahat menghadap kiblat dengan penuh hormat.',
    points: [
      'Membaca: Bismillāhi wa ‘alā millati rasūlillāh saat meletakkan di liang lahat.',
      'Lepaskan simpul tali ikatan kafan bagian kepala dan pipi ditempelkan ke tanah bila memungkinkan.',
      'Tutup dengan papan/bambu, uruk tanah, lalu doakan agar diteguhkan dalam menjawab pertanyaan kubur.',
    ],
  },
];
