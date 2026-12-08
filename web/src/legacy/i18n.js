// UI translations: English, Bahasa Melayu, Chinese (Simplified), Tamil.
// "auto" shows the interface in English; the assistant itself replies in the user's language.
(() => {
  const T = {
    en: {
      title: "TownHallGPT",
      new: "New chat", delChat: "Delete chat", delTitle: "Delete chat?", delBody: "This will permanently delete “{t}” from this browser. You can’t undo this.", del: "Delete", cancel: "Cancel", search: "Search", reports: "My reports", agency: "Who handles this?",
      recents: "Previous Chats", language: "Language", auto: "Auto-detect", theme: "Theme", themeSystem: "System", themeLight: "Light", themeDark: "Dark",
      openSidebar: "Open sidebar", collapseSidebar: "Collapse sidebar", expandSidebar: "Expand sidebar",
      heroes: ["How may I be of assistance?", "What are your enquiries today?", "How may I help you?", "How may I assist you today?", "What’s on your mind today?"],
      add: "Add", upload: "Add files", uploadSub: "Photos now, documents soon", docSoon: "Document upload is coming soon.",
      placeholder: "Describe the problem or ask a question",
      dictate: "Dictate", voice: "Voice conversation", send: "Send", remove: "Remove",
      demoNote: "Demo for AWS CendekiAwan 2026. Reports are not sent to real agencies. Never share your IC, bank or password details.",
      stopDictate: "Stop dictation", tapToSpeak: "Tap to speak", paused: "Paused. Tap the mic to speak", noTts: "This browser has no speech voices, so replies are shown as text only. Try Chrome or Edge.", listening: "Listening…", speaking: "Speaking…", thinking: "Thinking…", end: "End",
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
      agencyIntro: "Tell TownHallGPT what's wrong and where. It works out which body is responsible: a federal agency, a state body, your local council or a utility, anywhere in Malaysia.",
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
      tourReplay: "Show me around", tourNext: "Next", tourBack: "Back", tourSkip: "Skip", tourDone: "Get started", tourStep: "{n} of {total}",
      tour1T: "Welcome to TownHallGPT", tour1B: "Raise a complaint, enquiry or application, and I find the right agency for it. Pick your language. This is a demo, so never share your IC, bank or password details.",
      tour2T: "Just describe it", tour2B: "Tell me what's wrong and where, in English, BM, 中文 or தமிழ். I ask a few follow-up questions and route it to the right agency.",
      tour3T: "Add photos", tour3B: "Attach photos of the problem, such as a pothole or a blocked drain. They go with your report.",
      tour4T: "Speak instead of typing", tour4B: "The mic turns your speech into text. The wave starts a spoken conversation: talk, and I answer out loud.",
      tour5T: "Change language", tour5B: "Switch the interface language here at any time. I always reply in the language you write in.",
      tour6T: "Track your reports", tour6B: "Every report gets a TH- reference number. Follow its progress here. No account needed.",
      tour7T: "Try it now", tour7B: "Start with one of these examples, or type your own. You can replay this tour with the ? button.",
    },
    ms: {
      title: "TownHallGPT",
      new: "Sembang baharu", delChat: "Padam sembang", delTitle: "Padam sembang?", delBody: "Sembang “{t}” akan dipadam terus daripada pelayar ini. Tindakan ini tidak boleh dibatalkan.", del: "Padam", cancel: "Batal", search: "Cari", reports: "Laporan saya", agency: "Siapa yang uruskan?",
      recents: "Sembang Sebelumnya", language: "Bahasa", auto: "Kesan automatik", theme: "Tema", themeSystem: "Ikut sistem", themeLight: "Cerah", themeDark: "Gelap",
      openSidebar: "Buka bar sisi", collapseSidebar: "Tutup bar sisi", expandSidebar: "Kembangkan bar sisi",
      heroes: ["Bagaimana saya boleh membantu?", "Apakah pertanyaan anda hari ini?", "Bagaimana saya boleh bantu anda?", "Apa yang boleh saya bantu hari ini?", "Apa yang ada di fikiran anda hari ini?"],
      add: "Tambah", upload: "Tambah fail", uploadSub: "Gambar kini, dokumen tidak lama lagi", docSoon: "Muat naik dokumen akan datang tidak lama lagi.",
      placeholder: "Terangkan masalah atau tanya soalan",
      dictate: "Imlak suara", voice: "Perbualan suara", send: "Hantar", remove: "Buang",
      demoNote: "Demo untuk AWS CendekiAwan 2026. Laporan tidak dihantar kepada agensi sebenar. Jangan kongsi maklumat IC, bank atau kata laluan anda.",
      stopDictate: "Henti imlak", tapToSpeak: "Ketik untuk bercakap", paused: "Dijeda. Ketik mikrofon untuk bercakap", noTts: "Pelayar ini tiada suara pertuturan, jadi jawapan hanya dipaparkan sebagai teks. Cuba Chrome atau Edge.", listening: "Mendengar…", speaking: "Bercakap…", thinking: "Berfikir…", end: "Tamat",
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
      agencyIntro: "Beritahu TownHallGPT apa yang bermasalah dan di mana. Ia akan menentukan pihak yang bertanggungjawab: agensi persekutuan, badan negeri, pihak berkuasa tempatan atau syarikat utiliti, di mana-mana sahaja di Malaysia.",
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
      tourReplay: "Tunjukkan cara guna", tourNext: "Seterusnya", tourBack: "Kembali", tourSkip: "Langkau", tourDone: "Mula", tourStep: "{n} daripada {total}",
      tour1T: "Selamat datang ke TownHallGPT", tour1B: "Buat aduan, pertanyaan atau permohonan, dan saya cari agensi yang betul. Pilih bahasa anda. Ini demo, jadi jangan kongsi butiran IC, bank atau kata laluan.",
      tour2T: "Terangkan sahaja", tour2B: "Beritahu apa masalahnya dan di mana, dalam English, BM, 中文 atau தமிழ். Saya tanya beberapa soalan dan hantar kepada agensi yang betul.",
      tour3T: "Tambah gambar", tour3B: "Lampirkan gambar masalah, seperti lubang jalan atau longkang tersumbat. Gambar dihantar bersama laporan anda.",
      tour4T: "Cakap, tak perlu taip", tour4B: "Mikrofon menukar suara anda kepada teks. Butang gelombang memulakan perbualan suara: anda bercakap, saya jawab dengan suara.",
      tour5T: "Tukar bahasa", tour5B: "Tukar bahasa antara muka di sini bila-bila masa. Saya sentiasa membalas dalam bahasa yang anda tulis.",
      tour6T: "Jejak laporan anda", tour6B: "Setiap laporan mendapat nombor rujukan TH-. Ikuti perkembangannya di sini. Tiada akaun diperlukan.",
      tour7T: "Cuba sekarang", tour7B: "Mula dengan salah satu contoh ini, atau taip sendiri. Butang ? memainkan semula panduan ini.",
    },
    zh: {
      title: "TownHallGPT",
      new: "新对话", delChat: "删除对话", delTitle: "删除对话？", delBody: "将从此浏览器永久删除“{t}”。此操作无法撤销。", del: "删除", cancel: "取消", search: "搜索", reports: "我的报告", agency: "该由谁处理？",
      recents: "之前的对话", language: "语言", auto: "自动检测", theme: "主题", themeSystem: "跟随系统", themeLight: "浅色", themeDark: "深色",
      openSidebar: "打开侧边栏", collapseSidebar: "收起侧边栏", expandSidebar: "展开侧边栏",
      heroes: ["有什么可以为你效劳的吗？", "今天想咨询些什么？", "我能帮你什么？", "今天我能为你提供什么帮助？", "今天有什么想说的吗？"],
      add: "添加", upload: "添加文件", uploadSub: "现可上传照片，文件即将推出", docSoon: "文件上传功能即将推出。",
      placeholder: "描述问题或提出疑问",
      dictate: "语音输入", voice: "语音对话", send: "发送", remove: "移除",
      demoNote: "AWS CendekiAwan 2026 演示版本。报告不会发送给真正的机构。请勿透露你的身份证、银行或密码信息。",
      stopDictate: "停止语音输入", tapToSpeak: "点按说话", paused: "已暂停。点按麦克风说话", noTts: "此浏览器没有语音朗读声音，回复只会以文字显示。请改用 Chrome 或 Edge。", listening: "正在聆听…", speaking: "正在讲话…", thinking: "正在思考…", end: "结束",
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
      agencyIntro: "告诉 TownHallGPT 出了什么问题以及在哪里。它会判断由哪个单位负责：联邦机构、州政府单位、地方议会或公用事业公司，马来西亚各地皆适用。",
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
      tourReplay: "使用导览", tourNext: "下一步", tourBack: "上一步", tourSkip: "跳过", tourDone: "开始使用", tourStep: "第 {n} / {total} 步",
      tour1T: "欢迎使用 TownHallGPT", tour1B: "提出投诉、咨询或申请，我会帮你找到负责的机构。请选择语言。这是演示版本，请勿提供身份证、银行或密码资料。",
      tour2T: "直接描述问题", tour2B: "用英文、马来文、中文或淡米尔文告诉我问题和地点。我会问几个问题，然后转交给负责的机构。",
      tour3T: "添加照片", tour3B: "附上问题的照片，例如路面坑洞或堵塞的沟渠。照片会随报告一起提交。",
      tour4T: "用说的也可以", tour4B: "麦克风把你的语音转成文字。波形按钮开启语音对话：你说话，我用语音回答。",
      tour5T: "切换语言", tour5B: "随时在这里切换界面语言。我总是用你书写的语言回复。",
      tour6T: "追踪你的报告", tour6B: "每份报告都有 TH- 参考编号，可在这里查看进度，无需注册账户。",
      tour7T: "现在试试", tour7B: "从这些例子开始，或输入你自己的问题。点击 ? 按钮可重看此导览。",
    },
    ta: {
      title: "TownHallGPT",
      new: "புதிய அரட்டை", delChat: "அரட்டையை நீக்கு", delTitle: "அரட்டையை நீக்கவா?", delBody: "“{t}” இந்த உலாவியிலிருந்து நிரந்தரமாக நீக்கப்படும். இதைத் திரும்பப் பெற முடியாது.", del: "நீக்கு", cancel: "ரத்து", search: "தேடு", reports: "என் புகார்கள்", agency: "இதை யார் கையாள்வார்?",
      recents: "முந்தைய அரட்டைகள்", language: "மொழி", auto: "தானாகக் கண்டறி", theme: "தீம்", themeSystem: "கணினி அமைப்பு", themeLight: "வெளிர்", themeDark: "இருண்ட",
      openSidebar: "பக்கப்பட்டியைத் திற", collapseSidebar: "பக்கப்பட்டியைச் சுருக்கு", expandSidebar: "பக்கப்பட்டியை விரி",
      heroes: ["நான் உங்களுக்கு எவ்வாறு உதவலாம்?", "இன்று உங்கள் கேள்விகள் என்ன?", "நான் உங்களுக்கு எப்படி உதவ முடியும்?", "இன்று உங்களுக்கு என்ன உதவி வேண்டும்?", "இன்று உங்கள் மனதில் என்ன இருக்கிறது?"],
      add: "சேர்", upload: "கோப்புகளைச் சேர்", uploadSub: "இப்போது படங்கள், ஆவணங்கள் விரைவில்", docSoon: "ஆவணப் பதிவேற்றம் விரைவில் வருகிறது.",
      placeholder: "பிரச்சினையை விவரிக்கவும் அல்லது கேள்வி கேளுங்கள்",
      dictate: "குரல் மூலம் தட்டச்சு", voice: "குரல் உரையாடல்", send: "அனுப்பு", remove: "நீக்கு",
      demoNote: "AWS CendekiAwan 2026-க்கான டெமோ. புகார்கள் உண்மையான அமைப்புகளுக்கு அனுப்பப்படுவதில்லை. உங்கள் அடையாள அட்டை, வங்கி அல்லது கடவுச்சொல் விவரங்களை ஒருபோதும் பகிர வேண்டாம்.",
      stopDictate: "குரல் தட்டச்சை நிறுத்து", tapToSpeak: "பேச தட்டவும்", paused: "இடைநிறுத்தப்பட்டது. பேச மைக்கைத் தட்டவும்", noTts: "இந்த உலாவியில் பேச்சுக் குரல்கள் இல்லை, எனவே பதில்கள் உரையாக மட்டுமே காட்டப்படும். Chrome அல்லது Edge-ஐ முயற்சிக்கவும்.", listening: "கேட்கிறேன்…", speaking: "பேசுகிறேன்…", thinking: "யோசிக்கிறேன்…", end: "முடி",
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
      agencyIntro: "என்ன பிரச்சினை, எங்கே என்பதை TownHallGPT-இடம் சொல்லுங்கள். மலேசியாவில் எங்கிருந்தாலும், எந்த அமைப்பு பொறுப்பு என்பதை அது கண்டறியும்: கூட்டரசு நிறுவனம், மாநில அமைப்பு, உள்ளூராட்சி மன்றம் அல்லது பயன்பாட்டு நிறுவனம்.",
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
      tourReplay: "எப்படிப் பயன்படுத்துவது", tourNext: "அடுத்து", tourBack: "பின்செல்", tourSkip: "தவிர்", tourDone: "தொடங்கு", tourStep: "{total} இல் {n}",
      tour1T: "TownHallGPT க்கு வரவேற்கிறோம்", tour1B: "புகார், விசாரணை அல்லது விண்ணப்பத்தைத் தெரிவியுங்கள்; சரியான அமைப்பை நான் கண்டுபிடிக்கிறேன். மொழியைத் தேர்ந்தெடுக்கவும். இது டெமோ; IC, வங்கி அல்லது கடவுச்சொல் விவரங்களைப் பகிர வேண்டாம்.",
      tour2T: "விவரித்தால் போதும்", tour2B: "என்ன பிரச்சினை, எங்கே என்று English, BM, 中文 அல்லது தமிழில் சொல்லுங்கள். சில கேள்விகள் கேட்டு சரியான அமைப்புக்கு அனுப்புகிறேன்.",
      tour3T: "படங்களைச் சேர்க்கவும்", tour3B: "சாலைப் பள்ளம், அடைபட்ட வடிகால் போன்ற பிரச்சினையின் படங்களை இணைக்கவும். அவை உங்கள் புகாருடன் செல்லும்.",
      tour4T: "தட்டச்சு வேண்டாம், பேசுங்கள்", tour4B: "மைக் உங்கள் பேச்சை உரையாக மாற்றும். அலை பொத்தான் குரல் உரையாடலைத் தொடங்கும்: நீங்கள் பேசுங்கள், நான் குரலில் பதிலளிப்பேன்.",
      tour5T: "மொழியை மாற்றுங்கள்", tour5B: "இடைமுக மொழியை எப்போது வேண்டுமானாலும் இங்கே மாற்றலாம். நீங்கள் எழுதும் மொழியிலேயே நான் பதிலளிப்பேன்.",
      tour6T: "புகார்களைக் கண்காணியுங்கள்", tour6B: "ஒவ்வொரு புகாருக்கும் TH- குறிப்பு எண் கிடைக்கும். அதன் முன்னேற்றத்தை இங்கே காணலாம். கணக்கு தேவையில்லை.",
      tour7T: "இப்போதே முயலுங்கள்", tour7B: "இந்த எடுத்துக்காட்டுகளில் ஒன்றில் தொடங்குங்கள், அல்லது நீங்களே தட்டச்சு செய்யுங்கள். ? பொத்தான் இந்த வழிகாட்டியை மீண்டும் காட்டும்.",
    }
  };

  const LANG_ATTR = { auto: "en", en: "en", ms: "ms", zh: "zh-Hans", ta: "ta" };
  let cur = "en";
  const code = (l) => (T[l] ? l : "en");

  // The home greeting is picked at random once per page load; the same index is used in every
  // language, so switching language keeps the same line.
  const heroPick = Math.floor(Math.random() * T.en.heroes.length);

  function t(key) {
    if (key === "hero") { const h = (T[cur] && T[cur].heroes) || T.en.heroes; return h[heroPick % h.length]; }
    return (T[cur] && T[cur][key] !== undefined ? T[cur][key] : T.en[key]);
  }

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
