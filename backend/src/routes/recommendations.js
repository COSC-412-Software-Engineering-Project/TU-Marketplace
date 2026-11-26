
const express = require("express");
const { getRecommendations } = require("../services/recommendationService");

const router = express.Router();

router.get("/", async (req, res) => {
  const limit = req.query.limit === undefined
    ? 20
    : Number(req.query.limit);

  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Limit must be between 1 and 50."
      }
    });
  }

  try {
    const result = await getRecommendations(
      req.db,
      req.user.id,
      limit
    );

    return res.status(200).json(result);
  } catch (error) {
    console.error("Recommendation database error");

    return res.status(500).json({
      error: {
        code: "INTERNAL",
        message: "Could not load recommendations."
      }
    });
  }
});

module.exports = router;
