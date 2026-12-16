/**
 * Interactive "Which Plan Fits This Client?" 4-Tap Plan & Concept Matcher
 * Grounded strictly in verified Icon Legacy Great Eastern Takaful product & concept data.
 * Full EN / BM bilingual support, zero em dashes.
 */

import { escapeHtml } from "./notion-renderer.js";

export const DEFAULT_MATCHER_SELECTIONS = {
  goal: "medical",
  budget: "balanced",
  stage: "family",
  priority: "low_cost"
};

export function MATCHER_QUESTIONS(lang = "en") {
  const isBm = lang === "bm";
  return [
    {
      dim: "goal",
      label: isBm ? "1. Matlamat Utama Klien" : "1. Client Primary Goal",
      options: [
        {
          id: "medical",
          icon: "🏥",
          label: isBm ? "Kad Perubatan & Hospital" : "Medical Card & Hospitalisation"
        },
        {
          id: "hibah",
          icon: "🛡️",
          label: isBm ? "Perlindungan Keluarga & Hibah" : "Family Protection & Hibah"
        },
        {
          id: "ci",
          icon: "💗",
          label: isBm ? "Tunai Sekaligus Penyakit Kritikal" : "Critical Illness Cash Payout"
        },
        {
          id: "savings",
          icon: "🌱",
          label: isBm ? "Simpanan, Pendidikan & Kekayaan" : "Savings, Education & Wealth"
        }
      ]
    },
    {
      dim: "budget",
      label: isBm ? "2. Bajet Caruman Bulanan" : "2. Monthly Budget Comfort",
      options: [
        {
          id: "starter",
          icon: "🪙",
          label: isBm ? "Permulaan / Bajet Jimat" : "Budget-Conscious / Starter"
        },
        {
          id: "balanced",
          icon: "⚖️",
          label: isBm ? "Pertengahan Seimbang" : "Balanced Mid-Range"
        },
        {
          id: "premium",
          icon: "💎",
          label: isBm ? "Had Tinggi / Premium" : "High Limit / Premium"
        }
      ]
    },
    {
      dim: "stage",
      label: isBm ? "3. Tahap Hidup Klien" : "3. Life & Family Stage",
      options: [
        {
          id: "single",
          icon: "🧑",
          label: isBm ? "Bujang / Muda Bekerja" : "Young Working Adult / Single"
        },
        {
          id: "family",
          icon: "👨‍👩‍👧",
          label: isBm ? "Berkeluarga / Ketua Pendapatan" : "Married / Breadwinner"
        },
        {
          id: "child",
          icon: "🎓",
          label: isBm ? "Ibu Bapa (Dana Anak)" : "Parents Planning for Children"
        },
        {
          id: "retire",
          icon: "🌿",
          label: isBm ? "Pra-Persaraan / Legasi" : "Pre-Retirement / Legacy"
        }
      ]
    },
    {
      dim: "priority",
      label: isBm ? "4. Keutamaan Paling Besar Klien" : "4. Client Top Priority",
      options: [
        {
          id: "low_cost",
          icon: "🩺",
          label: isBm
            ? "Caruman lebih rendah (sedia guna klinik / deduktibel)"
            : "Lower contribution (open to guided clinic or deductible)"
        },
        {
          id: "freedom",
          icon: "🏨",
          label: isBm
            ? "Kebebasan penuh hospital swasta (tanpa klinik wajib)"
            : "Full private hospital freedom (no mandatory clinic)"
        },
        {
          id: "cash_lump",
          icon: "💵",
          label: isBm
            ? "Tunai sekaligus besar untuk ganti pendapatan & hutang"
            : "Lump-sum cash for income, debt, or CI recovery"
        },
        {
          id: "guaranteed",
          icon: "📜",
          label: isBm
            ? "Tawaran Terjamin (GIO) / simpanan berdisiplin"
            : "Guaranteed Issuance (GIO) / disciplined savings"
        }
      ]
    }
  ];
}

