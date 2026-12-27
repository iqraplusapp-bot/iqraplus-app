export interface AyahData {
  number: number;
  arabic: string;
  latin: string;
  translation: string;
  tafsir?: string;
  audioUrl?: string;
  vocab?: { word: string; root: string; meaning: string }[];
}

export const OFFLINE_SURAHS: Record<number, AyahData[]> = {
  1: [
    {
      number: 1,
      arabic: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ',
      latin: 'Bismillāhir-raḥmānir-raḥīm',
      translation: 'Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.',
      tafsir: 'Mengawali setiap kebaikan dengan menyebut nama Allah menumbuhkan kesadaran tauhid, kerendahan hati, dan keyakinan bahwa segala kemudahan berasal dari kasih sayang-Nya.',
      vocab: [
        { word: 'بِسْمِ', root: 'س-م-و', meaning: 'Dengan nama' },
        { word: 'الرَّحْمٰنِ', root: 'ر-ح-م', meaning: 'Maha Pengasih (rahmat luas bagi semua makhluk)' },
        { word: 'الرَّحِيْمِ', root: 'ر-ح-م', meaning: 'Maha Penyayang (rahmat khusus bagi orang beriman)' },
      ],
    },
    {
      number: 2,
      arabic: 'اَلْحَمْدُ لِلّٰهِ رَبِّ الْعٰلَمِيْنَۙ',
      latin: 'Al-ḥamdu lillāhi rabbil-‘ālamīn',
      translation: 'Segala puji bagi Allah, Tuhan seluruh alam.',
      tafsir: 'Segala pujian sejati hanya layak dipersembahkan kepada Allah sebagai Pemelihara, Pendidik, dan Pengatur semesta alam.',
      vocab: [
        { word: 'الْحَمْدُ', root: 'ح-م-د', meaning: 'Segala puji penuh kecintaan' },
        { word: 'رَبِّ', root: 'ر-ب-ب', meaning: 'Pemelihara, Pengatur, Tuhan' },
        { word: 'الْعٰلَمِيْنَ', root: 'ع-ل-م', meaning: 'Seluruh alam semesta' },
      ],
    },
    {
      number: 3,
      arabic: 'الرَّحْمٰنِ الرَّحِيْمِۙ',
      latin: 'Ar-raḥmānir-raḥīm',
      translation: 'Yang Maha Pengasih, Maha Penyayang,',
      tafsir: 'Pengulangan sifat rahmat menegaskan bahwa pemeliharaan Allah atas seluruh alam dilandasi kasih sayang, bukan kekerasan.',
    },
    {
      number: 4,
      arabic: 'مٰلِكِ يَوْمِ الدِّيْنِۗ',
      latin: 'Māliki yaumid-dīn',
      translation: 'Pemilik hari pembalasan.',
      tafsir: 'Mengingat hari pembalasan membimbing manusia untuk hidup bertanggung jawab dan tidak terlena oleh kemegahan sementara.',
    },
    {
      number: 5,
      arabic: 'اِيَّاكَ نَعْبُدُ وَاِيَّاكَ نَسْتَعِيْنُۗ',
      latin: 'Iyyāka na‘budu wa iyyāka nasta‘īn',
      translation: 'Hanya kepada Engkaulah kami menyembah dan hanya kepada Engkaulah kami memohon pertolongan.',
      tafsir: 'Inti Al-Fatihah: memurnikan ibadah hanya kepada Allah dan menyandarkan segala ikhtiar pada pertolongan-Nya semata.',
      vocab: [
        { word: 'نَعْبُدُ', root: 'ع-ب-د', meaning: 'Kami menyembah dengan tunduk' },
        { word: 'نَسْتَعِيْنُ', root: 'ع-و-ن', meaning: 'Kami memohon pertolongan' },
      ],
    },
    {
      number: 6,
      arabic: 'اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيْمَۙ',
      latin: 'Ihdinaṣ-ṣirāṭal-mustaqīm',
      translation: 'Tunjukilah kami jalan yang lurus,',
      tafsir: 'Doa paling agung agar hati, akal, dan langkah selalu diteguhkan di atas kebenaran yang jelas dan menyelamatkan.',
    },
    {
      number: 7,
      arabic: 'صِرَاطَ الَّذِيْنَ اَنْعَمْتَ عَلَيْهِمْ ەۙ غَيْرِ الْمَغْضُوْبِ عَلَيْهِمْ وَلَا الضَّاۤلِّيْنَ',
      latin: 'Ṣirāṭallażīna an‘amta ‘alaihim gairil-magḍūbi ‘alaihim wa laḍ-ḍāllīn',
      translation: '(yaitu) jalan orang-orang yang telah Engkau beri nikmat kepadanya; bukan (jalan) mereka yang dimurkai, dan bukan (pula jalan) mereka yang sesat.',
      tafsir: 'Meneladani jejak para nabi, shiddiqin, syuhada, dan shalihin dengan menyeimbangkan ilmu dan amal.',
    },
  ],
  94: [
    {
      number: 1,
      arabic: 'اَلَمْ نَشْرَحْ لَكَ صَدْرَكَۙ',
      latin: 'Alam nasyraḥ laka ṣadrak',
      translation: 'Bukankah Kami telah melapangkan dadamu (Muhammad)?',
      tafsir: 'Allah menenangkan hati yang sempit dengan cahaya hidayah dan ketabahan menghadapi ujian.',
      vocab: [
        { word: 'نَشْرَحْ', root: 'ش-ر-ح', meaning: 'Kami melapangkan' },
        { word: 'صَدْرَكَ', root: 'ص-د-ر', meaning: 'Dadamu / hatimu' },
      ],
    },
    {
      number: 2,
      arabic: 'وَوَضَعْنَا عَنْكَ وِزْرَكَۙ',
      latin: 'Wa waḍa‘nā ‘anka wizrak',
      translation: 'Dan Kami pun telah menurunkan bebanmu darimu,',
      tafsir: 'Setiap beban berat yang dipikul karena ketaatan akan Allah ringankan jalannya.',
    },
    {
      number: 3,
      arabic: 'الَّذِيْٓ اَنْقَضَ ظَهْرَكَۙ',
      latin: 'Allażī anqaḍa ẓahrak',
      translation: 'yang memberatkan punggungmu,',
      tafsir: 'Gambaran betapa beratnya tanggung jawab yang hanya terasa ringan bila ditopang iman.',
    },
    {
      number: 4,
      arabic: 'وَرَفَعْنَا لَكَ ذِكْرَكَۗ',
      latin: 'Wa rafa‘nā laka żikrak',
      translation: 'dan Kami tinggikan sebutan (nama)mu bagimu.',
      tafsir: 'Siapa yang memuliakan agama Allah, namanya ditinggikan dengan keberkahan.',
    },
    {
      number: 5,
      arabic: 'فَاِنَّ مَعَ الْعُسْرِ يُسْرًاۙ',
      latin: 'Fa inna ma‘al-‘usri yusrā',
      translation: 'Maka sesungguhnya beserta kesulitan ada kemudahan.',
      tafsir: 'Bukan sekadar setelah kesulitan, melainkan bersamaan dengannya Allah sudah menyisipkan jalan keluar.',
      vocab: [
        { word: 'الْعُسْرِ', root: 'ع-س-ر', meaning: 'Kesulitan (satu)' },
        { word: 'يُسْرًا', root: 'ي-س-ر', meaning: 'Kemudahan (berlipat)' },
      ],
    },
    {
      number: 6,
      arabic: 'اِنَّ مَعَ الْعُسْرِ يُسْرًاۗ',
      latin: 'Inna ma‘al-‘usri yusrā',
      translation: 'Sesungguhnya beserta kesulitan ada kemudahan.',
      tafsir: 'Penegasan ganda: satu kesulitan tidak akan pernah mengalahkan dua kemudahan dari Allah.',
    },
    {
      number: 7,
      arabic: 'فَاِذَا فَرَغْتَ فَانْصَبْۙ',
      latin: 'Fa iżā faragta fanṣab',
      translation: 'Maka apabila engkau telah selesai (dari suatu urusan), tetaplah bekerja keras (untuk urusan yang lain),',
      tafsir: 'Ritme hidup seorang mukmin: selesai satu amanah, segera beralih pada amal baik berikutnya.',
    },
    {
      number: 8,
      arabic: 'وَاِلٰى رَبِّكَ فَارْغَبْ',
      latin: 'Wa ilā rabbika fargab',
      translation: 'dan hanya kepada Tuhanmulah engkau berharap.',
      tafsir: 'Arahkan seluruh pengharapan akhir hanya kepada Allah agar hati tetap merdeka dan damai.',
    },
  ],
  103: [
    {
      number: 1,
      arabic: 'وَالْعَصْرِۙ',
      latin: 'Wal-‘aṣr',
      translation: 'Demi masa,',
      tafsir: 'Allah bersumpah dengan waktu karena setiap detik adalah modal kehidupan manusia.',
    },
    {
      number: 2,
      arabic: 'اِنَّ الْاِنْسَانَ لَفِيْ خُسْرٍۙ',
      latin: 'Innal-insāna lafī khusr',
      translation: 'sungguh, manusia berada dalam kerugian,',
      tafsir: 'Pada dasarnya waktu terus berkurang dan membuat manusia merugi bila tidak diisi nilai kebaikan.',
    },
    {
      number: 3,
      arabic: 'اِلَّا الَّذِيْنَ اٰمَنُوْا وَعَمِلُوا الصّٰلِحٰتِ وَتَوَاصَوْا بِالْحَقِّ ەۙ وَتَوَاصَوْا بِالصَّبْرِ',
      latin: 'Illallażīna āmanū wa ‘amiluṣ-ṣāliḥāti wa tawāṣau bil-ḥaqqi wa tawāṣau biṣ-ṣabr',
      translation: 'kecuali orang-orang yang beriman dan mengerjakan kebajikan serta saling menasihati untuk kebenaran dan saling menasihati untuk kesabaran.',
      tafsir: 'Empat pilar keselamatan menurut Imam Asy-Syafi\'i: iman, amal shalih, saling berwasiat kebenaran, dan kesabaran.',
    },
  ],
  108: [
    {
      number: 1,
      arabic: 'اِنَّآ اَعْطَيْنٰكَ الْكَوْثَرَۗ',
      latin: 'Innā a‘ṭainākal-kauṡar',
      translation: 'Sungguh, Kami telah memberimu (Muhammad) nikmat yang banyak.',
      tafsir: 'Kebaikan yang berlimpah mencakup ilmu, ketenangan, telaga Al-Kautsar, dan keberkahan abadi.',
    },
    {
      number: 2,
      arabic: 'فَصَلِّ لِرَبِّكَ وَانْحَرْۗ',
      latin: 'Fa ṣalli lirabbika wanḥar',
      translation: 'Maka laksanakanlah salat karena Tuhanmu, dan berkurbanlah (sebagai ibadah dan mendekatkan diri kepada Allah).',
      tafsir: 'Wujud syukur sejati adalah sholat yang khusyuk dan pengorbanan yang bermanfaat bagi sesama.',
    },
    {
      number: 3,
      arabic: 'اِنَّ شَانِئَكَ هُوَ الْاَبْتَرُ',
      latin: 'Inna syāni’aka huwal-abtar',
      translation: 'Sungguh, orang-orang yang membencimu dialah yang terputus (dari rahmat Allah).',
      tafsir: 'Kebencian tidak akan pernah memadamkan cahaya kebenaran.',
    },
  ],
  112: [
    {
      number: 1,
      arabic: 'قُلْ هُوَ اللّٰهُ اَحَدٌۚ',
      latin: 'Qul huwallāhu aḥad',
      translation: 'Katakanlah (Muhammad), “Dialah Allah, Yang Maha Esa.”',
      tafsir: 'Penegasan kemurnian tauhid bahwa Allah Maha Tunggal tanpa sekutu.',
    },
    {
      number: 2,
      arabic: 'اَللّٰهُ الصَّمَدُۚ',
      latin: 'Allāhuṣ-ṣamad',
      translation: 'Allah tempat meminta segala sesuatu.',
      tafsir: 'Seluruh makhluk bergantung kepada Allah, sedangkan Dia tidak membutuhkan siapa pun.',
    },
    {
      number: 3,
      arabic: 'لَمْ يَلِدْ وَلَمْ يُوْلَدْۙ',
      latin: 'Lam yalid wa lam yūlad',
      translation: '(Allah) tidak beranak dan tidak pula diperanakkan.',
      tafsir: 'Allah Maha Suci dari keterbatasan biologis maupun asal-usul makhluk.',
    },
    {
      number: 4,
      arabic: 'وَلَمْ يَكُنْ لَّهٗ كُفُوًا اَحَدٌ',
      latin: 'Wa lam yakul lahū kufuwan aḥad',
      translation: 'Dan tidak ada sesuatu yang setara dengan Dia.',
      tafsir: 'Tiada bandingan bagi keagungan dan kesempurnaan Allah.',
    },
  ],
  113: [
    {
      number: 1,
      arabic: 'قُلْ اَعُوْذُ بِرَبِّ الْفَلَقِۙ',
      latin: 'Qul a‘ūżu birabbil-falaq',
      translation: 'Katakanlah, “Aku berlindung kepada Tuhan yang menguasai subuh (fajar),',
      tafsir: 'Memohon perlindungan kepada Allah yang mampu membelah gelap malam menjadi terang fajar.',
    },
    {
      number: 2,
      arabic: 'مِنْ شَرِّ مَا خَلَقَۙ',
      latin: 'Min syarri mā khalaq',
      translation: 'dari kejahatan (makhluk yang) Dia ciptakan,',
    },
    {
      number: 3,
      arabic: 'وَمِنْ شَرِّ غَاسِقٍ اِذَا وَقَبَۙ',
      latin: 'Wa min syarri gāsiqin iżā waqab',
      translation: 'dan dari kejahatan malam apabila telah gelap gulita,',
    },
    {
      number: 4,
      arabic: 'وَمِنْ شَرِّ النَّفّٰثٰتِ فِى الْعُقَدِۙ',
      latin: 'Wa min syarrin-naffāṡāti fil-‘uqad',
      translation: 'dan dari kejahatan (perempuan-perempuan) penyihir yang meniup pada buhul-buhul (talinya),',
    },
    {
      number: 5,
      arabic: 'وَمِنْ شَرِّ حَاسِدٍ اِذَا حَسَدَ',
      latin: 'Wa min syarri ḥāsidin iżā ḥasad',
      translation: 'dan dari kejahatan orang yang dengki apabila dia dengki.”',
    },
  ],
  114: [
    {
      number: 1,
      arabic: 'قُلْ اَعُوْذُ بِرَبِّ النَّاسِۙ',
      latin: 'Qul a‘ūżu birabbin-nās',
      translation: 'Katakanlah, “Aku berlindung kepada Tuhannya manusia,',
      tafsir: 'Manusia butuh perlindungan dari bisikan halus yang merusak ketenteraman hati.',
    },
    {
      number: 2,
      arabic: 'مَلِكِ النَّاسِۙ',
      latin: 'Malikin-nās',
      translation: 'Raja manusia,',
    },
    {
      number: 3,
      arabic: 'اِلٰهِ النَّاسِۙ',
      latin: 'Ilāhin-nās',
      translation: 'sembahan manusia,',
    },
    {
      number: 4,
      arabic: 'مِنْ شَرِّ الْوَسْوَاسِ ەۙ الْخَنَّاسِۖ',
      latin: 'Min syarril-waswāsil-khannās',
      translation: 'dari kejahatan (bisikan) setan yang bersembunyi,',
    },
    {
      number: 5,
      arabic: 'الَّذِيْ يُوَسْوِسُ فِيْ صُدُوْرِ النَّاسِۙ',
      latin: 'Allażī yuwaswisu fī ṣudūrin-nās',
      translation: 'yang membisikkan (kejahatan) ke dalam dada manusia,',
    },
    {
      number: 6,
      arabic: 'مِنَ الْجِنَّةِ وَالنَّاسِ',
      latin: 'Minal-jinnati wan-nās',
      translation: 'dari (golongan) jin dan manusia.”',
    },
  ],
};

