// Mock garbage truck schedule. Fictional times and areas, for demo only.
// days: 0 = Sunday ... 6 = Saturday. recycling: single weekly day.
window.DB.garbage = {
  operator: "Sarawak Waste Services (sample data)",
  areas: [
    { division: "kuching",   name: "Matang",        aliases: ["matang", "jalan matang"],       days: [1, 4],    from: "6:00 am", to: "10:00 am", recycling: 6 },
    { division: "kuching",   name: "Petra Jaya",    aliases: ["petra jaya"],                   days: [2, 5],    from: "6:30 am", to: "10:30 am", recycling: 6 },
    { division: "kuching",   name: "Padawan",       aliases: ["padawan"],                      days: [3, 6],    from: "7:00 am", to: "11:00 am", recycling: 0 },
    { division: "samarahan", name: "Kota Samarahan", aliases: ["kota samarahan"],              days: [1, 4],    from: "6:00 am", to: "10:00 am", recycling: 6 },
    { division: "samarahan", name: "Asajaya",       aliases: ["asajaya"],                      days: [2, 5],    from: "7:00 am", to: "11:00 am", recycling: 6 },
    { division: "sri-aman",  name: "Sri Aman Town", aliases: ["sri aman town"],                days: [1, 4],    from: "6:30 am", to: "10:30 am", recycling: 6 },
    { division: "sri-aman",  name: "Lubok Antu",    aliases: ["lubok antu"],                   days: [3, 6],    from: "7:00 am", to: "11:00 am", recycling: 0 },
    { division: "sibu",      name: "Sibu Town",     aliases: ["sibu town"],                    days: [1, 3, 5], from: "6:00 am", to: "10:00 am", recycling: 6 },
    { division: "sibu",      name: "Selangau",      aliases: ["selangau"],                     days: [2, 5],    from: "7:00 am", to: "11:00 am", recycling: 6 },
    { division: "bintulu",   name: "Bintulu Town",  aliases: ["bintulu town"],                 days: [1, 4],    from: "6:00 am", to: "10:00 am", recycling: 6 },
    { division: "bintulu",   name: "Tatau",         aliases: ["tatau"],                        days: [2, 5],    from: "7:00 am", to: "11:00 am", recycling: 0 },
    { division: "miri",      name: "Miri City",     aliases: ["miri city", "taman tunku"],     days: [1, 3, 5], from: "6:00 am", to: "10:00 am", recycling: 6 },
    { division: "miri",      name: "Marudi",        aliases: ["marudi"],                       days: [2, 5],    from: "7:00 am", to: "11:00 am", recycling: 6 },
    { division: "limbang",   name: "Limbang Town",  aliases: ["limbang town"],                 days: [1, 4],    from: "6:30 am", to: "10:30 am", recycling: 6 },
    { division: "limbang",   name: "Lawas",         aliases: ["lawas"],                        days: [2, 5],    from: "7:00 am", to: "11:00 am", recycling: 0 }
  ]
};