function getReasonText(slug, sel, lang) {
  const isBm = lang === "bm";
  const reasons = {
    "igreat-evo-evolusi": isBm
      ? "Had tahunan RM1.5J (Plan 150) atau RM2J (Plan 200) dengan deduktibel tahunan dan laluan klinik The Great Journey untuk kos lebih efisien."
      : "RM1.5M (Plan 150) or RM2M (Plan 200) Overall Annual Limit with per-certificate-year deductible and The Great Journey guided pathway.",
    "igreat-evo-medishield": isBm
      ? "Struktur kad perubatan fleksibel (Plan 150 2026: Bilik RM150, OML RM100,000 + ko-takaful 20% selepas OML) tanpa laluan klinik wajib."
      : "Flexible traditional medical card (2026 Plan 150: RM150 R&B, RM100,000 OML + 20% co-takaful beyond OML) with no mandatory clinic pathway.",
    "igreat-evo-signature": isBm
      ? "Had tahunan tinggi RM2J (Plan 250) atau RM3J (Plan 400) dengan kebebasan hospital penuh, sambil beri deduktibel lebih rendah di hospital TGJ."
      : "High RM2M (Plan 250) or RM3M (Plan 400) OAL with full hospital freedom, while rewarding TGJ hospital visits with a lower deductible.",
    "igreat-yaqeen": isBm
      ? "Tunai sekaligus Penyakit Kritikal khusus (50 CI Dewasa + 11 CI Kanak-kanak) bermula RM100,000 BSC serta manfaat ICU RM10,000 hingga umur 80."
      : "Dedicated Critical Illness lump-sum cash (50 Adult + 11 Child CIs, min RM100,000 BSC) plus RM10,000 ICU Essential Care up to age 80.",
    "igreat-nova": isBm
      ? "Pelan Hibah & keluarga bermula RM250,000 BSC dengan RM2,000 Khairat Kematian, +100% kematian bukan kemalangan Haji/Umrah dan pilihan rider CI/simpanan."
      : "Hibah & family protection from RM250,000 BSC with RM2,000 Compassionate Benefit, +100% Hajj/Umrah non-accidental benefit, and optional CI/savings riders.",
    "igreat-chinta": isBm
      ? "Pelan Hibah fokus perlindungan tinggi dengan RM5,000 Khairat Kematian, Bonus Kesetiaan 5%/8% setiap 5 tahun sijil, dan +100% manfaat Haji/Umrah."
      : "Protection-first large-BSC Hibah plan featuring RM5,000 Compassionate Benefit, 5%/8% Loyalty Benefit every 5th year, and +100% Hajj/Umrah benefit.",
    "igreat-mega-plus": isBm
      ? "Pelan Takaful berkaitan pelaburan dana patuh Shariah yang menggabungkan perlindungan keluarga (sehingga 300% kematian kemalangan) dan nilai akaun jangka panjang."
      : "Investment-linked Takaful in Shariah-compliant funds combining family protection (up to 300% accidental death) with long-term account value.",
    "igreat-majestik": isBm
      ? "Pelan Simpanan Tradisional Hibrid dengan Tawaran Penerimaan Terjamin (GIO), Bonus Peningkatan Awal, Booster Pelaburan tahunan dan Booster Matang sehingga 400%."
      : "Traditional Savings Hybrid Guaranteed Issuance Offer (GIO) plan featuring Early Enhancer Bonus, yearly Investment Boosters, and up to 400% Maturity Booster.",
    "medical-protection": isBm
      ? "Gunakan lukisan ini untuk tunjukkan bagaimana bil hospital besar boleh menghakis simpanan tanpa kad perubatan."
      : "Use this drawing to show how major hospital bills wipe out personal savings without medical protection.",
    "emergency-fund-vs-insurance": isBm
      ? "Bandingkan menabung sendiri RM100k+ berbanding pindahkan risiko terus kepada dana Takaful."
      : "Contrast slow self-saving vs transferring medical and critical illness shocks directly to Takaful protection.",
    "circle-of-life": isBm
      ? "Lukisan pembuka universal untuk semak 4 tiang kewangan klien sebelum cadang mana-mana pelan."
      : "Universal opener to audit a client's full financial picture before recommending any plan.",
    "fathers-concept": isBm
      ? "Tunjukkan tanggungjawab ketua keluarga melindungi gaji masa depan jika hilang upaya atau meninggal dunia."
      : "Illustrate the breadwinner's responsibility to replace future income for spouse and children.",
    "debt-cancellation": isBm
      ? "Tunjukkan cara Hibah menyelesaikan baki pinjaman rumah, kereta dan hutang supaya keluarga tidak terbeban."
      : "Show how Hibah clears mortgage, car loans, and liabilities so the family is not left with debt.",
    "life-four-needs": isBm
      ? "Struktur ringkas menerangkan 4 keperluan asas: Pendapatan, Hutang, Penyakit Kritikal dan Simpanan."
      : "Clear 4-pillar framework covering income replacement, debt clearance, critical illness cash, and savings.",
    "roots-and-trees": isBm
      ? "Analogi mudah tentang membina akar simpanan jangka panjang supaya pokok boleh berbuah masa bersara."
      : "Simple visual analogy on growing steady long-term savings roots for retirement harvest.",
    "technical-retirement": isBm
      ? "Pecahan angka inflasi dan jurang dana persaraan untuk klien yang suka pengiraan jelas."
      : "Inflation math and retirement gap breakdown for analytical clients planning long-term wealth.",
    "education-funding": isBm
      ? "Tunjukkan unjuran kos universiti dan bagaimana dana pendidikan anak kekal terjaga walaupun ibu bapa ditimpa musibah."
      : "Show rising university costs and how a child's education fund stays protected if something happens to parents.",
    "flow-of-water": isBm
      ? "Konsep lanjutan aliran tunai dan agihan harta untuk klien bernilai tinggi atau legasi."
      : "Advanced cashflow and legacy-allocation framework for higher-income and wealth-planning clients."
  };
  return reasons[slug] || "";
}

