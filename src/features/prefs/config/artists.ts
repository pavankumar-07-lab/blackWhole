// [prefs-patch] Artist seed configuration for personalized recommendations
// Curated list of popular artists across Indian and global music with native script names

export interface ArtistSeed {
  id: string;
  name: string; // Primary name (usually English/romanized)
  nativeName?: string; // Native script name
  aliases: string[]; // Transliteration variants and alternate spellings
  languages: string[]; // Language IDs from languages.ts
  role: 'singer' | 'composer' | 'band' | 'lyricist' | 'multi';
  mbid?: string; // MusicBrainz ID for future metadata fetching
  wikidata?: string; // Wikidata ID for image fetching
  popular?: boolean; // Show in top suggestions
}

export const ARTIST_SEEDS: ArtistSeed[] = [
  // Hindi Cinema & Pop
  {
    id: 'arijit-singh',
    name: 'Arijit Singh',
    nativeName: 'अरिजीत सिंह',
    aliases: ['Arijeet Singh', 'Arijit', 'Arijeet'],
    languages: ['hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'shreya-ghoshal',
    name: 'Shreya Ghoshal',
    nativeName: 'श्रेया घोषाल',
    aliases: ['Shriya Ghoshal', 'Shreya'],
    languages: ['hindi', 'tamil', 'telugu', 'bengali', 'kannada', 'malayalam'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'lata-mangeshkar',
    name: 'Lata Mangeshkar',
    nativeName: 'लता मंगेशकर',
    aliases: ['Lata', 'Lata Mangeshkar'],
    languages: ['hindi', 'marathi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'kishore-kumar',
    name: 'Kishore Kumar',
    nativeName: 'किशोर कुमार',
    aliases: ['Kishore', 'Kishor Kumar'],
    languages: ['hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'mohammed-rafi',
    name: 'Mohammed Rafi',
    nativeName: 'मोहम्मद रफ़ी',
    aliases: ['Rafi', 'Mohammad Rafi'],
    languages: ['hindi', 'urdu'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'asha-bhosle',
    name: 'Asha Bhosle',
    nativeName: 'आशा भोंसले',
    aliases: ['Asha', 'Ashaji'],
    languages: ['hindi', 'marathi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'ar-rahman',
    name: 'A.R. Rahman',
    nativeName: 'ஏ. ஆர். ரகுமான்',
    aliases: ['AR Rahman', 'Allah Rakha Rahman', 'Rahman'],
    languages: ['hindi', 'tamil', 'telugu'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'sonu-nigam',
    name: 'Sonu Nigam',
    nativeName: 'सोनू निगम',
    aliases: ['Sonu', 'Sonu Nigaam'],
    languages: ['hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'atif-aslam',
    name: 'Atif Aslam',
    nativeName: 'عاطف اسلم',
    aliases: ['Atif', 'Adeef Aslam'],
    languages: ['hindi', 'urdu'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'neha-kakkar',
    name: 'Neha Kakkar',
    nativeName: 'नेहा कक्कड़',
    aliases: ['Neha', 'Neha Kakar'],
    languages: ['hindi', 'punjabi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'pritam',
    name: 'Pritam',
    nativeName: 'प्रीतम',
    aliases: ['Pritam Chakraborty'],
    languages: ['hindi'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'amit-trivedi',
    name: 'Amit Trivedi',
    nativeName: 'अमित त्रिवेदी',
    aliases: ['Amit'],
    languages: ['hindi'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'vishal-shekhar',
    name: 'Vishal-Shekhar',
    nativeName: 'विशाल-शेखर',
    aliases: ['Vishal Shekhar', 'Vishal Dadlani', 'Shekhar Ravjiani'],
    languages: ['hindi'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'armaan-malik',
    name: 'Armaan Malik',
    nativeName: 'अरमान मलिक',
    aliases: ['Armaan', 'Arman Malik'],
    languages: ['hindi', 'telugu', 'tamil'],
    role: 'singer',
  },
  {
    id: 'sunidhi-chauhan',
    name: 'Sunidhi Chauhan',
    nativeName: 'सुनिधि चौहान',
    aliases: ['Sunidhi'],
    languages: ['hindi'],
    role: 'singer',
  },
  {
    id: 'udit-narayan',
    name: 'Udit Narayan',
    nativeName: 'उदित नारायण',
    aliases: ['Udit', 'Udit Narayan Jha'],
    languages: ['hindi', 'nepali'],
    role: 'singer',
  },
  {
    id: 'alka-yagnik',
    name: 'Alka Yagnik',
    nativeName: 'अलका याग्निक',
    aliases: ['Alka'],
    languages: ['hindi'],
    role: 'singer',
  },
  {
    id: 'kumar-sanu',
    name: 'Kumar Sanu',
    nativeName: 'कुमार सानू',
    aliases: ['Kumar'],
    languages: ['hindi', 'bengali'],
    role: 'singer',
  },

  // Telugu / Tollywood
  {
    id: 'sp-balasubrahmanyam',
    name: 'S.P. Balasubrahmanyam',
    nativeName: 'ఎస్. పి. బాలసుబ్రహ్మణ్యం',
    aliases: ['SPB', 'SP Balu', 'Balu', 'S P Balasubramaniam'],
    languages: ['telugu', 'tamil', 'kannada', 'hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'devi-sri-prasad',
    name: 'Devi Sri Prasad',
    nativeName: 'దేవి శ్రీ ప్రసాద్',
    aliases: ['DSP', 'Devi Sri', 'Devisri Prasad'],
    languages: ['telugu', 'tamil'],
    role: 'composer',
    popular: true,
  },
  {
    id: 's-thaman',
    name: 'S. Thaman',
    nativeName: 'ఎస్. తమన్',
    aliases: ['Thaman', 'Thaman S'],
    languages: ['telugu', 'tamil'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'mm-keeravani',
    name: 'M.M. Keeravani',
    nativeName: 'ఎం. ఎం. కీరవాణి',
    aliases: ['MM Keeravani', 'Keeravani', 'M M Kreem'],
    languages: ['telugu', 'tamil', 'hindi'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'sid-sriram',
    name: 'Sid Sriram',
    nativeName: 'సిద్ శ్రీరామ్',
    aliases: ['Sid Shriram', 'Sidd Sriram', 'Siddharth Sriram'],
    languages: ['telugu', 'tamil', 'kannada', 'malayalam'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'anurag-kulkarni',
    name: 'Anurag Kulkarni',
    nativeName: 'అనురాగ్ కుల్కర్ణి',
    aliases: ['Anurag'],
    languages: ['telugu'],
    role: 'singer',
  },
  {
    id: 'chithra',
    name: 'K.S. Chithra',
    nativeName: 'కె. ఎస్. చిత్ర',
    aliases: ['Chitra', 'KS Chitra', 'Chithra'],
    languages: ['telugu', 'tamil', 'kannada', 'malayalam', 'hindi'],
    role: 'singer',
  },
  {
    id: 'mangli',
    name: 'Mangli',
    nativeName: 'మంగ్లి',
    aliases: ['Satyavathi Rathod'],
    languages: ['telugu'],
    role: 'singer',
  },
  {
    id: 'ilaiyaraaja',
    name: 'Ilaiyaraaja',
    nativeName: 'இளையராஜா',
    aliases: ['Ilayaraja', 'Isaignani', 'Maestro'],
    languages: ['tamil', 'telugu', 'kannada', 'malayalam'],
    role: 'composer',
    popular: true,
  },

  // Tamil / Kollywood
  {
    id: 'anirudh-ravichander',
    name: 'Anirudh Ravichander',
    nativeName: 'அனிருத் ரவிச்சந்தர்',
    aliases: ['Anirudh', 'Anirudh Ravichandran'],
    languages: ['tamil', 'telugu'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'yuvan-shankar-raja',
    name: 'Yuvan Shankar Raja',
    nativeName: 'யுவன் சங்கர் ராஜா',
    aliases: ['Yuvan', 'YSR'],
    languages: ['tamil'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'harris-jayaraj',
    name: 'Harris Jayaraj',
    nativeName: 'ஹாரிஸ் ஜெயராஜ்',
    aliases: ['Harris'],
    languages: ['tamil', 'telugu'],
    role: 'composer',
    popular: true,
  },
  {
    id: 's-janaki',
    name: 'S. Janaki',
    nativeName: 'எஸ். ஜானகி',
    aliases: ['Janaki', 'Sowbhagya Janaki'],
    languages: ['tamil', 'telugu', 'kannada', 'malayalam'],
    role: 'singer',
  },
  {
    id: 'hariharan',
    name: 'Hariharan',
    nativeName: 'ஹரிஹரன்',
    aliases: ['Hariharan Anantha Subramani'],
    languages: ['tamil', 'hindi', 'malayalam'],
    role: 'singer',
  },
  {
    id: 'vijay-prakash',
    name: 'Vijay Prakash',
    nativeName: 'விஜய் பிரகாஷ்',
    aliases: ['Vijay'],
    languages: ['kannada', 'tamil', 'telugu', 'hindi'],
    role: 'singer',
  },

  // Kannada / Sandalwood
  {
    id: 'v-harikrishna',
    name: 'V. Harikrishna',
    nativeName: 'ವಿ. ಹರಿಕೃಷ್ಣ',
    aliases: ['Harikrishna', 'Hari Krishna'],
    languages: ['kannada'],
    role: 'composer',
  },
  {
    id: 'sanjith-hegde',
    name: 'Sanjith Hegde',
    nativeName: 'ಸಂಜಿತ್ ಹೆಗ್ಡೆ',
    aliases: ['Sanjith'],
    languages: ['kannada', 'tamil'],
    role: 'singer',
  },

  // Malayalam / Mollywood
  {
    id: 'kj-yesudas',
    name: 'K.J. Yesudas',
    nativeName: 'കെ. ജെ. യേശുദാസ്',
    aliases: ['Yesudas', 'KJ Yesudas'],
    languages: ['malayalam', 'tamil', 'telugu', 'kannada', 'hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'mg-sreekumar',
    name: 'M.G. Sreekumar',
    nativeName: 'എം. ജി. ശ്രീകുമാർ',
    aliases: ['MG Sreekumar', 'Sreekumar'],
    languages: ['malayalam'],
    role: 'singer',
  },

  // Bengali
  {
    id: 'rabindranath-tagore',
    name: 'Rabindranath Tagore',
    nativeName: 'রবীন্দ্রনাথ ঠাকুর',
    aliases: ['Tagore', 'Rabindra Sangeet'],
    languages: ['bengali'],
    role: 'composer',
    popular: true,
  },
  {
    id: 'arijit-singh-bengali',
    name: 'Arijit Singh',
    nativeName: 'অরিজিৎ সিং',
    aliases: ['Arijit'],
    languages: ['bengali', 'hindi'],
    role: 'singer',
  },

  // Marathi
  {
    id: 'ajay-atul',
    name: 'Ajay-Atul',
    nativeName: 'अजय-अतुल',
    aliases: ['Ajay Atul', 'Ajay Gogavale', 'Atul Gogavale'],
    languages: ['marathi', 'hindi'],
    role: 'composer',
  },

  // Punjabi
  {
    id: 'diljit-dosanjh',
    name: 'Diljit Dosanjh',
    nativeName: 'ਦਿਲਜੀਤ ਦੋਸਾਂਝ',
    aliases: ['Diljit', 'Diljeet Dosanjh'],
    languages: ['punjabi', 'hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'ap-dhillon',
    name: 'AP Dhillon',
    nativeName: 'ਏ.ਪੀ. ਧਿੱਲੋਂ',
    aliases: ['AP', 'Amrit Pal Dhillon'],
    languages: ['punjabi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'sidhu-moose-wala',
    name: 'Sidhu Moose Wala',
    nativeName: 'ਸਿੱਧੂ ਮੂਸੇਵਾਲਾ',
    aliases: ['Sidhu', 'Moose Wala', 'Shubhdeep Singh Sidhu'],
    languages: ['punjabi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'guru-randhawa',
    name: 'Guru Randhawa',
    nativeName: 'ਗੁਰੂ ਰਾਂਧਾਵਾ',
    aliases: ['Guru'],
    languages: ['punjabi', 'hindi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'badshah',
    name: 'Badshah',
    nativeName: 'बादशाह',
    aliases: ['Aditya Prateek Singh Sisodia'],
    languages: ['punjabi', 'hindi'],
    role: 'singer',
  },
  {
    id: 'yo-yo-honey-singh',
    name: 'Yo Yo Honey Singh',
    nativeName: 'ਯੋ ਯੋ ਹਨੀ ਸਿੰਘ',
    aliases: ['Honey Singh', 'YoYo', 'Hirdesh Singh'],
    languages: ['punjabi', 'hindi'],
    role: 'singer',
  },

  // Ghazal & Sufi
  {
    id: 'nusrat-fateh-ali-khan',
    name: 'Nusrat Fateh Ali Khan',
    nativeName: 'نصرت فتح علی خان',
    aliases: ['Nusrat', 'NFAK'],
    languages: ['urdu', 'punjabi'],
    role: 'singer',
    popular: true,
  },
  {
    id: 'ghulam-ali',
    name: 'Ghulam Ali',
    nativeName: 'غلام علی',
    aliases: ['Ghulam Ali Khan'],
    languages: ['urdu', 'hindi'],
    role: 'singer',
  },
  {
    id: 'jagjit-singh',
    name: 'Jagjit Singh',
    nativeName: 'जगजीत सिंह',
    aliases: ['Jagjit', 'Jagit Singh'],
    languages: ['hindi', 'urdu', 'punjabi'],
    role: 'singer',
    popular: true,
  },

  // Independent / Indie
  {
    id: 'prateek-kuhad',
    name: 'Prateek Kuhad',
    nativeName: 'प्रतीक कुहाड',
    aliases: ['Prateek'],
    languages: ['hindi', 'english'],
    role: 'singer',
  },
  {
    id: 'ritviz',
    name: 'Ritviz',
    nativeName: 'ऋत्विज़',
    aliases: ['Ritviz Srivastava'],
    languages: ['hindi', 'english'],
    role: 'singer',
  },
  {
    id: 'nucleya',
    name: 'Nucleya',
    nativeName: 'न्यूक्लिया',
    aliases: ['Udyan Sagar'],
    languages: ['instrumental'],
    role: 'composer',
  },

  // Global popular (for reference/diversity)
  {
    id: 'bts',
    name: 'BTS',
    nativeName: '방탄소년단',
    aliases: ['Bangtan Boys', 'Bangtan Sonyeondan'],
    languages: ['korean'],
    role: 'band',
    popular: true,
  },
  {
    id: 'blackpink',
    name: 'BLACKPINK',
    nativeName: '블랙핑크',
    aliases: ['Black Pink'],
    languages: ['korean'],
    role: 'band',
    popular: true,
  },
];

/**
 * Get artists filtered by selected languages, sorted by popularity
 */
export function getArtistsForLanguages(languageIds: string[]): ArtistSeed[] {
  if (languageIds.length === 0) {
    // No languages selected: return a diverse popular set
    return ARTIST_SEEDS.filter((a) => a.popular).slice(0, 24);
  }
  
  const languageSet = new Set(languageIds);
  const matches = ARTIST_SEEDS.filter((artist) =>
    artist.languages.some((lang) => languageSet.has(lang))
  );
  
  // Sort by popularity, then alphabetically
  return matches.sort((a, b) => {
    if (a.popular && !b.popular) return -1;
    if (!a.popular && b.popular) return 1;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Get artist by ID
 */
export function getArtistById(id: string): ArtistSeed | undefined {
  return ARTIST_SEEDS.find((a) => a.id === id);
}

/**
 * Search artists by name (supports native names and aliases)
 */
export function searchArtists(query: string): ArtistSeed[] {
  const q = query.toLowerCase().trim();
  if (!q) return [];
  
  return ARTIST_SEEDS.filter((artist) => {
    return (
      artist.name.toLowerCase().includes(q) ||
      artist.nativeName?.includes(q) ||
      artist.aliases.some((alias) => alias.toLowerCase().includes(q))
    );
  }).slice(0, 20);
}
