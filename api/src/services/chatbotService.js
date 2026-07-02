// chatbotService.js is the single authority on auto-reply safety decisions.
// It can answer store/product/operations questions, but medical advice is
// always escalated to a human pharmacist/admin.

const MEDICAL_KEYWORDS = [
  "dosage", "dose", "how many", "how much", "how often", "number of",
  "take", "took", "consum", "mg", "milligram", "tablet count", "pill count",
  " diagnose ", "diagnose.", "diagnose,", "diagnosis", "symptom", "signs of", "looks like",
  "pregnant", "pregnancy", "diabetes", "hypertension", "cancer", "infection",
  "rash", "allergy", "fever", "pain", "cold", "flu", "chronic",
  "medicine for", "recommend", "should i take", "best medicine",
  "cure", "treat", "remedy", "side effect", "drug interaction",
  "prescribe", "prescribed"
];

const MEDICAL_PHRASES = [
  /\bcan i (take|use|give|mix)\b/i,
  /\bshould i (take|use|give|mix|stop)\b/i,
  /\bhelp with my (pain|fever|rash|cold|flu|headache)\b/i,
  /\bi have\b.*(pain|fever|cough|cold|rash|headache|allergy)/i,
  /\bif i (have|feel|am)\b/i,
  /\b(give to|give my)\b/i,
  /\b(child|baby|kid|elderly|pregnant).+(take|use|dose|medicine)\b/i
];

const FAQ = [
  {
    keywords: ["delivery", "shipping", "dispatch", "deliver", "gedara", "home delivery"],
    intent: "delivery_info",
    reply:
      "We support delivery and store pickup. Delivery fees are shown at checkout before you confirm the order."
  },
  {
    keywords: ["pickup", "collect", "store pickup", "collect from", "click and collect"],
    intent: "pickup_info",
    reply:
      "Store pickup is available. Select pickup at checkout and the team will notify you when the order is ready."
  },
  {
    keywords: ["open", "hours", "opening", "closing", "closes", "time", "welawa"],
    intent: "opening_hours",
    reply:
      "Opening hours are shown on the Contact page. If the team is offline, your message is saved for pharmacy review."
  },
  {
    keywords: ["prescription", "prescriptions", "rx"],
    intent: "prescription_upload",
    reply:
      "You can upload a prescription from the Prescription Upload page. A pharmacist reviews it before any prescription medicine order is confirmed."
  },
  {
    keywords: ["upload", "file", "receipt", "image"],
    intent: "upload_help",
    reply:
      "Use the upload step on the matching page. JPG, PNG, WebP, and PDF files are supported within the configured upload limit."
  },
  {
    keywords: ["order", "orders", "status", "track"],
    intent: "order_status",
    reply:
      "You can view order status from your profile Orders section. Each order shows payment, fulfillment, and review progress."
  },
  {
    keywords: ["payment", "pay", "bank transfer", "receipt", "deposit"],
    intent: "payment_help",
    reply:
      "Bank transfer details are shown at checkout. Upload the receipt from your order page and the team will verify it."
  },
  {
    keywords: ["return", "refund", "refunds", "returns", "returned"],
    intent: "return_info",
    reply:
      "Open Complaints & Returns from your profile, choose the order, and submit the issue details for admin review."
  },
  {
    keywords: ["contact", "call", "phone", "email", "reach", "call us"],
    intent: "contact_info",
    reply:
      "You can use this chat, the Contact page, phone, or WhatsApp links where available. A pharmacy staff member will review support requests."
  },
  {
    keywords: ["wishlist", "wish", "saved", "save"],
    intent: "wishlist_help",
    reply:
      "Use the Save button on product cards or product details. Saved items are available from your profile and wishlist."
  },
  {
    keywords: ["discount", "promo", "coupon", "code", "offer"],
    intent: "discount_help",
    reply:
      "Active offers are visible on products and the shop filters. Coupon codes can be entered during checkout."
  },
  {
    keywords: ["loyalty", "points", "reward"],
    intent: "loyalty_help",
    reply:
      "Loyalty points are shown in your profile. Eligible points can be redeemed during checkout when loyalty settings allow it."
  },
  {
    keywords: ["hello", "hi", "hey", "good morning", "good evening", "greetings", "kohomada"],
    intent: "greeting",
    reply:
      "Hello! How can the pharmacy team help you today? You can ask about products, prices, stock, orders, prescriptions, delivery, or store contact details."
  },
  {
    keywords: ["thank", "thanks", "thx", "hari"],
    intent: "gratitude",
    reply:
      "You're welcome. Ask anything else about products, delivery, orders, or prescription upload."
  }
];