export const DAILY_TADABBUR_VERSES = [
  {
    surahNumber: 94,
    surahName: 'Asy-Syarh',
    ayahNumber: 5,
    arabic: 'فَاِنَّ مَعَ الْعُسْرِ يُسْرًاۙ',
    translation: 'Maka sesungguhnya beserta kesulitan ada kemudahan.',
    prompt: 'Apa satu kesulitan yang sedang terasa berat hari ini, dan tanda kemudahan kecil apa yang sudah hadir bersamanya?',
  },
  {
    surahNumber: 13,
    surahName: 'Ar-Rad',
    ayahNumber: 28,
    arabic: 'اَلَا بِذِكْرِ اللّٰهِ تَطْمَئِنُّ الْقُلُوْبُ',
    translation: 'Ingatlah, hanya dengan mengingat Allah hati menjadi tenteram.',
    prompt: 'Kapan terakhir kali Anda berhenti sejenak dari layar untuk benar-benar menghadirkan ketenangan dzikir di dalam hati?',
  },
  {
    surahNumber: 2,
    surahName: 'Al-Baqarah',
    ayahNumber: 286,
    arabic: 'لَا يُكَلِّفُ اللّٰهُ نَفْسًا اِلَّا وُسْعَهَا',
    translation: 'Allah tidak membebani seseorang melainkan sesuai dengan kesanggupannya.',
    prompt: 'Amanah apa yang sempat membuat Anda ragu pada diri sendiri, padahal Allah tahu Anda mampu melewatinya?',
  },
  {
    surahNumber: 14,
    surahName: 'Ibrahim',
    ayahNumber: 7,
    arabic: 'لَىِٕنْ شَكَرْتُمْ لَاَزِيْدَنَّكُمْ',
    translation: 'Sesungguhnya jika kamu bersyukur, niscaya Aku akan menambah (nikmat) kepadamu.',
    prompt: 'Sebutkan tiga nikmat sederhana hari ini yang sering terlewat untuk disyukuri.',
  },
  {
    surahNumber: 65,
    surahName: 'At-Talaq',
    ayahNumber: 3,
    arabic: 'وَمَنْ يَّتَوَكَّلْ عَلَى اللّٰهِ فَهُوَ حَسْبُهٗ',
    translation: 'Dan barangsiapa bertawakal kepada Allah, niscaya Allah akan mencukupkan (keperluan)nya.',
    prompt: 'Hal di luar kendali mana yang perlu Anda lepaskan dengan tawakal hari ini setelah berikhtiar?',
  },
];
