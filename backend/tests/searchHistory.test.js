
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

let saveSearch;

const code = fs.readFileSync(
  path.join(__dirname, "../src/routes/searchHistory.js"),
  "utf8"
);

vm.runInNewContext(code, {
  require: () => ({
    Router: () => ({
      post: (url, fn) => { saveSearch = fn; }
    })
  }),
  module: { exports: {} },
  console,
  Date
});

function fakeDb(lastSearch = null) {
  const db = { saved: [] };

  db.from = (table) => {
    const query = {
      select: () => query,
      eq: () => query,
      order: () => query,
      limit: () => query,
      maybeSingle: async () => ({
        data: table === "categories"
          ? { category_id: 4 }
          : lastSearch,
        error: null
      }),
      insert: async (row) => {
        db.saved.push(row);
        return { error: null };
      }
    };

    return query;
  };

  return db;
}

async function send(body, db) {
  const res = {
    status(code) {
      this.code = code;
      return this;
    },
    json(data) {
      this.data = data;
      return this;
    }
  };

  await saveSearch({
    body,
    db,
    user: { id: "student-1" }
  }, res);

  return res;
}

test("new search is saved", async () => {
  const db = fakeDb();
  const res = await send(
    { query: " desk lamp ", category: "Dorm Supplies" },
    db
  );

  assert.equal(res.code, 201);
  assert.equal(res.data.recorded, true);
  assert.equal(db.saved[0].query_text, "desk lamp");
});

test("repeated search is skipped", async () => {
  const db = fakeDb({
    query_text: "Desk Lamp",
    searched_at: new Date().toISOString()
  });

  const res = await send({ query: "desk lamp" }, db);

  assert.equal(res.code, 200);
  assert.equal(res.data.recorded, false);
  assert.equal(db.saved.length, 0);
});

test("old search can be saved again", async () => {
  const oldTime = new Date(
    Date.now() - 11 * 60 * 1000
  ).toISOString();

  const db = fakeDb({
    query_text: "desk lamp",
    searched_at: oldTime
  });

  const res = await send({ query: "desk lamp" }, db);

  assert.equal(res.code, 201);
  assert.equal(db.saved.length, 1);
});

test("invalid search is rejected", async () => {
  const db = fakeDb();

  const short = await send({ query: "a" }, db);
  const missing = await send({}, db);

  assert.equal(short.code, 400);
  assert.equal(missing.code, 400);
});