const MOST_LIKELY_MEDICAL = /\b(pregnant|antibiotic|diagnosis|dosage|milligram|take.+pill|take.+tablet|will this help|should i take|medicine for)\b/i;
const PRODUCT_DISCOVERY = /\b(price|gana|kiyad|kiyada|kiyd|rs|stock|available|thiyen|tiyen|tiyan|warga|types|category|categories|brand|vitamin|products?|sell|have|list)\b/i;
const PRICE_INTENT = /\b(price|gana|kiyad|kiyada|kiyd|rs|cost|rate)\b/i;
const STOCK_INTENT = /\b(stock|available|thiyen|tiyen|tiyan|out of stock|have)\b/i;
const LIST_INTENT = /\b(warga|types|category|categories|brands?|monawad|mona|list|products?)\b/i;
const DELIVERY_INTENT = /\b(delivery|deliver|shipping|gedara|area|fee|charge)\b/i;
const LOCATION_INTENT = /\b(location|address|koheda|where|map|phone|contact|whatsapp|call)\b/i;
const STAFF_INTENT = /\b(doctor|doctors|pharmacist|staff|license|consultation)\b/i;
const QUERY_STOPWORDS = new Set([
  "price", "gana", "kiyad", "rs", "cost", "rate", "stock", "available", "thiyen", "tiyen", "tiyan",
  "warga", "types", "category", "categories", "brand", "products", "product", "sell", "have", "list",
  "mona", "monawad", "eka", "ekak", "wlt", "walata", "wala", "me", "mata", "mt"
]);

export function buildAutoReply(message = "", knowledge = {}) {
  if (!message || !message.trim()) {
    return { intent: "empty", reply: "Write a message above and press send. The pharmacy team will reply shortly.", safetyEscalation: false };
  }

  const normalized = normalize(message);
  const productDiscovery = PRODUCT_DISCOVERY.test(normalized);

  const looksMedical = (
    MOST_LIKELY_MEDICAL.test(message)
    || MEDICAL_KEYWORDS.some((kw) => normalized.includes(normalize(kw)))
    || MEDICAL_PHRASES.some((rx) => rx.test(message))
  );

  if (looksMedical) {
    return {
      intent: "medical_review_required",
      priority: "high",
      safetyEscalation: true,
      reply:
        "We cannot give automatic diagnosis, dosage advice, or medicine recommendations. A pharmacist from our team will review your question and respond as soon as possible. Please continue this chat if you need to share more details or a prescription image."
    };
  }

  const operationsReply = buildOperationsReply(normalized, knowledge);
  const explicitOperationsIntent = DELIVERY_INTENT.test(normalized) || LOCATION_INTENT.test(normalized) || STAFF_INTENT.test(normalized);
  if (operationsReply && explicitOperationsIntent) return operationsReply;

  const productReply = buildProductReply(normalized, knowledge, { productDiscovery });
  if (productReply) return productReply;

  if (operationsReply) return operationsReply;

  for (const faq of FAQ) {
    if (faq.keywords.some((kw) => normalized.includes(normalize(kw)))) {
      return { intent: faq.intent, priority: "normal", safetyEscalation: false, reply: faq.reply };
    }
  }

  return {
    intent: "general_support",
    priority: "normal",
    safetyEscalation: false,
    reply:
      "I can help with product prices, stock, brands, delivery, pickup, store contact details, prescription upload, and order support. Share the product name or your question and I will try to match it. Medical advice is always sent for pharmacist review."
  };
}

