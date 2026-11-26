// R4 - AI keyword expansion for TU Marketplace
async function expandTerms(queries, client = null) {
  // No API key: the recommendation feature will use the original searches.
  if (!process.env.OPENAI_API_KEY) return null;

  try {
    if (!Array.isArray(queries) || queries.length === 0 ||
        !queries.every((query) => typeof query === "string")) {
      return null;
    }

    // The real OpenAI client is only needed when no test client is provided.
    const openai = client || new (require("openai"))({
      apiKey: process.env.OPENAI_API_KEY,
    });

    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-6-luna",
      reasoning: { effort: "low" },
      max_output_tokens: 200,
      instructions: "Expand college student marketplace search queries into up to 15 relevant keywords for finding secondhand products. For broad categories, include specific products and common subcategories. For specific products, include synonyms, alternative names, and closely related accessories. For example, sports may expand to basketball, soccer, football, tennis, and gym equipment. Prioritize terms likely to appear in listing titles or descriptions. Avoid unrelated or overly generic keywords and duplicates. Return JSON only. No user details or product listings.",
      input: JSON.stringify(queries),
      text: {
        format: {
          type: "json_schema",
          name: "search_terms",
          strict: true,
          schema: {
            type: "object",
            properties: {
              terms: { type: "array", items: { type: "string" } },
            },
            required: ["terms"],
            additionalProperties: false,
          },
        },
      },
    }, { timeout: 8000, maxRetries: 1 });

    if (response.status && response.status !== "completed") return null;
    if (!response.output_text) return null;

    const result = JSON.parse(response.output_text);
    if (!Array.isArray(result.terms) ||
        !result.terms.every((term) => typeof term === "string")) {
      return null;
    }

    return result.terms.slice(0, 15);
  } catch (error) {
    // Log only the error type, never credentials or request details.
    console.warn("AI request failed:", error.status || error.name || "unknown");
    return null;
  }
}

module.exports = { expandTerms };
