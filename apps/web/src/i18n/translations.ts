export type Locale = 'en' | 'so' | 'ar';

export interface Translations {
  dir: 'ltr' | 'rtl';
  brandTagline: string;
  nav: {
    home: string;
    marketplace: string;
    about: string;
    docs: string;
    contact: string;
    addToDiscord: string;
    signIn: string;
    dashboard: string;
    admin: string;
    account: string;
    signOut: string;
  };
  hero: {
    badge: string;
    titleLine1: string;
    titleLine2: string;
    subtitle: string;
    ctaAddDiscord: string;
    ctaDashboard: string;
    ctaMarketplace: string;
    ctaDocs: string;
    statBots: string;
    statLanguages: string;
    statFree: string;
  };
  sections: {
    ecosystemHeading: string;
    ecosystemSubheading: string;
    viewAllBots: string;
    stepsHeading: string;
    stepsSubheading: string;
    step1Title: string;
    step1Desc: string;
    step2Title: string;
    step2Desc: string;
    step3Title: string;
    step3Desc: string;
    ctaHeading: string;
    ctaSubheading: string;
  };
  marketplace: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allCategories: string;
    emptyState: string;
    resetFilters: string;
    viewDetails: string;
  };
  contact: {
    title: string;
    subtitle: string;
    submit: string;
    submitting: string;
  };
  footer: {
    description: string;
    rights: string;
  };
}

