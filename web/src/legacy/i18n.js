// UI translations: English, Bahasa Melayu, Chinese (Simplified), Tamil.
// "auto" shows the interface in English; the assistant itself replies in the user's language.
(() => {
  const T = {
    en: {
      title: "TownhallGPT",
      new: "New", search: "Search", reports: "My reports", agency: "Who handles this?",
      recents: "Recent Chats", language: "Language", auto: "Auto-detect",
      openSidebar: "Open sidebar", collapseSidebar: "Collapse sidebar", expandSidebar: "Expand sidebar",
      hero: "Tell me your problem!",
      heroSub: "Describe it in your own words, in English, Bahasa Melayu, 中文 or தமிழ். I'll find who's in charge, file the report and keep you updated.",
      add: "Add", upload: "Add photos", uploadDoc: "Add documents", docSoon: "Document upload is coming soon.",
      placeholder: "Describe the problem or ask a question",
      dictate: "Dictate", voice: "Voice conversation", send: "Send", remove: "Remove",
      demoNote: "Demo for AWS CendekiAwan 2026. Reports are not sent to real agencies. Never share your IC, bank or password details.",
      listening: "Listening…", speaking: "Speaking…", thinking: "Thinking…", end: "End",
      reportsTitle: "My reports",
      reportsSub: "Track the progress of everything you've reported. You don't need to follow up.",
      noReports: "No reports yet.",
      noReportsSub: "When you submit a report in the chat, you will get a reference number (TH-...) and can follow its progress here. No account needed.",
      searchTitle: "Search", close: "Close", all: "All", chats: "Chats", pages: "Pages", actions: "Actions",
      move: "Move", open: "Open", noResults: "No results", newReport: "New report", closeSearch: "Close search",
      wait: "Please wait, I'm still working on your message.",
      think: "Thinking",
      phrases: ["Reading your message", "Checking which agency is responsible", "Working out what to ask next"],
      error: "Sorry, I couldn't reach the assistant just now.", retry: "Retry",
      listenOpen: "I'm listening. Tell me your problem.",
      noSpeech: "Speech input isn't supported in this browser. Try Chrome or Edge.",
      noVoice: "Voice conversation isn't supported in this browser. Try Chrome or Edge.",
      dictErr: "Dictation error: ", micBlocked: "Microphone permission is blocked.",
      agencyTitle: "Who handles this?",
      agencyIntro: "Tell TownhallGPT what's wrong and where. It works out which body is responsible: a federal agency, a state body, your local council or a utility, anywhere in Malaysia.",
      examples: "Examples",
      ex: [
        ["Pothole on a town road", "Your local council (for example MBPJ in Petaling Jaya, DBKL in Kuala Lumpur)"],
        ["Pothole on a federal road", "JKR (Public Works Department)"],
        ["No water supply", "Your state water operator"],
        ["Uncollected rubbish", "SWCorp or your local council, depending on the state"],
        ["Power outage", "TNB, SESB or Sarawak Energy"],
        ["Overpricing", "KPDN"]
      ],
      demoShort: "Demo. Not an official government service.",
      endVoice: "End voice mode", recentReports: "Recent Reports", viewAll: "View all", noReportsMini: "No reports yet",
      guideEnter: "Press Enter to light it up on screen",
      guideReports: "These are your recent reports.",
      guideFound: "Matches for “{q}”: {n}. Click the highlighted one to open it.",
      guideMore: "Some matches are older. Click “{all}” to see them.",
      guideNone: "Nothing matches “{q}”. Try a keyword, a name or a date like “7 Dec”.",
      guideAsk: "What should I look for? Try “search pothole” or “search 7 Dec”.", searchHint: "Search your chats and pages", searchTip: "Tip: type \"search\" followed by a word to search here.",
      sug: [
        "There's a huge pothole on Jalan SS2/24 near the SS2 morning market in PJ",
        "When does the rubbish truck come to Taman Tun Dr Ismail?",
        "No water in my house in Bayan Lepas since 6am",
        "The street light on Jalan Tun Razak has been broken for a week",
        "This shop is selling cooking oil above the controlled price"
      ]
    },
    ms: {
      title: "TownhallGPT",
      new: "Baharu", search: "Cari", reports: "Laporan saya", agency: "Siapa yang uruskan?",
      recents: "Sembang Terkini", language: "Bahasa", auto: "Kesan automatik",
      openSidebar: "Buka bar sisi", collapseSidebar: "Tutup bar sisi", expandSidebar: "Kembangkan bar sisi",
      hero: "Ceritakan masalah anda!",
      heroSub: "Terangkan dengan kata-kata anda sendiri, dalam English, Bahasa Melayu, 中文 atau தமிழ். Saya akan cari pihak yang bertanggungjawab, failkan laporan dan maklumkan perkembangannya.",
      add: "Tambah", upload: "Tambah gambar", uploadDoc: "Tambah dokumen", docSoon: "Muat naik dokumen akan datang tidak lama lagi.",
      placeholder: "Terangkan masalah atau tanya soalan",
      dictate: "Imlak suara", voice: "Perbualan suara", send: "Hantar", remove: "Buang",
      demoNote: "Demo untuk AWS CendekiAwan 2026. Laporan tidak dihantar kepada agensi sebenar. Jangan kongsi maklumat IC, bank atau kata laluan anda.",
      listening: "Mendengar…", speaking: "Bercakap…", thinking: "Berfikir…", end: "Tamat",
      reportsTitle: "Laporan saya",
      reportsSub: "Jejaki perkembangan semua perkara yang anda laporkan. Anda tidak perlu membuat susulan.",
      noReports: "Belum ada laporan.",
      noReportsSub: "Apabila anda menghantar laporan dalam sembang, anda akan menerima nombor rujukan (TH-...) dan boleh menjejaki perkembangannya di sini. Tiada akaun diperlukan.",
      searchTitle: "Cari", close: "Tutup", all: "Semua", chats: "Sembang", pages: "Halaman", actions: "Tindakan",
      move: "Gerak", open: "Buka", noResults: "Tiada hasil", newReport: "Laporan baharu", closeSearch: "Tutup carian",
      wait: "Sila tunggu, saya masih memproses mesej anda.",
      think: "Berfikir",
      phrases: ["Membaca mesej anda", "Menyemak agensi yang bertanggungjawab", "Menentukan soalan seterusnya"],
      error: "Maaf, saya tidak dapat menghubungi pembantu sekarang.", retry: "Cuba lagi",
      listenOpen: "Saya sedang mendengar. Ceritakan masalah anda.",
      noSpeech: "Input suara tidak disokong dalam pelayar ini. Cuba Chrome atau Edge.",
      noVoice: "Perbualan suara tidak disokong dalam pelayar ini. Cuba Chrome atau Edge.",
      dictErr: "Ralat imlak: ", micBlocked: "Kebenaran mikrofon disekat.",
      agencyTitle: "Siapa yang uruskan?",
      agencyIntro: "Beritahu TownhallGPT apa yang bermasalah dan di mana. Ia akan menentukan pihak yang bertanggungjawab: agensi persekutuan, badan negeri, pihak berkuasa tempatan atau syarikat utiliti, di mana-mana sahaja di Malaysia.",
      examples: "Contoh",
      ex: [
        ["Lubang di jalan bandar", "Pihak berkuasa tempatan anda (contohnya MBPJ di Petaling Jaya, DBKL di Kuala Lumpur)"],
        ["Lubang di jalan persekutuan", "JKR (Jabatan Kerja Raya)"],
        ["Tiada bekalan air", "Pengendali air negeri anda"],
        ["Sampah tidak dikutip", "SWCorp atau pihak berkuasa tempatan anda, bergantung pada negeri"],
        ["Gangguan bekalan elektrik", "TNB, SESB atau Sarawak Energy"],
        ["Harga terlalu tinggi", "KPDN"]
      ],
      demoShort: "Demo. Bukan perkhidmatan rasmi kerajaan.",
      endVoice: "Tamatkan mod suara", recentReports: "Laporan Terkini", viewAll: "Lihat semua", noReportsMini: "Belum ada laporan",
      guideEnter: "Tekan Enter untuk serlahkan di skrin",
      guideReports: "Ini laporan terkini anda.",
      guideFound: "Padanan untuk “{q}”: {n}. Klik yang diserlahkan untuk membukanya.",
      guideMore: "Ada padanan yang lebih lama. Klik “{all}” untuk melihatnya.",
      guideNone: "Tiada padanan untuk “{q}”. Cuba kata kunci, nama atau tarikh seperti “7 Dis”.",
      guideAsk: "Apa yang anda cari? Cuba “cari lubang” atau “cari 7 Dis”.", searchHint: "Cari sembang dan halaman anda", searchTip: "Petua: taip \"cari\" diikuti perkataan untuk mencari di sini.",
      sug: [
        "Ada lubang besar di Jalan SS2/24 berhampiran pasar pagi SS2 di PJ",
        "Bila lori sampah datang ke Taman Tun Dr Ismail?",
        "Tiada air di rumah saya di Bayan Lepas sejak pukul 6 pagi",
        "Lampu jalan rosak di Jalan Tun Razak sejak seminggu",
        "Kedai ni jual minyak masak lebih mahal dari harga kawalan"
      ]
    },
    zh: {
      title: "TownhallGPT",
      new: "新建", search: "搜索", reports: "我的报告", agency: "该由谁处理？",
      recents: "最近的对话", language: "语言", auto: "自动检测",
      openSidebar: "打开侧边栏", collapseSidebar: "收起侧边栏", expandSidebar: "展开侧边栏",
      hero: "告诉我你遇到的问题！",
      heroSub: "请用你自己的话描述，可使用 English、Bahasa Melayu、中文或 தமிழ்。我会找出负责的单位，提交报告，并随时通知你进展。",
      add: "添加", upload: "添加照片", uploadDoc: "添加文件", docSoon: "文件上传功能即将推出。",
      placeholder: "描述问题或提出疑问",
      dictate: "语音输入", voice: "语音对话", send: "发送", remove: "移除",
      demoNote: "AWS CendekiAwan 2026 演示版本。报告不会发送给真正的机构。请勿透露你的身份证、银行或密码信息。",
      listening: "正在聆听…", speaking: "正在讲话…", thinking: "正在思考…", end: "结束",
      reportsTitle: "我的报告",
      reportsSub: "追踪你提交的所有报告的进展，无需自己跟进。",
      noReports: "还没有报告。",
      noReportsSub: "在聊天中提交报告后，你会获得一个参考编号（TH-...），并可在此查看进展。无需注册账户。",
      searchTitle: "搜索", close: "关闭", all: "全部", chats: "对话", pages: "页面", actions: "操作",
      move: "移动", open: "打开", noResults: "没有结果", newReport: "新报告", closeSearch: "关闭搜索",
      wait: "请稍候，我还在处理你的消息。",
      think: "正在思考",
      phrases: ["正在阅读你的消息", "正在查找负责的机构", "正在想下一个要问的问题"],
      error: "抱歉，暂时无法连接到助手。", retry: "重试",
      listenOpen: "我在听。请告诉我你遇到的问题。",
      noSpeech: "此浏览器不支持语音输入。请使用 Chrome 或 Edge。",
      noVoice: "此浏览器不支持语音对话。请使用 Chrome 或 Edge。",
      dictErr: "语音输入错误：", micBlocked: "麦克风权限已被阻止。",
      agencyTitle: "该由谁处理？",
      agencyIntro: "告诉 TownhallGPT 出了什么问题以及在哪里。它会判断由哪个单位负责：联邦机构、州政府单位、地方议会或公用事业公司，马来西亚各地皆适用。",
      examples: "示例",
      ex: [
        ["市区道路出现坑洞", "你所在的地方议会（例如八打灵再也的 MBPJ、吉隆坡的 DBKL）"],
        ["联邦道路出现坑洞", "JKR（公共工程局）"],
        ["没有水供", "你所在州的水务机构"],
        ["垃圾无人收集", "SWCorp 或你的地方议会，视所在州而定"],
        ["停电", "TNB、SESB 或 Sarawak Energy"],
        ["价格过高", "KPDN"]
      ],
      demoShort: "演示版本，并非政府官方服务。",
      endVoice: "结束语音模式", recentReports: "最近的报告", viewAll: "查看全部", noReportsMini: "还没有报告",
      guideEnter: "按 Enter 在屏幕上高亮显示",
      guideReports: "这些是你最近的报告。",
      guideFound: "“{q}”的匹配结果：{n}。点击高亮的项目即可打开。",
      guideMore: "有些结果较早。点击“{all}”查看。",
      guideNone: "没有与“{q}”匹配的内容。试试关键词、名称或日期，例如“12月7日”。",
      guideAsk: "你想找什么？试试“搜索 坑洞”或“搜索 12月7日”。", searchHint: "搜索你的对话和页面", searchTip: "提示：输入“搜索”加关键词即可在此搜索。",
      sug: [
        "八打灵再也 SS2 早市附近的 Jalan SS2/24 有一个很大的坑洞",
        "垃圾车什么时候会来 Taman Tun Dr Ismail？",
        "我在 Bayan Lepas 的家从早上 6 点起就没有水",
        "Jalan Tun Razak 的路灯已经坏了一个星期",
        "这家店的食用油售价高于管制价格"
      ]
    },
    ta: {
      title: "TownhallGPT",
      new: "புதியது", search: "தேடு", reports: "என் புகார்கள்", agency: "இதை யார் கையாள்வார்?",
      recents: "சமீபத்திய அரட்டைகள்", language: "மொழி", auto: "தானாகக் கண்டறி",
      openSidebar: "பக்கப்பட்டியைத் திற", collapseSidebar: "பக்கப்பட்டியைச் சுருக்கு", expandSidebar: "பக்கப்பட்டியை விரி",
      hero: "உங்கள் பிரச்சினையைச் சொல்லுங்கள்!",
      heroSub: "உங்கள் சொந்த வார்த்தைகளில் விவரியுங்கள்: English, Bahasa Melayu, 中文 அல்லது தமிழ். யார் பொறுப்பு என்பதைக் கண்டறிந்து, புகாரைப் பதிவு செய்து, முன்னேற்றத்தைத் தெரிவிப்பேன்.",
      add: "சேர்", upload: "படங்களைச் சேர்", uploadDoc: "ஆவணங்களைச் சேர்", docSoon: "ஆவணப் பதிவேற்றம் விரைவில் வருகிறது.",
      placeholder: "பிரச்சினையை விவரிக்கவும் அல்லது கேள்வி கேளுங்கள்",
      dictate: "குரல் மூலம் தட்டச்சு", voice: "குரல் உரையாடல்", send: "அனுப்பு", remove: "நீக்கு",
      demoNote: "AWS CendekiAwan 2026-க்கான டெமோ. புகார்கள் உண்மையான அமைப்புகளுக்கு அனுப்பப்படுவதில்லை. உங்கள் அடையாள அட்டை, வங்கி அல்லது கடவுச்சொல் விவரங்களை ஒருபோதும் பகிர வேண்டாம்.",
      listening: "கேட்கிறேன்…", speaking: "பேசுகிறேன்…", thinking: "யோசிக்கிறேன்…", end: "முடி",
      reportsTitle: "என் புகார்கள்",
      reportsSub: "நீங்கள் அளித்த அனைத்துப் புகார்களின் முன்னேற்றத்தையும் கண்காணியுங்கள். நீங்கள் தொடர்ந்து விசாரிக்கத் தேவையில்லை.",
      noReports: "இன்னும் புகார்கள் இல்லை.",
      noReportsSub: "அரட்டையில் புகாரைச் சமர்ப்பித்தால் குறிப்பு எண் (TH-...) கிடைக்கும். அதன் முன்னேற்றத்தை இங்கே பார்க்கலாம். கணக்கு தேவையில்லை.",
      searchTitle: "தேடு", close: "மூடு", all: "அனைத்தும்", chats: "அரட்டைகள்", pages: "பக்கங்கள்", actions: "செயல்கள்",
      move: "நகர்த்து", open: "திற", noResults: "முடிவுகள் இல்லை", newReport: "புதிய புகார்", closeSearch: "தேடலை மூடு",
      wait: "சற்றுப் பொறுங்கள், உங்கள் செய்தியை இன்னும் செயலாக்குகிறேன்.",
      think: "யோசிக்கிறேன்",
      phrases: ["உங்கள் செய்தியைப் படிக்கிறேன்", "எந்த அமைப்பு பொறுப்பு என்று சரிபார்க்கிறேன்", "அடுத்து என்ன கேட்பது என்று யோசிக்கிறேன்"],
      error: "மன்னிக்கவும், இப்போது உதவியாளரை அணுக முடியவில்லை.", retry: "மீண்டும் முயல்",
      listenOpen: "நான் கேட்கிறேன். உங்கள் பிரச்சினையைச் சொல்லுங்கள்.",
      noSpeech: "இந்த உலாவியில் குரல் உள்ளீடு ஆதரிக்கப்படவில்லை. Chrome அல்லது Edge பயன்படுத்தவும்.",
      noVoice: "இந்த உலாவியில் குரல் உரையாடல் ஆதரிக்கப்படவில்லை. Chrome அல்லது Edge பயன்படுத்தவும்.",
      dictErr: "குரல் தட்டச்சுப் பிழை: ", micBlocked: "மைக்ரோஃபோன் அனுமதி தடுக்கப்பட்டுள்ளது.",
      agencyTitle: "இதை யார் கையாள்வார்?",
      agencyIntro: "என்ன பிரச்சினை, எங்கே என்பதை TownhallGPT-இடம் சொல்லுங்கள். மலேசியாவில் எங்கிருந்தாலும், எந்த அமைப்பு பொறுப்பு என்பதை அது கண்டறியும்: கூட்டரசு நிறுவனம், மாநில அமைப்பு, உள்ளூராட்சி மன்றம் அல்லது பயன்பாட்டு நிறுவனம்.",
      examples: "எடுத்துக்காட்டுகள்",
      ex: [
        ["நகரச் சாலையில் பள்ளம்", "உங்கள் உள்ளூராட்சி மன்றம் (எ.கா. பெட்டாலிங் ஜெயாவில் MBPJ, கோலாலம்பூரில் DBKL)"],
        ["கூட்டரசுச் சாலையில் பள்ளம்", "JKR (பொதுப்பணித் துறை)"],
        ["தண்ணீர் விநியோகம் இல்லை", "உங்கள் மாநில நீர் விநியோக நிறுவனம்"],
        ["அள்ளப்படாத குப்பை", "மாநிலத்தைப் பொறுத்து SWCorp அல்லது உங்கள் உள்ளூராட்சி மன்றம்"],
        ["மின்தடை", "TNB, SESB அல்லது Sarawak Energy"],
        ["அதிக விலை", "KPDN"]
      ],
      demoShort: "இது டெமோ மட்டுமே. அதிகாரப்பூர்வ அரசு சேவை அல்ல.",
      endVoice: "குரல் பயன்முறையை முடி", recentReports: "சமீபத்திய புகார்கள்", viewAll: "அனைத்தையும் காண்க", noReportsMini: "இன்னும் புகார்கள் இல்லை",
      guideEnter: "திரையில் ஒளிரச் செய்ய Enter அழுத்தவும்",
      guideReports: "இவை உங்கள் சமீபத்திய புகார்கள்.",
      guideFound: "“{q}” க்கான முடிவுகள்: {n}. திறக்க ஒளிரும் உருப்படியைத் தட்டவும்.",
      guideMore: "சில முடிவுகள் பழையவை. அவற்றைப் பார்க்க “{all}” என்பதைத் தட்டவும்.",
      guideNone: "“{q}” க்குப் பொருத்தமானவை இல்லை. முக்கிய சொல், பெயர் அல்லது “டிச. 7” போன்ற தேதியை முயலவும்.",
      guideAsk: "எதைத் தேட வேண்டும்? “தேடு பள்ளம்” அல்லது “தேடு டிச. 7” என்று முயலவும்.", searchHint: "உங்கள் அரட்டைகளையும் பக்கங்களையும் தேடுங்கள்", searchTip: "குறிப்பு: இங்கே தேட \"தேடு\" என்று தட்டச்சு செய்து ஒரு சொல்லைச் சேர்க்கவும்.",
      sug: [
        "பெட்டாலிங் ஜெயா SS2 காலைச் சந்தைக்கு அருகில் Jalan SS2/24-இல் பெரிய பள்ளம் உள்ளது",
        "Taman Tun Dr Ismail-க்குக் குப்பை லாரி எப்போது வரும்?",
        "Bayan Lepas-இல் உள்ள என் வீட்டில் காலை 6 மணி முதல் தண்ணீர் இல்லை",
        "Jalan Tun Razak-இல் தெருவிளக்கு ஒரு வாரமாகப் பழுதாகி உள்ளது",
        "இந்தக் கடை சமையல் எண்ணெயைக் கட்டுப்பாட்டு விலையை விட அதிகமாக விற்கிறது"
      ]
    }
  };

  const LANG_ATTR = { auto: "en", en: "en", ms: "ms", zh: "zh-Hans", ta: "ta" };
  let cur = "en";
  const code = (l) => (T[l] ? l : "en");

  function t(key) { return (T[cur] && T[cur][key] !== undefined ? T[cur][key] : T.en[key]); }

  // Apply to everything declared in the HTML via data-i18n (text), data-i18n-ph (placeholder),
  // data-i18n-label (aria-label and title).
  function apply(lang) {
    cur = code(lang === "auto" ? "en" : lang);
    document.documentElement.lang = LANG_ATTR[lang] || "en";
    document.title = t("title");
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); el.setAttribute("aria-label", t(el.dataset.i18nPh)); });
    document.querySelectorAll("[data-i18n-label]").forEach((el) => {
      const v = t(el.dataset.i18nLabel);
      el.setAttribute("aria-label", v);
      if (el.hasAttribute("title")) el.title = v;
    });
    // Text nodes after an icon (e.g. the upload menu item)
    document.querySelectorAll("[data-i18n-node]").forEach((el) => {
      const n = Array.from(el.childNodes).find((x) => x.nodeType === 3 && x.nodeValue.trim());
      if (n) n.nodeValue = " " + t(el.dataset.i18nNode) + " ";
    });
  }

  window.THI18n = { t, apply, current: () => cur, T };
})();
