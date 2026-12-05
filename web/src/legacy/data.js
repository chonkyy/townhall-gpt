// Mock database: one organization (JKR Sarawak). Front-end only, all data is fictional.
window.DB = {
  organization: {
    name: "Jabatan Kerja Raya Sarawak",
    short: "JKR Sarawak",
    scope: "Roads, bridges and drainage on state and federal roads",
    hotline: "082-000 0000"
  },

  // Issue types and the unit that handles them
  categories: [
    { id: "pothole",  label: "Pothole / damaged road", unit: "Road Maintenance Unit",  slaDays: 7,
      keywords: ["pothole", "hole", "lubang", "crack", "retak", "damaged road", "road damage", "uneven", "sinkhole"] },
    { id: "drain",    label: "Blocked drain / flooding", unit: "Drainage Unit",         slaDays: 5,
      keywords: ["drain", "parit", "flood", "banjir", "clog", "blocked", "water on road"] },
    { id: "signage",  label: "Road sign / marking",     unit: "Road Safety Unit",       slaDays: 10,
      keywords: ["sign", "signboard", "marking", "line", "guardrail", "barrier", "faded"] },
    { id: "bridge",   label: "Bridge / structure",      unit: "Bridge & Structure Unit", slaDays: 3,
      keywords: ["bridge", "jambatan", "culvert", "retaining wall", "structure"] },
    { id: "landslide",label: "Landslide / fallen tree", unit: "Emergency Response Unit", slaDays: 1,
      keywords: ["landslide", "tanah runtuh", "fallen tree", "tree fell", "debris", "rockfall"] }
  ],

  // Divisions and the officer in charge of each (fictional)
  divisions: [
    { id: "kuching",   name: "Kuching",   aliases: ["kuching", "petra jaya", "padawan", "bau"],
      officer: { name: "Ir. Awang Hamdan",   title: "Division Engineer", phone: "082-100 0001", email: "kuching@jkr-demo.my" } },
    { id: "samarahan", name: "Samarahan", aliases: ["samarahan", "kota samarahan", "asajaya"],
      officer: { name: "Ir. Dayang Rosnah",  title: "Division Engineer", phone: "082-100 0002", email: "samarahan@jkr-demo.my" } },
    { id: "sri-aman",  name: "Sri Aman",  aliases: ["sri aman", "lubok antu"],
      officer: { name: "Ir. Jonathan Linggi", title: "Division Engineer", phone: "083-100 0003", email: "sriaman@jkr-demo.my" } },
    { id: "sibu",      name: "Sibu",      aliases: ["sibu", "selangau", "kanowit"],
      officer: { name: "Ir. Tiong Wei Ming", title: "Division Engineer", phone: "084-100 0004", email: "sibu@jkr-demo.my" } },
    { id: "bintulu",   name: "Bintulu",   aliases: ["bintulu", "tatau", "sebauh"],
      officer: { name: "Ir. Nur Aisyah",     title: "Division Engineer", phone: "086-100 0005", email: "bintulu@jkr-demo.my" } },
    { id: "miri",      name: "Miri",      aliases: ["miri", "marudi", "niah", "subis"],
      officer: { name: "Ir. Peter Ngau",     title: "Division Engineer", phone: "085-100 0006", email: "miri@jkr-demo.my" } },
    { id: "limbang",   name: "Limbang",   aliases: ["limbang", "lawas"],
      officer: { name: "Ir. Siti Hajar",     title: "Division Engineer", phone: "085-100 0007", email: "limbang@jkr-demo.my" } }
  ],

  // Reports already filed by the demo user
  seedReports: [
    { id: "JKR-240318", categoryId: "pothole", divisionId: "kuching", location: "Jalan Matang, Kuching",
      text: "Big pothole near the Matang roundabout, motorbikes swerving around it.",
      filed: "2 days ago", status: 4,
      updates: [
        "Report received and logged",
        "Assigned to Ir. Awang Hamdan (Road Maintenance Unit)",
        "Site inspection completed",
        "Repair crew dispatched",
        "Repair completed. Thank you for reporting."
      ] },
    { id: "JKR-240331", categoryId: "drain", divisionId: "miri", location: "Taman Tunku, Miri",
      text: "Drain in front of the shops is blocked and water pools on the road after rain.",
      filed: "Yesterday", status: 2,
      updates: [
        "Report received and logged",
        "Assigned to Ir. Peter Ngau (Drainage Unit)",
        "Site inspection scheduled for tomorrow morning"
      ] }
  ],

  // Status steps shown to the client
  statusSteps: ["Received", "Assigned", "Inspecting", "In progress", "Resolved"]
};