export function matchClientPlans(selections = {}, products = [], concepts = [], lang = "en") {
  const sel = { ...DEFAULT_MATCHER_SELECTIONS, ...selections };

  const pScores = {
    "igreat-evo-evolusi": 0,
    "igreat-evo-medishield": 0,
    "igreat-evo-signature": 0,
    "igreat-yaqeen": 0,
    "igreat-nova": 0,
    "igreat-chinta": 0,
    "igreat-mega-plus": 0,
    "igreat-majestik": 0
  };

  const cScores = {
    "circle-of-life": 1,
    "medical-protection": 0,
    "emergency-fund-vs-insurance": 0,
    "fathers-concept": 0,
    "debt-cancellation": 0,
    "life-four-needs": 1,
    "roots-and-trees": 0,
    "technical-retirement": 0,
    "education-funding": 0,
    "flow-of-water": 0
  };

  // Primary goal weights
  if (sel.goal === "medical") {
    pScores["igreat-evo-evolusi"] += 40;
    pScores["igreat-evo-medishield"] += 38;
    pScores["igreat-evo-signature"] += 36;
    cScores["medical-protection"] += 45;
    cScores["emergency-fund-vs-insurance"] += 32;
    cScores["circle-of-life"] += 20;
  } else if (sel.goal === "hibah") {
    pScores["igreat-nova"] += 42;
    pScores["igreat-chinta"] += 40;
    pScores["igreat-mega-plus"] += 22;
    cScores["fathers-concept"] += 45;
    cScores["debt-cancellation"] += 38;
    cScores["life-four-needs"] += 24;
  } else if (sel.goal === "ci") {
    pScores["igreat-yaqeen"] += 50;
    pScores["igreat-nova"] += 30;
    pScores["igreat-chinta"] += 20;
    cScores["emergency-fund-vs-insurance"] += 42;
    cScores["life-four-needs"] += 34;
    cScores["medical-protection"] += 20;
  } else if (sel.goal === "savings") {
    pScores["igreat-majestik"] += 44;
    pScores["igreat-mega-plus"] += 40;
    pScores["igreat-nova"] += 16;
    cScores["roots-and-trees"] += 36;
    cScores["education-funding"] += 30;
    cScores["technical-retirement"] += 28;
    cScores["flow-of-water"] += 24;
  }

  // Budget weights
  if (sel.budget === "starter") {
    pScores["igreat-evo-evolusi"] += 24;
    pScores["igreat-evo-medishield"] += 18;
    pScores["igreat-yaqeen"] += 16;
    pScores["igreat-nova"] += 14;
    pScores["igreat-evo-signature"] -= 12;
  } else if (sel.budget === "balanced") {
    pScores["igreat-evo-medishield"] += 16;
    pScores["igreat-evo-evolusi"] += 14;
    pScores["igreat-nova"] += 16;
    pScores["igreat-yaqeen"] += 12;
    pScores["igreat-mega-plus"] += 12;
  } else if (sel.budget === "premium") {
    pScores["igreat-evo-signature"] += 28;
    pScores["igreat-chinta"] += 24;
    pScores["igreat-majestik"] += 20;
    pScores["igreat-mega-plus"] += 14;
  }

  // Stage weights
  if (sel.stage === "single") {
    pScores["igreat-evo-evolusi"] += 12;
    pScores["igreat-yaqeen"] += 12;
    cScores["circle-of-life"] += 18;
    cScores["emergency-fund-vs-insurance"] += 14;
  } else if (sel.stage === "family") {
    pScores["igreat-nova"] += 16;
    pScores["igreat-chinta"] += 14;
    pScores["igreat-evo-signature"] += 8;
    cScores["fathers-concept"] += 24;
    cScores["debt-cancellation"] += 18;
  } else if (sel.stage === "child") {
    pScores["igreat-majestik"] += 18;
    pScores["igreat-mega-plus"] += 14;
    pScores["igreat-yaqeen"] += 8;
    cScores["education-funding"] += 42;
    cScores["fathers-concept"] += 14;
  } else if (sel.stage === "retire") {
    pScores["igreat-majestik"] += 22;
    pScores["igreat-chinta"] += 16;
    pScores["igreat-mega-plus"] += 12;
    cScores["technical-retirement"] += 32;
    cScores["flow-of-water"] += 28;
    cScores["roots-and-trees"] += 22;
  }

  // Priority weights
  if (sel.priority === "low_cost") {
    pScores["igreat-evo-evolusi"] += 28;
    pScores["igreat-evo-medishield"] += 14;
    pScores["igreat-yaqeen"] += 10;
    pScores["igreat-evo-signature"] -= 10;
  } else if (sel.priority === "freedom") {
    pScores["igreat-evo-signature"] += 32;
    pScores["igreat-evo-medishield"] += 26;
    pScores["igreat-evo-evolusi"] -= 14;
  } else if (sel.priority === "cash_lump") {
    pScores["igreat-yaqeen"] += 22;
    pScores["igreat-chinta"] += 22;
    pScores["igreat-nova"] += 18;
    cScores["debt-cancellation"] += 14;
    cScores["emergency-fund-vs-insurance"] += 12;
  } else if (sel.priority === "guaranteed") {
    pScores["igreat-majestik"] += 34;
    pScores["igreat-mega-plus"] += 16;
    cScores["roots-and-trees"] += 16;
  }

  const rankedProducts = products
    .map((prod) => ({
      item: prod,
      score: pScores[prod.slug] ?? 0,
      reason: getReasonText(prod.slug, sel, lang)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  const rankedConcepts = concepts
    .map((con) => ({
      item: con,
      score: cScores[con.slug] ?? 0,
      reason: getReasonText(con.slug, sel, lang)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);

  return { products: rankedProducts, concepts: rankedConcepts };
}

export function renderMatcherContent(selections, products, concepts, lang, s) {
  const questions = MATCHER_QUESTIONS(lang);
  const sel = { ...DEFAULT_MATCHER_SELECTIONS, ...selections };
  const recs = matchClientPlans(sel, products, concepts, lang);
  const mStr = s.matcher;

  return `
    <div class="matcher-panel">
      <div class="matcher-steps-grid">
        ${questions
          .map(
            (q) => `
            <div class="matcher-step">
              <div class="matcher-step-label">${escapeHtml(q.label)}</div>
              <div class="matcher-options">
                ${q.options
                  .map((opt) => {
                    const active = sel[q.dim] === opt.id;
                    return `
                      <button
                        type="button"
                        class="matcher-chip ${active ? "active" : ""}"
                        data-matcher-dim="${escapeHtml(q.dim)}"
                        data-matcher-val="${escapeHtml(opt.id)}"
                        aria-pressed="${active ? "true" : "false"}"
                      >
                        <span aria-hidden="true">${escapeHtml(opt.icon)}</span>
                        <span>${escapeHtml(opt.label)}</span>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
            </div>
          `
          )
          .join("")}
      </div>

      <div class="matcher-reset-row">
        <button type="button" class="btn btn-secondary btn-sm" id="matcher-reset-btn">↺ ${escapeHtml(mStr.resetBtn)}</button>
      </div>
    </div>

    <div class="section-block" style="margin-top:34px;">
      <div class="section-header">
        <h2>${escapeHtml(mStr.recommendedProductsHeading)}</h2>
        <p>${escapeHtml(mStr.recommendedProductsSub)}</p>
      </div>
      <div class="matcher-results-grid">
        ${recs.products
          .map((rec, idx) => {
            const p = rec.item;
            const segKey = p.segmentKey || p.segment;
            const segDisplay = p.segmentLabel || s.productSegments?.[segKey] || p.segment || "";
            return `
              <div class="matcher-rec-card">
                <div class="matcher-rec-top">
                  <span class="pill ${idx === 0 ? "pill-emerald" : "pill-blue"}">${idx === 0 ? escapeHtml(mStr.topPickBadge) : escapeHtml(mStr.altPickBadge)}</span>
                  <span class="pill pill-gray">${escapeHtml(segDisplay)}</span>
                </div>
                <h3>${escapeHtml(p.name)}</h3>
                <p class="matcher-rec-reason">${escapeHtml(rec.reason || p.summary)}</p>
                <div class="matcher-rec-foot">
                  <button type="button" class="btn ${idx === 0 ? "btn-primary" : "btn-secondary"} btn-sm" data-route="#product/${escapeHtml(p.slug)}">${escapeHtml(mStr.openProductBtn)}</button>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>

    <div class="section-block" style="margin-top:32px;">
      <div class="section-header">
        <h2>${escapeHtml(mStr.recommendedConceptsHeading)}</h2>
        <p>${escapeHtml(mStr.recommendedConceptsSub)}</p>
      </div>
      <div class="matcher-results-grid">
        ${recs.concepts
          .map((rec) => {
            const c = rec.item;
            const catDisplay = c.categoryLabel || s.conceptCategories?.[c.category] || c.category || "";
            return `
              <div class="matcher-rec-card">
                <div class="matcher-rec-top">
                  <span class="pill pill-purple">${escapeHtml(catDisplay)}</span>
                  ${c.bestFor ? `<span class="pill pill-gray">${escapeHtml(c.bestFor)}</span>` : ""}
                </div>
                <h3>${escapeHtml(c.name)}</h3>
                ${c.keyQuestion ? `<p class="matcher-rec-question"><strong>${escapeHtml(s.module.keyQuestionLabel)}</strong> ${escapeHtml(c.keyQuestion)}</p>` : ""}
                <p class="matcher-rec-reason">${escapeHtml(rec.reason || "")}</p>
                <div class="matcher-rec-foot">
                  <button type="button" class="btn btn-secondary btn-sm" data-route="#concept/${escapeHtml(c.slug)}">${escapeHtml(mStr.openConceptBtn)}</button>
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}
