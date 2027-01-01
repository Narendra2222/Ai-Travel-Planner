const GENERIC_HEADINGS = new Set([
  'overview',
  'summary',
  'tips',
  'travel tips',
  'quick tips',
  'highlights',
  'budget',
  'estimated budget',
  'cost breakdown',
  'weather',
  'best time',
  'best season',
  'where to stay',
  'hotels',
  'stays',
  'food',
  'local food',
  'where to eat',
  'restaurants',
  'itinerary',
  'day',
  'day 1',
  'day 2',
  'day 3',
  'getting around',
  'transport',
  'route',
  'safety',
  'packing',
  'conclusion',
  'notes',
  'nearby',
  'nearby places',
  'top places',
  'must visit',
  'quick summary',
  'next steps',
]);

function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isSimilarToHistory(candidate, askedNorms) {
  const c = normalizeText(candidate);
  if (!c) return true;
  return askedNorms.some((a) => {
    if (a === c) return true;
    const cWords = c.split(' ').filter((w) => w.length > 3);
    if (cWords.length < 2) return false;
    const overlap = cWords.filter((w) => a.includes(w)).length;
    return overlap / cWords.length >= 0.78;
  });
}

function extractPlaceFromText(userText, replyText, fallbackDest = '') {
  if (fallbackDest && String(fallbackDest).trim().length >= 2) {
    return String(fallbackDest).trim();
  }

  const user = String(userText || '');
  const prepoMatch = user.match(
    /\b(?:to|in|for|visit|near|around|explore|about|guide(?:\s+for|\s+to)?|trip\s+to|plan\s+for)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})/
  );
  if (prepoMatch) {
    const candidate = prepoMatch[1]
      .replace(/\b(India|Trip|Guide|Travel|Budget|Itinerary|Weather|Hotels|Food|Days?|Pack|Packing|Visit|Save|Book|Eat|Stay|Rupees|Advance|General)\b/gi, '')
      .trim();
    if (candidate.length >= 3 && !GENERIC_HEADINGS.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  // Also catch patterns like "3-day Goa trip", "Jaipur food & heritage", "Kyoto itinerary"
  const beforeTopicMatch = user.match(
    /\b([A-Z][a-zA-Z]{2,}(?:\s+[A-Z][a-zA-Z]{2,})?)\s+(?:trip|itinerary|guide|tour|budget|hotels?|stays?|food|weather|beaches?|temples?|places|highlights)\b/
  );
  if (beforeTopicMatch) {
    const candidate = beforeTopicMatch[1]
      .replace(/^(Best|Top|Complete|Plan|Cheap|Budget|Family|Solo|Weekend)\s+/i, '')
      .trim();
    if (candidate.length >= 3 && !GENERIC_HEADINGS.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  const reply = String(replyText || '');
  const headingMatches = reply.match(/^#{1,3}\s+([^\n#]{3,42})/gm) || [];
  for (const raw of headingMatches) {
    const cleaned = raw
      .replace(/^#{1,3}\s+/, '')
      .replace(/[^\w\s,'-]/g, '')
      .replace(/\b(Travel Guide|Complete Guide|Itinerary|Overview|Guide for|Trip to|Day\s*\d+)\b/gi, '')
      .replace(/^[:\-\s]+|[:\-\s]+$/g, '')
      .trim();
    if (
      cleaned.length >= 3 &&
      cleaned.length <= 28 &&
      /^[A-Z]/.test(cleaned) &&
      !GENERIC_HEADINGS.has(cleaned.toLowerCase()) &&
      cleaned.split(/\s+/).length <= 3
    ) {
      return cleaned;
    }
  }

  return '';
}

function detectCoveredTopics(userText, replyText) {
  const userLow = String(userText || '').toLowerCase();
  const combined = `${userLow} ${String(replyText || '').slice(0, 700).toLowerCase()}`;
  const set = new Set();
  if (/\b(budget|cost|inr|₹|price|expense|cheap|under\s+\d)/i.test(userLow)) set.add('budget');
  if (/\b(food|eat|restaurant|cafe|cuisine|street food|veg|thali|dish)/i.test(userLow)) set.add('food');
  if (/\b(hotel|stay|resort|hostel|lodge|room|accommodation)/i.test(userLow)) set.add('stays');
  if (/\b(itinerary|day-by-day|day 1|day wise|schedule|3-day|2-day|4-day|5-day)/i.test(combined)) set.add('itinerary');
  if (/\b(weather|season|monsoon|best time|rain|temperature)/i.test(userLow)) set.add('weather');
  if (/\b(nearby|day trip|around|close to|excursion|nearest)/i.test(userLow)) set.add('nearby');
  if (/\b(route|train|flight|bus|transport|drive|distance|reach)/i.test(userLow)) set.add('route');
  if (/\b(temple|darshan|shrine|pilgrim|aarti|puja)/i.test(combined)) set.add('temple');
  if (/\b(beach|sunset|coast|water\s*sport|island)/i.test(combined)) set.add('beach');
  if (/\b(shop|market|bazaar|souvenir)/i.test(userLow)) set.add('shopping');
  if (/\b(pack|packing|clothes|dress code|checklist)/i.test(userLow)) set.add('packing');
  if (/\b(safety|safe|scam|solo|women)/i.test(userLow)) set.add('safety');
  return set;
}

/**
 * Generates up to 4 relevant follow-up topics tailored to the active place and
 * what the user has already discussed, so users can effortlessly continue planning.
 */
export function buildContextualFollowups({ messages = [], destHint = '' } = {}) {
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  if (!lastAssistant) return [];

  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const askedNorms = messages
    .filter((m) => m.role === 'user')
    .map((m) => normalizeText(m.content));

  const ctx = lastAssistant.context || {};
  const place = extractPlaceFromText(
    lastUser?.content,
    lastAssistant.content,
    ctx.destination || destHint
  );
  const covered = detectCoveredTopics(lastUser?.content, lastAssistant.content);
  const catLow = String(ctx.category || '').toLowerCase();

  const candidates = [];
  const seen = new Set();
  const push = (label) => {
    const clean = String(label || '').replace(/\s+/g, ' ').trim();
    if (!clean || clean.length < 8) return;
    const norm = normalizeText(clean);
    if (!norm || seen.has(norm) || isSimilarToHistory(clean, askedNorms)) return;
    seen.add(norm);
    candidates.push(clean);
  };

  // 1. Prefer real-time LLM-generated follow-ups attached directly to this assistant message
  if (Array.isArray(lastAssistant.suggested_followups)) {
    lastAssistant.suggested_followups.forEach(push);
  }
  if (candidates.length < 4 && Array.isArray(ctx.suggested_followups)) {
    ctx.suggested_followups.forEach(push);
  }

  // 2. Smart place-aware continuations based on uncovered aspects of this place
  if (place) {
    if (covered.has('temple') || /heritage|spiritual|temple|pilgrim/.test(catLow)) {
      push(`Best darshan timings & dress code in ${place}`);
      push(`Nearest sacred places & day trips from ${place}`);
    }
    if (covered.has('beach') || /beach|island|coast/.test(catLow)) {
      push(`Best quiet beaches & sunset spots in ${place}`);
      push(`Water sports & scooter rental costs in ${place}`);
    }
    if (!covered.has('itinerary')) {
      const days = ctx.days || ctx.ideal_days || 3;
      push(`${days}-day ${place} itinerary with realistic timings`);
    }
    if (!covered.has('budget')) {
      push(`Realistic INR budget breakdown for ${place}`);
    }
    if (!covered.has('food')) {
      push(`Must-try local food & best restaurants in ${place}`);
    }
    if (!covered.has('stays')) {
      push(`Best areas & budget-to-luxury stays in ${place}`);
    }
    if (!covered.has('nearby')) {
      push(`Best nearby places & day trips from ${place}`);
    }
    if (!covered.has('route')) {
      push(`How to reach ${place} & best local transport`);
    }
    if (!covered.has('weather')) {
      push(`Best season & packing checklist for ${place}`);
    }
    if (!covered.has('shopping')) {
      push(`Famous local markets & things to buy in ${place}`);
    }
    if (!covered.has('safety')) {
      push(`Practical tips & common mistakes to avoid in ${place}`);
    }
  } else {
    // 3. Topic-aware continuations when no specific city/place was named
    if (!covered.has('budget')) push('Compare budget vs mid-range trip costs in INR');
    if (!covered.has('itinerary')) push('Suggest 3 best weekend trips for this season');
    if (!covered.has('packing')) push('Create a smart travel packing checklist');
    if (!covered.has('safety')) push('Essential safety & booking tips for first-timers');
    push('Recommend hidden gems with fewer crowds');
    push('Best scenic train journeys in India');
  }

  return candidates.slice(0, 4);
}
