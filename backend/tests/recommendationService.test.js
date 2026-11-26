
const test = require("node:test");
const assert = require("node:assert/strict");
const { getRecommendations } = require("../src/services/recommendationService");

function fakeDb(searches, listings) {
  const calls = [];

  return {
    calls,
    from(table) {
      const query = {
        select() { return this; },
        eq(field, value) {
          calls.push([table, "eq", field, value]);
          return this;
        },
        neq(field, value) {
          calls.push([table, "neq", field, value]);
          return this;
        },
        gte() { return this; },
        order() { return this; },
        or() { return this; },
        limit() { return this; },
        then(resolve, reject) {
          const data = table === "search_history" ? searches : listings;
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        }
      };

      return query;
    }
  };
}

const lamp = {
  listing_id: 5,
  seller_id: "student-2",
  title: "Desk Lamp",
  description: "Good lamp for studying",
  price: 15,
  category: "Dorm Supplies",
  item_condition: "Good",
  images: ["https://example.com/lamp.jpg"],
  meetup_location: "Cook Library",
  contact_email: null,
  contact_phone: "2025550100",
  status: "Available",
  created_at: "2026-11-20T12:00:00Z",
  updated_at: "2026-11-20T12:00:00Z"
};

test("no searches returns no history", async () => {
  const db = fakeDb([], []);
  const result = await getRecommendations(db, "student-1");

  assert.equal(result.state, "no_history");
  assert.equal(result.items.length, 0);
});

test("AI recommends an item", async () => {
  const db = fakeDb([{ query_text: "desk lamp" }], [lamp]);

  const result = await getRecommendations(
    db, "student-1", 20,
    async () => ["lamp", "light"]
  );

  assert.equal(result.state, "ok");
  assert.equal(result.items[0].title, "Desk Lamp");
  assert.equal(result.items[0].id, "5");
});

test("AI failure uses original searches", async () => {
  const db = fakeDb([{ query_text: "desk lamp" }], [lamp]);

  const result = await getRecommendations(
    db, "student-1", 20,
    async () => null
  );

  assert.equal(result.state, "fallback");
  assert.equal(result.items.length, 1);
});

test("no matching items returns a message", async () => {
  const db = fakeDb([{ query_text: "laptop" }], []);

  const result = await getRecommendations(
    db, "student-1", 20,
    async () => ["computer"]
  );

  assert.equal(result.state, "no_matches");
  assert.equal(result.items.length, 0);
});

test("database query excludes own and sold items", async () => {
  const db = fakeDb([{ query_text: "desk lamp" }], [lamp]);

  await getRecommendations(
    db, "student-1", 20,
    async () => ["lamp"]
  );

  assert.ok(db.calls.some(call =>
    call[0] === "listing_details" &&
    call[1] === "eq" &&
    call[2] === "status" &&
    call[3] === "Available"
  ));

  assert.ok(db.calls.some(call =>
    call[0] === "listing_details" &&
    call[1] === "neq" &&
    call[2] === "seller_id" &&
    call[3] === "student-1"
  ));
});


test("empty AI keywords use fallback", async () => {
  const db = fakeDb([{ query_text: "desk lamp" }], [lamp]);
  const result = await getRecommendations(db, "student-1", 20, async () => []);
  assert.equal(result.state, "fallback");
  assert.equal(result.items.length, 1);
});

test("own and sold listings never appear even if returned by database", async () => {
  const own = { ...lamp, listing_id: 7, seller_id: "student-1" };
  const sold = { ...lamp, listing_id: 8, status: "Sold" };
  const db = fakeDb([{ query_text: "desk lamp" }], [own, sold, lamp]);
  const result = await getRecommendations(db, "student-1", 20, async () => ["lamp"]);
  assert.deepEqual(result.items.map(item => item.id), ["5"]);
});
