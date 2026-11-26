
const { expandTerms } = require("./aiService");

async function getRecommendations(db, userId, limit = 20, expand = expandTerms) {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const { data: history, error } = await db
    .from("search_history")
    .select("query_text")
    .eq("user_id", userId)
    .gte("searched_at", since.toISOString())
    .order("searched_at", { ascending: false })
    .limit(500);

  if (error) throw error;

  const searches = [...new Set(
    (history || []).map(item => item.query_text.trim().toLowerCase())
  )].slice(0, 10);

  if (searches.length === 0) {
    return {
      state: "no_history",
      basedOn: [],
      expandedTerms: [],
      items: [],
      message: "Search for something to get recommendations."
    };
  }

  let aiTerms = null;

  try {
    aiTerms = await expand(searches);
  } catch {
    aiTerms = null;
  }

  function cleanTerms(values) {
    return [...new Set(
      values
        .filter(value => typeof value === "string")
        .map(value => value.toLowerCase()
          .replace(/[(),%_\\*"]/g, "")
          .trim()
          .slice(0, 40))
        .filter(value => value.length >= 2)
    )].slice(0, 20);
  }

  const aiKeywords = cleanTerms(Array.isArray(aiTerms) ? aiTerms : []);
  const fallback = aiKeywords.length === 0;
  const terms = cleanTerms([...searches, ...aiKeywords]);

  if (terms.length === 0) {
    return {
      state: "no_matches",
      basedOn: searches,
      expandedTerms: [],
      items: [],
      message: "No suggestions match your recent searches yet."
    };
  }

  const filters = terms.flatMap(term => [
    `title.ilike.%${term}%`,
    `description.ilike.%${term}%`
  ]).join(",");

  const { data: listings, error: listingError } = await db
    .from("listing_details")
    .select("*")
    .eq("status", "Available")
    .neq("seller_id", userId)
    .or(filters)
    .limit(500);

  if (listingError) throw listingError;

  // Only recommend items that belong to other students and are still available.
  const ranked = (listings || [])
    .filter(item => item.status === "Available" && item.seller_id !== userId)
    .sort((a, b) => {
    function score(item) {
      const text = `${item.title} ${item.description}`.toLowerCase();
      return terms.filter(term => text.includes(term)).length;
    }

    return score(b) - score(a) ||
      new Date(b.created_at) - new Date(a.created_at);
  });

  const items = ranked.slice(0, Math.min(limit, 50)).map(row => ({
    id: String(row.listing_id),
    sellerId: row.seller_id,
    title: row.title,
    description: row.description,
    price: Number(row.price),
    category: row.category,
    condition: row.item_condition,
    images: row.images || [],
    preferredMeetupLocation: row.meetup_location,
    contactEmail: row.contact_email ?? null,
    contactPhone: row.contact_phone ?? null,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));

  return {
    state: items.length === 0 ? "no_matches" : fallback ? "fallback" : "ok",
    basedOn: searches,
    expandedTerms: terms,
    items,
    message: items.length === 0
      ? "No suggestions match your recent searches yet."
      : fallback
        ? "Showing results for your recent searches."
        : null
  };
}

module.exports = { getRecommendations };
