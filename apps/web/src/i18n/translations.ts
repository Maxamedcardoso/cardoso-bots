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
    ctaMarketplace: string;
    ctaDocs: string;
    statBots: string;
    statLanguages: string;
    statRam: string;
    statPhase: string;
  };
  sections: {
    ecosystemHeading: string;
    ecosystemSubheading: string;
    viewAllBots: string;
    pillarsHeading: string;
    pillarsSubheading: string;
    voiceHeading: string;
    voiceSubheading: string;
    roadmapHeading: string;
    roadmapSubheading: string;
  };
  marketplace: {
    title: string;
    subtitle: string;
    searchPlaceholder: string;
    allCategories: string;
    allResources: string;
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
      marketplace: 'Marketplace',
      about: 'About',
      docs: 'Docs',
      contact: 'Support',
      signIn: 'Sign In',
      dashboard: 'Dashboard',
      admin: 'Admin',
      account: 'Account & Servers',
      signOut: 'Sign Out',
    },
    hero: {
      badge: 'v1.0.0 Production Ready · All 8 Phases & 10 Modular Bots Live',
      titleLine1: 'Intelligence That Brings',
      titleLine2: 'Communities Together.',
      subtitle:
        'CARDOSO BOTS is a unified, modular Discord bot ecosystem engineered for global communities — combining multilingual AI (Somali, English, Arabic), consent-first Voice AI, moderation, tickets, translation, gaming, automation, and privacy-respecting analytics.',
      ctaMarketplace: 'Explore 10 Modular Bots',
      ctaDocs: 'Read Setup Docs',
      statBots: 'Modular Bot Services',
      statLanguages: 'Core AI Languages',
      statRam: 'Local Laptop Target',
      statPhase: 'Active Build Phase',
    },
    sections: {
      ecosystemHeading: 'The CARDOSO Bot Ecosystem',
      ecosystemSubheading:
        'Ten independent, configurable bot modules — enable only what your Discord server needs without bloat.',
      viewAllBots: 'Open Full Marketplace',
      pillarsHeading: 'Engineered for Real-World Reliability',
      pillarsSubheading:
        'Free-first architecture, honest limits, strict tenant isolation, and zero fake UI demos.',
      voiceHeading: 'Consent-First Voice AI Pipeline',
      voiceSubheading:
        'A real, open-source voice loop engineered to run cleanly as an independent worker on an 8GB RAM laptop.',
      roadmapHeading: 'Transparent 8-Phase Engineering Roadmap',
      roadmapSubheading:
        'Built methodically phase by phase — every feature is wired to real backend code and tested before advancing.',
    },
    marketplace: {
      title: 'CARDOSO Bot Marketplace',
      subtitle:
        'Discover all 10 modular CARDOSO bots, inspect slash commands, review required Discord permissions, and explore privacy guarantees.',
      searchPlaceholder: 'Search bots, slash commands, Somali, Whisper, tickets...',
      allCategories: 'All Categories',
      allResources: 'All RAM Profiles',
      emptyState: 'No bots match your current search or filter criteria.',
      resetFilters: 'Reset Filters',
      viewDetails: 'Inspect Module',
    },
    contact: {
      title: 'Contact & Engineering Support',
      subtitle:
        'Send a real support inquiry directly to the CARDOSO BOTS API or review self-hosting and free-first FAQs.',
      submit: 'Submit Inquiry to API',
      submitting: 'Submitting...',
    },
    footer: {
      description:
        'A premium, free-first global Discord bot platform uniting multilingual AI, consent-first voice, moderation, and automation in one modular architecture.',
      rights: 'CARDOSO BOTS Platform · Built Phase-by-Phase with Transparency.',
    },
  },
  so: {
    dir: 'ltr',
    brandTagline: 'Garaad Isku Keena Bulshooyinka.',
    nav: {
      home: 'Bogga Hore',
      marketplace: 'Suuqa Bot-yada',
      about: 'Nagu Saabsan',
      docs: 'Dukumenti',
      contact: 'Taageero',
      signIn: 'Gal / Isdiiwaangeli',
      dashboard: 'Dashboard',
      admin: 'Maamulka (Admin)',
      account: 'Koontada & Server-rada',
      signOut: 'Ka Bax',
    },
    hero: {
      badge: 'v1.0.0 Waa Diyaar (Dhammaan 8-da Marxaladood & 10/10 Bots)',
      titleLine1: 'Garaad Isku Keena',
      titleLine2: 'Bulshooyinka Caalamka.',
      subtitle:
        'CARDOSO BOTS waa nidaam dhammaystiran oo isku xira 10 bot oo madax-bannaan — oo ay ku jiraan AI ku hadasha Soomaali, Ingiriisi iyo Carabi, Voice AI oggolaansho ku salaysan, ilaalinta server-ka, tigidhada taageerada, tarjumaadda, iyo analytics qarsoodi ilaaliya.',
      ctaMarketplace: 'Eeg 10-ka Bot',
      ctaDocs: 'Akhri Hagaha Rakibaadda',
      statBots: 'Adeegyo Bot oo Madax-bannaan',
      statLanguages: 'Luqadaha Muhiimka ah',
      statRam: 'Deegaanka Laptop-ka',
      statPhase: 'Marxaladda Hadda Shaqaynaysa',
    },
    sections: {
      ecosystemHeading: 'Nidaamka Bot-yada CARDOSO',
      ecosystemSubheading:
        'Toban bot oo si gaar ah loo shidi karo loona habayn karo — dooro keliya wixii server-kaagu u baahan yahay.',
      viewAllBots: 'Fur Suuqa Bot-yada',
      pillarsHeading: 'Loo Dhisay Tayada & Amniga Dhabta ah',
      pillarsSubheading:
        'Qaab-dhismeed bilaash-ku-bilow ah (Free-First), xuduudo daacad ah, iyo ammaan kala soocaya macaamiisha.',
      voiceHeading: 'Habka Codka AI ee Oggolaanshaha Leh',
      voiceSubheading:
        'Nidaam dhab ah oo codka fahma kana jawaaba isagoo aan si qarsoodi ah wax u duubin, si gaar ahna u shaqayn kara laptop 8GB RAM leh.',
      roadmapHeading: 'Qorshaha Dhismaha ee 8-da Marxaladood',
      roadmapSubheading:
        'Marxalad kasta waxaa la dhisaa iyadoo leh code dhab ah iyo tijaabin buuxda ka hor inta aan loo gudbin marxaladda xigta.',
    },
    marketplace: {
      title: 'Suuqa Bot-yada CARDOSO',
      subtitle:
        'Baadh dhammaan 10-ka bot, arag amarrada (slash commands), oggolaanshaha Discord ee loo baahan yahay, iyo siyaasadda qarsoodiga.',
      searchPlaceholder: 'Raadi bot, amar, Soomaali, cod, tigidho...',
      allCategories: 'Dhammaan Qaybaha',
      allResources: 'Dhammaan Heerarka RAM',
      emptyState: 'Ma jiro bot ku habboon raadintaada hadda.',
      resetFilters: 'Nadiifi Shaandhaynta',
      viewDetails: 'Eeg Faahfaahinta',
    },
    contact: {
      title: 'La Xiriir & Taageerada Farsamo',
      subtitle:
        'U dir fariin taageero oo dhab ah API-ga CARDOSO BOTS ama ka akhri su’aalaha inta badan la isweydiiyo.',
      submit: 'U Dir Fariinta API-ga',
      submitting: 'Waa la dirayaa...',
    },
    footer: {
      description:
        'Platform caalami ah oo bilaash-ku-bilow ah kaas oo isku keena AI luqado badan ku hadasha, Voice AI, ilaalin, iyo otomaatig hal meel.',
      rights: 'CARDOSO BOTS Platform · Marxalad-marxalad loo dhisayo si daacad ah.',
    },
  },
  ar: {
    dir: 'rtl',
    brandTagline: 'ذكاء يجمع المجتمعات معاً.',
    nav: {
      home: 'الرئيسية',
      marketplace: 'سوق البوتات',
      about: 'عن المنصة',
      docs: 'التوثيق',
      contact: 'الدعم',
      signIn: 'تسجيل الدخول',
      dashboard: 'لوحة التحكم',
      admin: 'الإدارة',
      account: 'الحساب والخوادم',
      signOut: 'خروج',
    },
    hero: {
      badge: 'الإصدار 1.0.0 جاهز للإنتاج · جميع المراحل الـ 8 والـ 10 بوتات نشطة',
      titleLine1: 'ذكاء يجمع',
      titleLine2: 'المجتمعات معاً.',
      subtitle:
        'CARDOSO BOTS هي منظومة متكاملة تضم 10 بوتات مستقلة لخوادم ديسكورد — تجمع بين الذكاء الاصطناعي متعدد اللغات (الصومالية، الإنجليزية، العربية)، والصوت الذكي القائم على الموافقة، والإشراف، والتذاكر، والترجمة، والأتمتة، والتحليلات.',
      ctaMarketplace: 'استكشف 10 بوتات',
      ctaDocs: 'اقرأ دليل الإعداد',
      statBots: 'خدمات بوت معيارية',
      statLanguages: 'اللغات الأساسية',
      statRam: 'بيئة التطوير المحلية',
      statPhase: 'المرحلة النشطة حالياً',
    },
    sections: {
      ecosystemHeading: 'منظومة بوتات CARDOSO',
      ecosystemSubheading:
        'عشر وحدات بوت مستقلة وقابلة للتخصيص — فعّل فقط ما يحتاجه خادم ديسكورد الخاص بك.',
      viewAllBots: 'فتح سوق البوتات الكامل',
      pillarsHeading: 'مصممة للاعتمادية الحقيقية',
      pillarsSubheading:
        'معمارية مجانية أولاً، وحدود شفافة، وعزل كامل لبيانات العملاء، دون أي أزرار وهمية.',
      voiceHeading: 'مسار الصوت الذكي القائم على الموافقة',
      voiceSubheading:
        'مسار صوتي حقيقي مفتوح المصدر يعمل كخدمة مستقلة بسلاسة على أجهزة Windows بذاكرة 8GB RAM.',
      roadmapHeading: 'خارطة التطوير الشفافة من 8 مراحل',
      roadmapSubheading:
        'نبني المنصة مرحلة بعد مرحلة مع ربط فعلي بالخادم واختبارات آلية قبل الانتقال للمرحلة التالية.',
    },
    marketplace: {
      title: 'سوق بوتات CARDOSO',
      subtitle:
        'استعرض جميع البوتات العشرة، أوامر السلاش، الصلاحيات المطلوبة، وضمانات الخصوصية.',
      searchPlaceholder: 'ابحث عن بوت، أمر، العربية، الصومالية، الصوت...',
      allCategories: 'كل الفئات',
      allResources: 'كل مستويات الذاكرة',
      emptyState: 'لا توجد بوتات مطابقة لبحثك الحالي.',
      resetFilters: 'إعادة ضبط البحث',
      viewDetails: 'عرض تفاصيل البوت',
    },
    contact: {
      title: 'التواصل والدعم الفني',
      subtitle:
        'أرسل استفساراً فعلياً إلى خادم CARDOSO BOTS API أو تصفح الأسئلة الشائعة حول الاستضافة الذاتية.',
      submit: 'إرسال إلى الخادم',
      submitting: 'جاري الإرسال...',
    },
    footer: {
      description:
        'منصة عالمية معيارية لبوتات ديسكورد تجمع الذكاء الاصطناعي متعدد اللغات والصوت والإشراف والأتمتة بأسلوب مجاني أولاً.',
      rights: 'منصة CARDOSO BOTS · تطوير مرحلي شفاف وآمن.',
    },
  },
};
