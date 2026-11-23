
const express = require("express");
const router = express.Router();

router.post("/", async (req, res) => {
  try {
    const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
    const category = req.body?.category ?? null;

    if (typeof query !== "string" || query.length < 2 || query.length > 200) {
      return res.status(400).json({
        error: {
          code: "VALIDATION_ERROR",
          message: "Search must be 2 to 200 characters."
        }
      });
    }

    let categoryId = null;

    if (category !== null) {
      const { data, error } = await req.db
        .from("categories")
        .select("category_id")
        .eq("name", category)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        return res.status(400).json({
          error: {
            code: "VALIDATION_ERROR",
            message: "Invalid category."
          }
        });
      }

      categoryId = data.category_id;
    }

    const { data: lastSearch, error: readError } = await req.db
      .from("search_history")
      .select("query_text, searched_at")
      .eq("user_id", req.user.id)
      .order("searched_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (readError) throw readError;

    if (lastSearch) {
      const same = lastSearch.query_text.toLowerCase() === query.toLowerCase();
      const recent = Date.now() - new Date(lastSearch.searched_at).getTime() < 600000;

      if (same && recent) {
        return res.status(200).json({ recorded: false });
      }
    }

    const { error } = await req.db.from("search_history").insert({
      user_id: req.user.id,
      query_text: query,
      category_id: categoryId
    });

    if (error) throw error;

    return res.status(201).json({ recorded: true });

  } catch (error) {
    console.error("Search history error");

    return res.status(500).json({
      error: {
        code: "INTERNAL",
        message: "Could not save search."
      }
    });
  }
});

module.exports = router;