function buildProductReply(normalized, knowledge, { productDiscovery = false } = {}) {
  const products = Array.isArray(knowledge.products) ? knowledge.products : [];
  const categories = Array.isArray(knowledge.categories) ? knowledge.categories : [];
  if (!products.length && !categories.length) return null;
  const productScoreThreshold = productDiscovery ? 50 : 72;

  const matches = products
    .map((product) => ({ product, score: scoreProduct(normalized, product) }))
    .filter((item) => item.score >= productScoreThreshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  const categoryMatches = categories
    .map((category) => ({ category, score: fuzzyScore(normalized, category.name || "") }))
    .filter((item) => item.score >= 45)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (matches.length) {
    const lines = matches.map(({ product }) => {
      const price = typeof product.price === "number" ? `Rs. ${product.price.toLocaleString("en-US")}` : "price not set";
      const stock = product.stockStatus || (product.stockQuantity > 0 ? "Available" : "Check with pharmacy");
      const prescription = product.isPrescriptionRequired ? " Prescription review required." : "";
      return `${product.name} - ${price} - ${stock}.${prescription}`;
    });

    if (PRICE_INTENT.test(normalized)) {
      return {
        intent: "product_price",
        priority: "normal",
        safetyEscalation: false,
        matches: matches.map((item) => item.product._id || item.product.id).filter(Boolean),
        reply: `I found these matching product prices:\n${lines.join("\n")}\n\nPlease open the product page before ordering, because final stock and prescription review can apply.`
      };
    }

    if (STOCK_INTENT.test(normalized)) {
      return {
        intent: "product_stock",
        priority: "normal",
        safetyEscalation: false,
        matches: matches.map((item) => item.product._id || item.product.id).filter(Boolean),
        reply: `Here is the current stock match:\n${lines.join("\n")}\n\nIf an item is out of stock, use Request Availability so the team can notify you.`
      };
    }

    return {
      intent: "product_match",
      priority: "normal",
      safetyEscalation: false,
      matches: matches.map((item) => item.product._id || item.product.id).filter(Boolean),
      reply: `This is probably what you meant:\n${lines.join("\n")}\n\nI matched by product name, brand, category, and common spelling variations.`
    };
  }

  if ((PRICE_INTENT.test(normalized) || STOCK_INTENT.test(normalized)) && meaningfulTokens(normalized).length) {
    return {
      intent: "product_not_found",
      priority: "normal",
      safetyEscalation: false,
      reply:
        "I could not find a matching product in the current catalog. Please check the spelling, try the brand or full product name, or ask staff in chat to confirm availability."
    };
  }

  if (categoryMatches.length || LIST_INTENT.test(normalized)) {
    const vitaminProducts = products.filter((product) => normalize(product.name || product.category?.name || "").includes("vitamin")).slice(0, 6);
    const categoryNames = categoryMatches.length
      ? categoryMatches.map((item) => item.category.name)
      : categories.slice(0, 8).map((category) => category.name);
    const sampleProducts = vitaminProducts.length ? vitaminProducts : products.slice(0, 6);

    return {
      intent: "product_catalog",
      priority: "normal",
      safetyEscalation: false,
      reply:
        `Available categories include: ${categoryNames.join(", ") || "Wellness, Baby Care, Personal Care, First Aid"}.\n` +
        `Popular matching products: ${sampleProducts.map((product) => product.name).join(", ") || "open Shop to view current items"}.\n\nUse the Shop filters for category, brand, price, and stock.`
    };
  }

  return null;
}

function buildOperationsReply(normalized, knowledge) {
  const branch = knowledge.branch || {};
  const delivery = knowledge.delivery || {};

  if (LOCATION_INTENT.test(normalized)) {
    const contact = [
      branch.address ? `Address: ${branch.address}` : "",
      branch.phone ? `Phone: ${branch.phone}` : "",
      branch.email ? `Email: ${branch.email}` : "",
      branch.socialLinks?.whatsapp ? `WhatsApp: ${branch.socialLinks.whatsapp}` : "",
      branch.status ? `Store status: ${branch.status}` : ""
    ].filter(Boolean);

    return {
      intent: "store_contact",
      priority: "normal",
      safetyEscalation: false,
      reply: contact.length
        ? `${branch.storeName || "Premium Pharmacy"} contact details:\n${contact.join("\n")}`
        : "Store contact details are available on the Contact page. You can also continue this chat for human support."
    };
  }

  if (DELIVERY_INTENT.test(normalized)) {
    const areas = Array.isArray(delivery.areas) ? delivery.areas.filter((area) => area.active !== false).slice(0, 6) : [];
    const areaText = areas.length
      ? `Delivery areas include: ${areas.map((area) => `${area.name}${typeof area.fee === "number" ? ` - Rs. ${area.fee}` : ""}`).join(", ")}.`
      : "Delivery fee is calculated at checkout.";
    const freeText = delivery.freeDeliveryAbove ? ` Free delivery applies above Rs. ${delivery.freeDeliveryAbove}.` : "";
    return {
      intent: "delivery_info",
      priority: "normal",
      safetyEscalation: false,
      reply: `${areaText}${freeText} Store pickup is also available when enabled.`
    };
  }

  if (STAFF_INTENT.test(normalized)) {
    return {
      intent: "pharmacist_support",
      priority: "normal",
      safetyEscalation: false,
      reply:
        "Licensed pharmacist/admin staff review prescriptions, product questions, and consultation requests. You can request a consultation from your profile. I cannot provide diagnosis, dosage, or automatic medicine recommendations."
    };
  }

  return null;
}

function scoreProduct(query, product) {
  const fields = [
    product.name,
    product.brand,
    product.category?.name,
    ...(Array.isArray(product.tags) ? product.tags : []),
    ...(Array.isArray(product.keywords) ? product.keywords : [])
  ].filter(Boolean);

  const queryTokens = meaningfulTokens(query);
  const text = normalize(fields.join(" "));
  const textTokens = new Set(text.split(" ").filter(Boolean));
  const queryPhrase = queryTokens.join(" ");
  const exactPhraseBonus = queryPhrase && text.includes(queryPhrase) ? 80 : 0;
  const exactTokenScore = queryTokens.length
    ? (queryTokens.filter((token) => textTokens.has(token)).length / queryTokens.length) * 96
    : 0;
  const fuzzy = Math.max(...fields.map((field) => fuzzyScore(queryTokens.join(" ") || query, field)), 0);

  return Math.max(fuzzy, exactTokenScore, exactPhraseBonus);
}

function fuzzyScore(query, target) {
  const q = normalize(query);
  const t = normalize(target);
  if (!q || !t) return 0;
  if (q.length >= 3 && t.length >= 3 && (q.includes(t) || t.includes(q))) return 100;

  const qTokens = meaningfulTokens(q);
  const tTokens = t.split(" ").filter((token) => token.length > 1);
  if (!qTokens.length || !tTokens.length) return 0;
  const overlap = qTokens.filter((token) => tTokens.some((targetToken) => targetToken.includes(token) || token.includes(targetToken))).length;
  const overlapScore = (overlap / Math.max(qTokens.length, 1)) * 82;

  const editScores = qTokens.map((token) => {
    const best = Math.min(...tTokens.map((targetToken) => levenshtein(token, targetToken)));
    const maxLen = Math.max(token.length, ...tTokens.map((targetToken) => targetToken.length), 1);
    return Math.max(0, 1 - best / maxLen) * 72;
  });
  const editScore = editScores.length ? Math.max(...editScores) : 0;

  return Math.max(overlapScore, editScore);
}

function meaningfulTokens(value = "") {
  return normalize(value)
    .split(" ")
    .filter((token) => token && !QUERY_STOPWORDS.has(token) && token.length > 1);
}

function normalize(value = "") {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(vit c|vitamin c|v c)\b/g, "vitamin c")
    .replace(/\b(prce|pric|prise|pricee)\b/g, "price")
    .replace(/\b(delivary|delevery)\b/g, "delivery")
    .replace(/\b(thiyenawa|tiyenawa|thiyenne|tiynne|tiynawada|thiyenawada)\b/g, "thiyen")
    .replace(/\b(kiyada|kiyda|kiyd|keeyada)\b/g, "kiyad")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a) return b.length;
  if (!b) return a.length;

  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }

  return dp[a.length][b.length];
}