export const TRANSLATIONS: Record<Locale, Translations> = {
  en: {
    dir: 'ltr',
    brandTagline: 'Intelligence That Brings Communities Together.',
    nav: {
      home: 'Home',
      marketplace: 'Plugins',
      about: 'About',
      docs: 'Docs',
      contact: 'Support',
      addToDiscord: 'Add to Discord',
      signIn: 'Login',
      dashboard: 'Dashboard',
      admin: 'Admin',
      account: 'Account',
      signOut: 'Sign Out',
    },
    hero: {
      badge: 'All-in-One Discord Bot · Somali · English · Arabic',
      titleLine1: 'Intelligence That Brings',
      titleLine2: 'Communities Together.',
      subtitle:
        'Build a better Discord server with AI chat, voice assistant, moderation, welcome messages, tickets, leveling, and analytics — all in one bot.',
      ctaAddDiscord: 'Add to Discord',
      ctaDashboard: 'Open Dashboard',
      ctaMarketplace: 'Explore Plugins',
      ctaDocs: 'Docs',
      statBots: 'Powerful Plugins',
      statLanguages: 'Multilingual AI',
      statFree: 'Free to Start',
    },
    sections: {
      ecosystemHeading: 'Everything your server needs',
      ecosystemSubheading:
        'Turn on only the features you want from one simple dashboard.',
      viewAllBots: 'See all 10 plugins',
      stepsHeading: 'Up and running in 60 seconds',
      stepsSubheading: 'No coding required. Manage your entire server in three simple steps.',
      step1Title: 'Add to Discord',
      step1Desc: 'Invite CARDOSO BOTS to your server with one click.',
      step2Title: 'Pick your plugins',
      step2Desc: 'Enable AI, Welcome, Moderation, Tickets, XP, or Voice AI in your Dashboard.',
      step3Title: 'Enjoy your community',
      step3Desc: 'Your server runs smoothly 24/7 in Somali, English, and Arabic.',
      ctaHeading: 'Ready to level up your Discord server?',
      ctaSubheading: 'Add CARDOSO BOTS for free and customize your community in seconds.',
    },
    marketplace: {
      title: 'CARDOSO Plugins',
      subtitle: 'All 10 built-in modules included in one Discord bot.',
      searchPlaceholder: 'Search plugins or commands...',
      allCategories: 'All',
      emptyState: 'No plugins match your search.',
      resetFilters: 'Reset',
      viewDetails: 'View Commands',
    },
    contact: {
      title: 'Support',
      subtitle: 'Need help with CARDOSO BOTS? Send us a message below.',
      submit: 'Submit Inquiry to API',
      submitting: 'Submitting...',
    },
    footer: {
      description:
        'The all-in-one multilingual Discord bot for AI chat, voice, moderation, welcoming, and community growth.',
      rights: '© 2026 CARDOSO BOTS. All rights reserved.',
    },
  },
  so: {
    dir: 'ltr',
    brandTagline: 'Garaad Isku Keena Bulshooyinka.',
    nav: {
      home: 'Bogga Hore',
      marketplace: 'Bot-yada',
      about: 'Nagu Saabsan',
      docs: 'Hagaha',
      contact: 'Taageero',
      addToDiscord: 'Ku Dar Discord',
      signIn: 'Gal',
      dashboard: 'Dashboard',
      admin: 'Admin',
      account: 'Koontada',
      signOut: 'Ka Bax',
    },
    hero: {
      badge: '10 Bot oo Hal Meel Ku Jira · Soomaali · English · Carabi',
      titleLine1: 'Garaad Isku Keena',
      titleLine2: 'Bulshooyinka Caalamka.',
      subtitle:
        'Maamul oo kor u qaad server-kaaga Discord adigoo isticmaalaya AI Chat, Voice AI, Soo Dhaweyn, Amni, Tickets, XP, iyo Analytics — hal bot keliya.',
      ctaAddDiscord: 'Ku Dar Discord',
      ctaDashboard: 'Fur Dashboard',
      ctaMarketplace: 'Eeg 10-ka Bot',
      ctaDocs: 'Hagaha',
      statBots: 'Bot oo Diyaar ah',
      statLanguages: 'Luqadaha AI',
      statFree: 'Bilaash Ku Bilow',
    },
    sections: {
      ecosystemHeading: 'Wax Kasta oo Server-kaagu u Baahan Yahay',
      ecosystemSubheading: 'Ka shid keliya adeegyada aad rabto hal Dashboard oo fudud.',
      viewAllBots: 'Arag dhammaan 10-ka bot',
      stepsHeading: 'Ku bilow 60 ilbiriqsi gudahood',
      stepsSubheading: 'Looma baahna aqoon koodh. Maamul server-kaaga 3 tallaabo oo fudud.',
      step1Title: 'Ku dar Discord',
      step1Desc: 'Hal gujin ugu dar CARDOSO BOTS server-kaaga Discord.',
      step2Title: 'Dooro bot-yada',
      step2Desc: 'Dashboard-ka ka shid AI, Welcome, Moderation, Tickets, XP, ama Voice AI.',
      step3Title: 'Ku raaxayso bulshadaada',
      step3Desc: 'Server-kaagu si habsami leh ayuu 24/7 ugu shaqeynayaa Soomaali, English & Carabi.',
      ctaHeading: 'Ma diyaar baad u tahay inaad server-kaaga casriyeyso?',
      ctaSubheading: 'Bilaash ugu dar CARDOSO BOTS server-kaaga hadda.',
    },
    marketplace: {
      title: '10-ka Bot ee CARDOSO',
      subtitle: 'Dhammaan 10-ka adeeg ee ku dhex jira hal Discord Bot.',
      searchPlaceholder: 'Raadi bot ama amar...',
      allCategories: 'Dhammaan',
      emptyState: 'Ma jiro bot ku habboon raadintaada.',
      resetFilters: 'Nadiifi',
      viewDetails: 'Eeg Amarrada',
    },
    contact: {
      title: 'Taageero',
      subtitle: 'Caawinaad ma u baahan tahay? Fariin noo soo dir hoos.',
      submit: 'Submit Inquiry to API',
      submitting: 'Waa la dirayaa...',
    },
    footer: {
      description:
        'Hal Discord bot oo isku keena AI Soomaali/English/Carabi ah, Voice AI, ilaalin, soo dhaweyn, iyo kobcinta bulshada.',
      rights: '© 2026 CARDOSO BOTS. Xuquuqda oo dhan way xifdisan tahay.',
    },
  },
  ar: {
    dir: 'rtl',
    brandTagline: 'ذكاء يجمع المجتمعات معاً.',
    nav: {
      home: 'الرئيسية',
      marketplace: 'البوتات',
      about: 'عن المنصة',
      docs: 'الدليل',
      contact: 'الدعم',
      addToDiscord: 'أضف إلى ديسكورد',
      signIn: 'دخول',
      dashboard: 'لوحة التحكم',
      admin: 'الإدارة',
      account: 'الحساب',
      signOut: 'خروج',
    },
    hero: {
      badge: '10 إضافات في بوت واحد · الصومالية · الإنجليزية · العربية',
      titleLine1: 'ذكاء يجمع',
      titleLine2: 'المجتمعات معاً.',
      subtitle:
        'طوّر خادم ديسكورد الخاص بك عبر محادثة الذكاء الاصطناعي، الصوت الذكي، الإشراف، الترحيب، التذاكر، والمستويات — كل ذلك في بوت واحد.',
      ctaAddDiscord: 'أضف إلى ديسكورد',
      ctaDashboard: 'افتح لوحة التحكم',
      ctaMarketplace: 'استعرض البوتات',
      ctaDocs: 'الدليل',
      statBots: 'إضافات قوية',
      statLanguages: 'ذكاء متعدد اللغات',
      statFree: 'مجاني للبدء',
    },
    sections: {
      ecosystemHeading: 'كل ما يحتاجه خادمك في مكان واحد',
      ecosystemSubheading: 'فعّل فقط الميزات التي تحتاجها من لوحة تحكم واحدة وبسيطة.',
      viewAllBots: 'عرض جميع البوتات الـ 10',
      stepsHeading: 'جاهز خلال 60 ثانية',
      stepsSubheading: 'بدون أي برمجة — أدر مجتمعك في ثلاث خطوات سهلة.',
      step1Title: 'أضف البوت إلى ديسكورد',
      step1Desc: 'ادعُ CARDOSO BOTS إلى خادمك بنقرة واحدة.',
      step2Title: 'اختر إضافاتك',
      step2Desc: 'فعّل الذكاء الاصطناعي، الترحيب، الإشراف، التذاكر، أو الصوت من لوحة التحكم.',
      step3Title: 'استمتع بمجتمع نشط',
      step3Desc: 'يعمل خادمك بسلاسة على مدار الساعة بالصومالية والإنجليزية والعربية.',
      ctaHeading: 'هل أنت مستعد لتطوير خادم ديسكورد الخاص بك؟',
      ctaSubheading: 'أضف CARDOSO BOTS مجاناً وابدأ الآن.',
    },
    marketplace: {
      title: 'إضافات CARDOSO',
      subtitle: 'جميع الوحدات العشر مدمجة في بوت ديسكورد واحد.',
      searchPlaceholder: 'ابحث عن إضافة أو أمر...',
      allCategories: 'الكل',
      emptyState: 'لا توجد نتائج مطابقة.',
      resetFilters: 'إعادة ضبط',
      viewDetails: 'عرض الأوامر',
    },
    contact: {
      title: 'الدعم',
      subtitle: 'هل تحتاج إلى مساعدة؟ أرسل لنا رسالة أدناه.',
      submit: 'Submit Inquiry to API',
      submitting: 'جاري الإرسال...',
    },
    footer: {
      description:
        'بوت ديسكورد شامل يجمع الذكاء الاصطناعي متعدد اللغات والصوت والإشراف والترحيب ونمو المجتمعات.',
      rights: '© 2026 CARDOSO BOTS. جميع الحقوق محفوظة.',
    },
  },
};
