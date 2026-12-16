/**
 * Built-in LMS Quizzes (replaces external Google Forms so scores save to agent profiles)
 */
export const QUIZZES = [
  {
    id: "evolusi-knowledge-check",
    title: "i-Great Evo (Evolusi) Knowledge Check",
    moduleSlug: "product-academy",
    productSlug: "igreat-evo-evolusi",
    passMark: 80,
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
          "Per rider certificate year — once satisfied in that year, another eligible claim in the same year doesn't restart it",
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
          "Go straight to a hospital immediately — for qualifying emergency treatment, deductible and co-takaful may be waived subject to the doctor's assessment",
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
  }
];
