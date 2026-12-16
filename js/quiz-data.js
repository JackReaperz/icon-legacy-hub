/**
 * Built-in LMS Quizzes (replaces external Google Forms so scores save to agent profiles).
 * Includes the 8-question Evolusi check plus per-product 3-question Scenario Micro-Quizzes.
 * Bilingual EN / BM support via getQuizzes(lang), getQuizById(id, lang), getQuizForProduct(slug, lang).
 * Zero em dashes allowed.
 */

const QUIZZES_BY_LANG = {
  en: [
    {
      id: "evolusi-knowledge-check",
      title: "i-Great Evo (Evolusi) Knowledge Check",
      moduleSlug: "product-academy",
      productSlug: "igreat-evo-evolusi",
      passMark: 80,
      isMicro: false,
      description: "Test your recall on Evolusi's annual limits, yearly deductible, The Great Journey pathway, and common client objections before quoting.",
      questions: [
        {
          id: "q1",
          prompt: "What are the Overall Annual Limit (OAL) options for i-Great Evo (i-Medi Evolusi)?",
          options: [
            "RM100,000 (Plan 150) and RM250,000 (Plan 200)",
            "RM1,500,000 (Plan 150) and RM2,000,000 (Plan 200)",
            "RM500,000 (Plan 150) and RM1,000,000 (Plan 200)",
            "Unlimited annual limit with RM300 Room & Board"
          ],
          correctIndex: 1,
          explanation: "Evolusi offers Plan 150 (RM150/day Room & Board, RM1.5M OAL) and Plan 200 (RM200/day Room & Board, RM2M OAL), with no overall lifetime limit stated in the training material."
        },
        {
          id: "q2",
          prompt: "How does the deductible apply under i-Medi Evolusi compared to MediShield?",
          options: [
            "Per disability, so a new illness starts a fresh deductible",
            "Per hospital admission, regardless of the year",
            "Per rider certificate year: once satisfied in that year, another eligible claim in the same year doesn't restart it",
            "Only on outpatient clinic visits"
          ],
          correctIndex: 2,
          explanation: "One of Evolusi's biggest differences from MediShield (which is per disability) is that Evolusi's deductible applies per rider certificate year."
        },
        {
          id: "q3",
          prompt: "What are the available deductible options under i-Medi Evolusi?",
          options: [
            "RM0 | RM500 | RM1,000",
            "RM500 | RM1,000 | RM2,000 | RM5,000",
            "RM500 | RM3,000 | RM20,000 (with retirement option)",
            "RM1,000 | RM5,000 | RM10,000"
          ],
          correctIndex: 2,
          explanation: "Evolusi offers RM500, RM3,000, and RM20,000 (with retirement option reducing to RM500 before age 60 next birthday for eligible entries at age 50 or younger)."
        },
        {
          id: "q4",
          prompt: "What is the correct care pathway under The Great Journey for a non-emergency illness?",
          options: [
            "Go straight to any private hospital A&E first",
            "Wait 48 hours at home, then call GETB for pre-approval",
            "Visit a Great Journey clinic -> get assessed/treated early -> hospital referral if medically necessary",
            "Visit a government clinic only"
          ],
          correctIndex: 2,
          explanation: "The Great Journey starts with a participating Great Journey clinic for assessment and early treatment, then referral to a participating hospital if medically needed."
        },
        {
          id: "q5",
          prompt: "If a client gets eligible selected outpatient treatment at a Great Journey clinic, what co-takaful applies?",
          options: [
            "0% co-takaful",
            "5% co-takaful, capped at RM500 per rider certificate year",
            "20% co-takaful, capped at RM20,000 per year",
            "Fixed RM100 fee per clinic visit"
          ],
          correctIndex: 1,
          explanation: "At a Great Journey clinic, 5% co-takaful applies (up to RM500 per rider certificate year). Outside The Great Journey, 20% co-takaful applies."
        },
        {
          id: "q6",
          prompt: "A client asks: 'What if I have a genuine heart attack or severe emergency and have no time to visit a clinic?' What should you explain?",
          options: [
            "They must still visit a Great Journey clinic first or the claim is void",
            "Go straight to a hospital immediately: for qualifying emergency treatment, deductible and co-takaful may be waived subject to the doctor's assessment",
            "They will always pay the extra 20% co-takaful penalty",
            "Only government hospitals are covered for emergencies"
          ],
          correctIndex: 1,
          explanation: "For genuine emergencies (e.g. heart attack, stroke, severe head trauma), the client goes straight to hospital, and deductible/co-takaful may be waived subject to assessment."
        },
        {
          id: "q7",
          prompt: "When is it WRONG to recommend the RM20,000 deductible option?",
          options: [
            "When the client is age 40 with strong cash reserves",
            "When the client only wants it to produce the cheapest monthly quotation but cannot comfortably afford RM20,000 at claim time",
            "When the client plans to retire at 60",
            "When the client understands how The Great Journey works"
          ],
          correctIndex: 1,
          explanation: "Never recommend RM20,000 just for a cheaper monthly quote. A cheap contribution doesn't fix an unaffordable claim-time deductible."
        },
        {
          id: "q8",
          prompt: "If non-emergency hospital admission does NOT follow The Great Journey pathway, what additional cost-sharing may apply?",
          options: [
            "Additional 20% co-takaful, capped at RM20,000 per rider certificate year (net of deductible)",
            "Full claim rejection",
            "RM500 flat penalty",
            "10% co-takaful with no cap"
          ],
          correctIndex: 0,
          explanation: "Non-emergency admissions outside The Great Journey pathway may incur an additional 20% co-takaful, capped at RM20,000 per rider certificate year, net of deductible."
        }
      ]
    },
    {
      id: "micro-medishield",
      title: "i-Great Evo (MediShield) Scenario Check",
      moduleSlug: "product-academy",
      productSlug: "igreat-evo-medishield",
      passMark: 67,
      isMicro: true,
      description: "Quick 3-question scenario check on 2026 Plan 150 limits, per-disability deductible, and MediShield vs Evolusi positioning.",
      questions: [
        {
          id: "ms1",
          prompt: "Under MediShield 2026 Plan 150, what happens when a hospital bill exceeds the RM100,000 Overall Medical Limit (OML)?",
          options: [
            "The client pays 100% of anything above RM100,000",
            "20% co-takaful applies beyond OML, with no overall lifetime limit (OML also grows 10% every 2 claim-free years up to RM300,000)",
            "Coverage automatically upgrades to RM2,000,000 with 0% co-takaful",
            "The certificate terminates after the first RM100,000 claim"
          ],
          correctIndex: 1,
          explanation: "MediShield 2026 Plan 150 provides RM150/day R&B and RM100,000 OML (growing 10% every 2 claim-free years up to RM300,000), with 20% co-takaful beyond OML and no overall lifetime limit."
        },
        {
          id: "ms2",
          prompt: "A client asks how MediShield's deductible (RM500, RM1,000, RM2,000, or RM5,000) works if they get admitted for two unrelated illnesses in the same year. What is true?",
          options: [
            "It only applies once per certificate year just like Evolusi",
            "It applies per disability, so a separate unrelated illness starts its own deductible",
            "It is waived on the second admission automatically",
            "It only applies to ICU stays"
          ],
          correctIndex: 1,
          explanation: "Unlike Evolusi and i-Medi Signature (per certificate year), MediShield's deductible applies per disability."
        },
        {
          id: "ms3",
          prompt: "A client refuses any mandatory clinic referral step before hospitalisation. How does MediShield handle hospital access?",
          options: [
            "They must always visit a Great Journey clinic first or pay a 20% penalty",
            "There is no mandatory Great Journey clinic pathway; it follows a traditional medical card structure",
            "Only government hospitals are allowed",
            "Clients must wait 7 days before any elective admission"
          ],
          correctIndex: 1,
          explanation: "MediShield has no mandatory Great Journey clinic pathway, making it suitable for clients who want traditional medical card flexibility."
        }
      ]
    },
    {
      id: "micro-imed-signature",
      title: "i-Great Evo (i-Medi Signature) Scenario Check",
      moduleSlug: "product-academy",
      productSlug: "igreat-evo-signature",
      passMark: 67,
      isMicro: true,
      description: "Quick 3-question scenario check on Plan 250/400 limits, hospital freedom, and The Great Journey deductible reward.",
      questions: [
        {
          id: "sig1",
          prompt: "What are the Room & Board and Overall Annual Limit options for i-Medi Signature?",
          options: [
            "Plan 150 (RM150/day, RM1.5M) and Plan 200 (RM200/day, RM2M)",
            "Plan 250 (RM250/day, RM2,000,000 OAL) and Plan 400 (RM400/day, RM3,000,000 OAL)",
            "Plan 300 (RM300/day, RM1,000,000 OAL) only",
            "Plan 500 (RM500/day, RM5,000,000 OAL)"
          ],
          correctIndex: 1,
          explanation: "i-Medi Signature offers Plan 250 (RM250/day R&B, RM2,000,000 OAL) and Plan 400 (RM400/day R&B, RM3,000,000 OAL), both with 20% no-claim R&B increases and no overall lifetime limit."
        },
        {
          id: "sig2",
          prompt: "A Plan 250 client with the standard RM1,000 deductible gets admitted to a Great Journey participating hospital. How does the deductible work?",
          options: [
            "It increases to RM3,000 because they went directly to a hospital",
            "TGJ is NOT mandatory for hospital freedom, and choosing a TGJ hospital rewards them with a lower deductible (RM500 instead of RM1,000)",
            "They incur an extra 20% co-takaful penalty",
            "It applies per disability instead of per certificate year"
          ],
          correctIndex: 1,
          explanation: "On i-Medi Signature, The Great Journey is not mandatory, and visiting a TGJ hospital rewards the client with a lower per-certificate-year deductible (RM500 / RM1,500 / RM15,000 vs standard RM1,000 / RM3,000 / RM20,000)."
        },
        {
          id: "sig3",
          prompt: "Which client profile is BEST suited for i-Medi Signature over Evolusi?",
          options: [
            "A fresh graduate on the tightest possible monthly budget",
            "A client who wants high annual limits (RM2M or RM3M), higher Room & Board, and full hospital freedom without a mandatory clinic gatekeeper",
            "Someone who only wants a RM100,000 CI lump sum with no medical card",
            "Someone seeking a GIO savings hybrid plan"
          ],
          correctIndex: 1,
          explanation: "Position i-Medi Signature for clients who value full private hospital freedom, higher R&B (RM250/RM400), and RM2M/RM3M annual limits."
        }
      ]
    },
    {
      id: "micro-yaqeen",
      title: "i-Great Yaqeen Scenario Check",
      moduleSlug: "product-academy",
      productSlug: "igreat-yaqeen",
      passMark: 67,
      isMicro: true,
      description: "Quick 3-question scenario check on dedicated CI lump-sum payout, waiting periods, Angioplasty, and ICU Essential Care.",
      questions: [
        {
          id: "yq1",
          prompt: "A prospect says: 'I already have a medical card from my company, why do I need i-Great Yaqeen?' What is the cleanest way to explain its role?",
          options: [
            "It pays private hospital room and surgical bills directly",
            "It is a dedicated Critical Illness term plan (min RM100,000 BSC, covering 50 Adult CIs + 11 Child CIs) paying lump-sum cash to replace income and cover life costs",
            "It only covers accidental fractures and outpatient clinic bills",
            "It replaces a home mortgage directly without a CI diagnosis"
          ],
          correctIndex: 1,
          explanation: "A medical card pays the hospital; i-Great Yaqeen pays a lump-sum cash benefit (min RM100,000 BSC, covering 50 Adult CIs + 11 Child CIs up to age 80 next birthday) to support the client and family during recovery."
        },
        {
          id: "yq2",
          prompt: "What waiting periods apply to i-Great Yaqeen, and how does Angioplasty cover pay?",
          options: [
            "No waiting period for any condition; Angioplasty pays 100% BSC",
            "30 days general waiting period / 60 days for cancer and cardiovascular; Angioplasty pays 10% up to RM25,000",
            "90 days general / 180 days cancer; Angioplasty pays 50%",
            "14 days general; Angioplasty is excluded"
          ],
          correctIndex: 1,
          explanation: "i-Great Yaqeen has a 30-day general waiting period and 60-day waiting period for cancer and cardiovascular conditions, plus 10% Angioplasty payout up to RM25,000."
        },
        {
          id: "yq3",
          prompt: "What built-in ICU support does i-Great Yaqeen include, and until what age do coverage and contributions run?",
          options: [
            "RM5,000 ICU benefit up to age 60",
            "RM10,000 ICU Essential Care Benefit (up to 2 times), with coverage and contribution term to age 80 next birthday",
            "RM50,000 ICU benefit up to age 100",
            "No ICU benefit is included without an extra paid rider"
          ],
          correctIndex: 1,
          explanation: "i-Great Yaqeen includes RM10,000 ICU Essential Care Benefit (up to 2 times) and runs to age 80 next birthday (child CI coverage age 1-18 is capped at 50% BSC)."
        }
      ]
    },
    {
      id: "micro-hibah-nova-chinta",
      title: "Hibah Plans (Nova & Chinta) Scenario Check",
      moduleSlug: "product-academy",
      productSlug: "igreat-nova",
      productSlugs: ["igreat-nova", "igreat-chinta"],
      passMark: 67,
      isMicro: true,
      description: "Quick 3-question scenario check comparing i-Great Nova and i-Great Chinta benefits, Loyalty payouts, and Auto-Extension rules.",
      questions: [
        {
          id: "hb1",
          prompt: "Which set of built-in features accurately describes i-Great Nova?",
          options: [
            "From RM50,000 BSC, no compassionate benefit, and 5-year payment term only",
            "From RM250,000 BSC, RM2,000 Additional Compassionate Benefit, +100% BSC non-accidental Hajj/Umrah death benefit, with 10-year/20-year/full-pay options",
            "Medical card with RM150 Room & Board and 5% clinic co-takaful",
            "GIO savings plan with 400% Maturity Booster only"
          ],
          correctIndex: 1,
          explanation: "i-Great Nova starts from RM250,000 BSC with Death & TPD coverage, RM2,000 Additional Compassionate Benefit, +100% BSC non-accidental Hajj/Umrah benefit, Auto-Extension option, and optional riders."
        },
        {
          id: "hb2",
          prompt: "How does i-Great Chinta stand out for clients seeking high protection-first Hibah coverage?",
          options: [
            "RM5,000 Compassionate Benefit, Loyalty Benefit every 5th certificate year (5% below RM1M BSC; 8% for RM1M+), plus +100% BSC non-accidental Hajj/Umrah benefit",
            "RM1,000 Compassionate Benefit and 1% annual loyalty bonus",
            "Only covers critical illness without death benefit",
            "Does not include Total & Permanent Disability (TPD) protection"
          ],
          correctIndex: 0,
          explanation: "i-Great Chinta includes RM5,000 Compassionate Benefit, Loyalty Benefit every 5th certificate year (5% below RM1M BSC or 8% for RM1M+), +100% Hajj/Umrah non-accidental death benefit, and Maturity Benefit (remaining PIA + i-Saver)."
        },
        {
          id: "hb3",
          prompt: "A client buys i-Great Chinta on a fixed 20-year term and asks if Auto-Extension up to age 100 applies automatically. What is accurate?",
          options: [
            "Yes, Auto-Extension applies to all fixed 10-year and 20-year terms",
            "No, Auto-Extension up to age 100 applies only to eligible age-based terms (up to 60, 70 or 80), NOT fixed 10/20-year terms; also note overall TPD limit is RM8M across relevant GETB certificates",
            "Yes, up to age 85 regardless of term",
            "Auto-Extension only applies if an accidental death rider is attached"
          ],
          correctIndex: 1,
          explanation: "On i-Great Chinta, Auto-Extension up to age 100 applies only to eligible age-based terms (60, 70 or 80), not fixed 10/20-year terms. TPD is covered up to age 70 next birthday subject to the RM8 million aggregate GETB limit."
        }
      ]
    }
  ],
  bm: [
    {
      id: "evolusi-knowledge-check",
      title: "Ujian Pengetahuan i-Great Evo (Evolusi)",
      moduleSlug: "product-academy",
      productSlug: "igreat-evo-evolusi",
      passMark: 80,
      isMicro: false,
      description: "Uji ingatan anda tentang had tahunan Evolusi, deduktibel tahunan, laluan rawatan The Great Journey, dan bantahan biasa klien sebelum membuat sebut harga.",
      questions: [
        {
          id: "q1",
          prompt: "Apakah pilihan Had Tahunan Keseluruhan (OAL) untuk i-Great Evo (i-Medi Evolusi)?",
          options: [
            "RM100,000 (Plan 150) dan RM250,000 (Plan 200)",
            "RM1,500,000 (Plan 150) dan RM2,000,000 (Plan 200)",
            "RM500,000 (Plan 150) dan RM1,000,000 (Plan 200)",
            "Had tahunan tanpa had dengan Bilik & Penginapan RM300"
          ],
          correctIndex: 1,
          explanation: "Evolusi menawarkan Plan 150 (Bilik & Penginapan RM150/hari, OAL RM1.5 juta) dan Plan 200 (Bilik & Penginapan RM200/hari, OAL RM2 juta), tanpa had seumur hidup keseluruhan dinyatakan dalam bahan latihan."
        },
        {
          id: "q2",
          prompt: "Bagaimanakah deduktibel dikenakan di bawah i-Medi Evolusi berbanding MediShield?",
          options: [
            "Mengikut setiap hilang upaya (per disability), jadi penyakit baru bermula dengan deduktibel baru",
            "Mengikut setiap kemasukan hospital, tidak kira tahun bila",
            "Mengikut setiap tahun sijil rider: sekali sudah dipenuhi dalam tahun itu, tuntutan layak seterusnya dalam tahun yang sama tidak mengulang deduktibel",
            "Hanya untuk lawatan klinik pesakit luar"
          ],
          correctIndex: 2,
          explanation: "Salah satu perbezaan terbesar Evolusi berbanding MediShield (yang mengikut setiap hilang upaya) ialah deduktibel Evolusi dikira mengikut setiap tahun sijil rider."
        },
        {
          id: "q3",
          prompt: "Apakah pilihan deduktibel yang tersedia di bawah i-Medi Evolusi?",
          options: [
            "RM0 | RM500 | RM1,000",
            "RM500 | RM1,000 | RM2,000 | RM5,000",
            "RM500 | RM3,000 | RM20,000 (dengan pilihan persaraan)",
            "RM1,000 | RM5,000 | RM10,000"
          ],
          correctIndex: 2,
          explanation: "Evolusi menawarkan RM500, RM3,000, dan RM20,000 (dengan pilihan persaraan yang menurunkan deduktibel kepada RM500 sebelum umur 60 hari lahir berikutnya bagi penyertaan layak pada umur 50 tahun atau ke bawah)."
        },
        {
          id: "q4",
          prompt: "Apakah laluan rawatan yang betul di bawah The Great Journey untuk kes bukan kecemasan?",
          options: [
            "Terus ke jabatan kecemasan (A&E) mana-mana hospital swasta dahulu",
            "Tunggu 48 jam di rumah, kemudian hubungi GETB untuk pra-kelulusan",
            "Pergi ke klinik panel Great Journey -> jalani penilaian/rawatan awal -> rujukan ke hospital jika perlu secara perubatan",
            "Pergi ke klinik kerajaan sahaja"
          ],
          correctIndex: 2,
          explanation: "The Great Journey bermula di klinik panel Great Journey untuk penilaian dan rawatan awal, kemudian dirujuk ke hospital panel jika perlu secara perubatan."
        },
        {
          id: "q5",
          prompt: "Jika klien menerima rawatan pesakit luar terpilih yang layak di klinik Great Journey, berapakah ko-takaful yang dikenakan?",
          options: [
            "0% ko-takaful",
            "5% ko-takaful, dihadkan pada RM500 setiap tahun sijil rider",
            "20% ko-takaful, dihadkan pada RM20,000 setahun",
            "Caj tetap RM100 setiap lawatan klinik"
          ],
          correctIndex: 1,
          explanation: "Di klinik Great Journey, 5% ko-takaful dikenakan (maksimum RM500 setiap tahun sijil rider). Di luar The Great Journey, 20% ko-takaful dikenakan."
        },
        {
          id: "q6",
          prompt: "Klien bertanya: 'Bagaimana kalau saya kena serangan jantung atau kecemasan serius dan memang tak sempat ke klinik?' Apa yang perlu anda terangkan?",
          options: [
            "Mereka tetap mesti singgah klinik Great Journey dahulu jika tidak tuntutan terbatal",
            "Terus ke hospital dengan segera: untuk rawatan kecemasan yang layak, deduktibel dan ko-takaful boleh dikecualikan tertakluk kepada penilaian doktor",
            "Mereka tetap akan dikenakan penalti tambahan 20% ko-takaful",
            "Hanya hospital kerajaan dilindungi untuk kes kecemasan"
          ],
          correctIndex: 1,
          explanation: "Untuk kecemasan sebenar (contohnya serangan jantung, strok, trauma kepala serius), klien terus ke hospital, dan deduktibel/ko-takaful boleh dikecualikan tertakluk kepada penilaian perubatan."
        },
        {
          id: "q7",
          prompt: "Bilakah masa yang SALAH untuk mencadangkan pilihan deduktibel RM20,000?",
          options: [
            "Apabila klien berumur 40 tahun dan mempunyai simpanan tunai yang kukuh",
            "Apabila klien cuma mahu sebut harga bulanan paling murah tetapi tidak mampu bayar RM20,000 ketika waktu tuntutan",
            "Apabila klien merancang bersara pada umur 60 tahun",
            "Apabila klien faham cara The Great Journey berfungsi"
          ],
          correctIndex: 1,
          explanation: "Jangan sekali-kali cadangkan RM20,000 semata-mata untuk nampak caruman bulanan murah. Caruman murah tidak membantu jika klien terbeban dengan deduktibel RM20,000 semasa masuk wad."
        },
        {
          id: "q8",
          prompt: "Jika kemasukan hospital bukan kecemasan TIDAK mengikut laluan The Great Journey, apakah perkongsian kos tambahan yang mungkin dikenakan?",
          options: [
            "Ko-takaful tambahan 20%, dihadkan pada RM20,000 setiap tahun sijil rider (selepas tolak deduktibel)",
            "Tuntutan ditolak sepenuhnya",
            "Penalti rata RM500",
            "10% ko-takaful tanpa had maksimum"
          ],
          correctIndex: 0,
          explanation: "Kemasukan bukan kecemasan di luar laluan The Great Journey boleh dikenakan ko-takaful tambahan 20%, dihadkan pada RM20,000 setiap tahun sijil rider selepas tolak deduktibel."
        }
      ]
    },
    {
      id: "micro-medishield",
      title: "Semakan Senario i-Great Evo (MediShield)",
      moduleSlug: "product-academy",
      productSlug: "igreat-evo-medishield",
      passMark: 67,
      isMicro: true,
      description: "Semakan pantas 3 soalan senario tentang had Plan 150 2026, deduktibel setiap hilang upaya, dan perbezaan MediShield vs Evolusi.",
      questions: [
        {
          id: "ms1",
          prompt: "Di bawah MediShield 2026 Plan 150, apakah yang berlaku apabila bil hospital melebihi Had Perubatan Keseluruhan (OML) RM100,000?",
          options: [
            "Klien bayar 100% baki melebihi RM100,000",
            "Ko-takaful 20% dikenakan selepas OML, tanpa had seumur hidup keseluruhan (OML juga naik 10% setiap 2 tahun tanpa tuntutan sehingga RM300,000)",
            "Perlindungan dinaik taraf automatik ke RM2,000,000 tanpa ko-takaful",
            "Sijil tamat sebaik sahaja tuntutan RM100,000 pertama dibuat"
          ],
          correctIndex: 1,
          explanation: "MediShield 2026 Plan 150 menawarkan Bilik RM150/hari dan OML RM100,000 (naik 10% setiap 2 tahun bebas tuntutan sehingga RM300,000), dengan ko-takaful 20% selepas OML dan tiada had seumur hidup keseluruhan."
        },
        {
          id: "ms2",
          prompt: "Klien bertanya cara deduktibel MediShield (RM500, RM1,000, RM2,000, atau RM5,000) dikira jika masuk wad untuk dua penyakit berbeza dalam tahun yang sama. Mana yang tepat?",
          options: [
            "Hanya dikenakan sekali setahun sijil seperti Evolusi",
            "Ia dikenakan mengikut setiap hilang upaya (per disability), jadi penyakit berbeza memulakan deduktibel baharu",
            "Ia dikecualikan secara automatik pada kemasukan kedua",
            "Ia hanya dikenakan untuk rawatan ICU"
          ],
          correctIndex: 1,
          explanation: "Tidak seperti Evolusi dan i-Medi Signature (setiap tahun sijil), deduktibel MediShield dikenakan mengikut setiap hilang upaya (per disability)."
        },
        {
          id: "ms3",
          prompt: "Klien enggan melalui rujukan klinik wajib sebelum masuk hospital. Bagaimanakah akses hospital MediShield?",
          options: [
            "Mereka tetap wajib singgah klinik Great Journey dahulu atau kena penalti 20%",
            "Tiada laluan klinik Great Journey yang wajib; ia menggunakan struktur kad perubatan tradisional",
            "Hanya hospital kerajaan dibenarkan",
            "Klien perlu tunggu 7 hari sebelum kemasukan elektif"
          ],
          correctIndex: 1,
          explanation: "MediShield tiada laluan klinik Great Journey yang wajib, sesuai untuk klien yang mahukan fleksibiliti kad perubatan tradisional."
        }
      ]
    },
    {
      id: "micro-imed-signature",
      title: "Semakan Senario i-Great Evo (i-Medi Signature)",
      moduleSlug: "product-academy",
      productSlug: "igreat-evo-signature",
      passMark: 67,
      isMicro: true,
      description: "Semakan pantas 3 soalan senario tentang had Plan 250/400, kebebasan hospital, dan ganjaran deduktibel lebih rendah di hospital TGJ.",
      questions: [
        {
          id: "sig1",
          prompt: "Apakah pilihan Bilik & Penginapan serta Had Tahunan Keseluruhan untuk i-Medi Signature?",
          options: [
            "Plan 150 (RM150/hari, RM1.5J) dan Plan 200 (RM200/hari, RM2J)",
            "Plan 250 (RM250/hari, OAL RM2,000,000) dan Plan 400 (RM400/hari, OAL RM3,000,000)",
            "Plan 300 (RM300/hari, OAL RM1,000,000) sahaja",
            "Plan 500 (RM500/hari, OAL RM5,000,000)"
          ],
          correctIndex: 1,
          explanation: "i-Medi Signature menawarkan Plan 250 (Bilik RM250/hari, OAL RM2,000,000) dan Plan 400 (Bilik RM400/hari, OAL RM3,000,000), kedua-duanya dengan kenaikan Bilik tanpa tuntutan 20% dan tiada had seumur hidup keseluruhan."
        },
        {
          id: "sig2",
          prompt: "Klien Plan 250 dengan deduktibel standard RM1,000 dimasukkan ke hospital panel Great Journey. Bagaimanakah kiraan deduktibelnya?",
          options: [
            "Ia meningkat kepada RM3,000 kerana terus ke hospital",
            "TGJ TIDAK wajib untuk kebebasan hospital, dan memilih hospital TGJ memberi ganjaran deduktibel lebih rendah (RM500 berbanding RM1,000)",
            "Mereka dikenakan penalti tambahan 20% ko-takaful",
            "Ia dikira mengikut setiap hilang upaya, bukan tahun sijil"
          ],
          correctIndex: 1,
          explanation: "Pada i-Medi Signature, The Great Journey tidak wajib, dan lawatan ke hospital TGJ memberi ganjaran deduktibel tahunan lebih rendah (RM500 / RM1,500 / RM15,000 berbanding standard RM1,000 / RM3,000 / RM20,000)."
        },
        {
          id: "sig3",
          prompt: "Profil klien manakah yang PALING sesuai untuk i-Medi Signature berbanding Evolusi?",
          options: [
            "Graduan baharu dengan bajet bulanan paling ketat",
            "Klien yang mahu had tahunan tinggi (RM2J atau RM3J), Bilik & Penginapan lebih tinggi, dan kebebasan hospital penuh tanpa perlu melalui klinik dahulu",
            "Seseorang yang cuma mahu tunai sekaligus CI RM100,000 tanpa kad perubatan",
            "Seseorang yang mencari pelan simpanan hibrid GIO"
          ],
          correctIndex: 1,
          explanation: "Cadangkan i-Medi Signature kepada klien yang mementingkan kebebasan penuh hospital swasta, bilik lebih tinggi (RM250/RM400), dan had tahunan RM2J/RM3J."
        }
      ]
    },
    {
      id: "micro-yaqeen",
      title: "Semakan Senario i-Great Yaqeen",
      moduleSlug: "product-academy",
      productSlug: "igreat-yaqeen",
      passMark: 67,
      isMicro: true,
      description: "Semakan pantas 3 soalan senario tentang tunai sekaligus Penyakit Kritikal, tempoh menunggu, Angioplasti dan manfaat ICU.",
      questions: [
        {
          id: "yq1",
          prompt: "Prospek berkata: 'Saya dah ada kad perubatan syarikat, kenapa perlu i-Great Yaqeen?' Cara paling tepat menerangkannya ialah?",
          options: [
            "Ia membayar bil pembedahan dan wad hospital swasta secara terus",
            "Ia pelan bertempoh Penyakit Kritikal khusus (min BSC RM100,000; melindungi 50 CI Dewasa + 11 CI Kanak-kanak) yang membayar tunai sekaligus untuk ganti pendapatan dan kos sara hidup",
            "Ia hanya melindungi patah tulang akibat kemalangan dan bil klinik luar",
            "Ia melangsaikan pinjaman rumah terus tanpa diagnosis CI"
          ],
          correctIndex: 1,
          explanation: "Kad perubatan membayar hospital; i-Great Yaqeen membayar tunai sekaligus (min BSC RM100,000 meliputi 50 CI Dewasa + 11 CI Kanak-kanak hingga umur 80) untuk menyokong klien dan keluarga semasa pemulihan."
        },
        {
          id: "yq2",
          prompt: "Apakah tempoh menunggu i-Great Yaqeen, dan bagaimanakah bayaran Angioplasti dikira?",
          options: [
            "Tiada tempoh menunggu; Angioplasti bayar 100% BSC",
            "30 hari tempoh menunggu am / 60 hari untuk kanser dan kardiovaskular; Angioplasti bayar 10% sehingga RM25,000",
            "90 hari am / 180 hari kanser; Angioplasti bayar 50%",
            "14 hari am; Angioplasti dikecualikan"
          ],
          correctIndex: 1,
          explanation: "i-Great Yaqeen mempunyai tempoh menunggu 30 hari am dan 60 hari untuk kanser serta kardiovaskular, dengan bayaran Angioplasti 10% sehingga RM25,000."
        },
        {
          id: "yq3",
          prompt: "Apakah sokongan ICU terbina dalam i-Great Yaqeen, dan sehingga umur berapakah perlindungan serta caruman berjalan?",
          options: [
            "Manfaat ICU RM5,000 sehingga umur 60 tahun",
            "Manfaat Penjagaan Penting ICU RM10,000 (sehingga 2 kali), dengan tempoh perlindungan dan caruman sehingga umur 80 hari lahir berikutnya",
            "Manfaat ICU RM50,000 sehingga umur 100 tahun",
            "Tiada manfaat ICU melainkan tambah rider berbayar"
          ],
          correctIndex: 1,
          explanation: "i-Great Yaqeen menyertakan Manfaat Penjagaan Penting ICU RM10,000 (sehingga 2 kali) sehingga umur 80 hari lahir berikutnya (perlindungan CI kanak-kanak umur 1-18 dihadkan pada 50% BSC)."
        }
      ]
    },
    {
      id: "micro-hibah-nova-chinta",
      title: "Semakan Senario Pelan Hibah (Nova & Chinta)",
      moduleSlug: "product-academy",
      productSlug: "igreat-nova",
      productSlugs: ["igreat-nova", "igreat-chinta"],
      passMark: 67,
      isMicro: true,
      description: "Semakan pantas 3 soalan senario membandingkan i-Great Nova dan i-Great Chinta, Bonus Kesetiaan, dan syarat Lanjutan Automatik.",
      questions: [
        {
          id: "hb1",
          prompt: "Ciri terbina manakah yang tepat menggambarkan i-Great Nova?",
          options: [
            "Bermula RM50,000 BSC, tiada khairat kematian, dan pilihan bayaran 5 tahun sahaja",
            "Bermula RM250,000 BSC, Khairat Kematian Tambahan RM2,000, +100% BSC kematian bukan kemalangan semasa Haji/Umrah, dengan pilihan bayaran 10 tahun/20 tahun/penuh",
            "Kad perubatan Bilik RM150 dengan ko-takaful klinik 5%",
            "Pelan simpanan GIO dengan Booster Matang 400% sahaja"
          ],
          correctIndex: 1,
          explanation: "i-Great Nova bermula daripada RM250,000 BSC dengan perlindungan Kematian & TPD, Khairat Kematian Tambahan RM2,000, +100% BSC manfaat Haji/Umrah bukan kemalangan, pilihan Auto-Extension, dan rider pilihan."
        },
        {
          id: "hb2",
          prompt: "Bagaimanakah i-Great Chinta menonjol untuk klien yang mahukan perlindungan Hibah berjumlah besar?",
          options: [
            "Khairat Kematian RM5,000, Manfaat Kesetiaan setiap tahun sijil ke-5 (5% bawah RM1J BSC; 8% untuk RM1J+), serta +100% BSC kematian bukan kemalangan Haji/Umrah",
            "Khairat Kematian RM1,000 dan bonus kesetiaan 1% setahun",
            "Hanya melindungi penyakit kritikal tanpa manfaat kematian",
            "Tidak menyertakan perlindungan Hilang Upaya Menyeluruh & Kekal (TPD)"
          ],
          correctIndex: 0,
          explanation: "i-Great Chinta menawarkan Khairat Kematian RM5,000, Manfaat Kesetiaan setiap tahun sijil ke-5 (5% bawah RM1J BSC atau 8% untuk RM1J+), +100% manfaat Haji/Umrah bukan kemalangan, dan Manfaat Matang (baki PIA + i-Saver)."
        },
        {
          id: "hb3",
          prompt: "Klien memilih i-Great Chinta tempoh tetap 20 tahun dan bertanya sama ada Lanjutan Automatik sehingga umur 100 terpakai. Apa yang tepat?",
          options: [
            "Ya, Lanjutan Automatik terpakai kepada semua tempoh tetap 10 tahun dan 20 tahun",
            "Tidak, Lanjutan Automatik hingga umur 100 hanya untuk tempoh berasaskan umur yang layak (60, 70 atau 80), BUKAN tempoh tetap 10/20 tahun; had keseluruhan TPD ialah RM8J merentasi sijil GETB berkaitan",
            "Ya, sehingga umur 85 tanpa mengira tempoh",
            "Lanjutan Automatik hanya terpakai jika rider kematian kemalangan ditambah"
          ],
          correctIndex: 1,
          explanation: "Pada i-Great Chinta, Lanjutan Automatik hingga umur 100 terpakai untuk tempoh berasaskan umur (60, 70 atau 80) sahaja, bukan tempoh tetap 10/20 tahun. TPD dilindungi hingga umur 70 hari lahir berikutnya tertakluk kepada had agregat RM8 juta GETB."
        }
      ]
    }
  ]
};

export function getQuizzes(lang = "en") {
  return QUIZZES_BY_LANG[lang === "bm" ? "bm" : "en"] || QUIZZES_BY_LANG.en;
}

export function getQuizById(id, lang = "en") {
  const list = getQuizzes(lang);
  return list.find((q) => q.id === id) || list[0];
}

export function getQuizForProduct(productSlug, lang = "en") {
  const list = getQuizzes(lang);
  return list.find(
    (q) =>
      q.productSlug === productSlug ||
      (Array.isArray(q.productSlugs) && q.productSlugs.includes(productSlug))
  );
}

export const QUIZZES = getQuizzes("en");
