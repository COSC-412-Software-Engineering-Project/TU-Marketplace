const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

let route;
let recommendationResult;

const code = fs.readFileSync(
  path.join(__dirname, "../src/routes/recommendations.js"), "utf8"
);

vm.runInNewContext(code, {
  require(name) {
    if (name === "express") return {
      Router: () => ({ get: (path, handler) => { route = handler; } })
    };
    if (name === "../services/recommendationService") return {
      getRecommendations: async (db, id, limit) => recommendationResult(db, id, limit)
    };
    throw new Error("Unexpected module: " + name);
  },
  module: { exports: {} },
  console,
});

async function callRoute(limit) {
  const req = { query: limit === undefined ? {} : { limit }, db: {}, user: { id: "student-1" } };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(data) { this.data = data; return this; }
  };
  await route(req, res);
  return res;
}

test("GET recommendations returns successful result", async () => {
  recommendationResult = async (db, id, limit) => {
    assert.equal(id, "student-1");
    assert.equal(limit, 20);
    return { state: "no_history", items: [], basedOn: [], expandedTerms: [], message: "Search for something to get recommendations." };
  };
  const res = await callRoute();
  assert.equal(res.statusCode, 200);
  assert.equal(res.data.state, "no_history");
});

test("GET recommendations accepts fallback as HTTP 200", async () => {
  recommendationResult = async () => ({ state: "fallback", items: [1] });
  const res = await callRoute("5");
  assert.equal(res.statusCode, 200);
  assert.equal(res.data.state, "fallback");
});

test("GET recommendations rejects invalid limit", async () => {
  recommendationResult = async () => { throw new Error("should not call"); };
  const res = await callRoute("51");
  assert.equal(res.statusCode, 400);
  assert.equal(res.data.error.code, "VALIDATION_ERROR");
});

test("GET recommendations returns internal error only for service failure", async () => {
  recommendationResult = async () => { throw new Error("db down"); };
  const res = await callRoute();
  assert.equal(res.statusCode, 500);
  assert.equal(res.data.error.code, "INTERNAL");
});
