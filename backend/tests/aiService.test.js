const test = require("node:test");
const assert = require("node:assert/strict");
const { expandTerms } = require("../src/services/aiService");

function fakeClient(output, status = "completed") {
  return {
    responses: {
      create: async (request, options) => {
        assert.deepEqual(JSON.parse(request.input), ["desk lamp"]);
        assert.equal(request.model, "gpt-6-luna");
        assert.equal(request.reasoning.effort, "low");
        assert.equal(request.max_output_tokens, 200);
        assert.equal(options.timeout, 8000);
        assert.equal(options.maxRetries, 1);
        assert.equal(request.text.format.type, "json_schema");
        return { status, output_text: output };
      },
    },
  };
}

const oldKey = process.env.OPENAI_API_KEY;
const oldModel = process.env.OPENAI_MODEL;

test("no API key returns null without calling OpenAI", async () => {
  delete process.env.OPENAI_API_KEY;
  const client = { responses: { create() { throw new Error("Should not call"); } } };
  assert.equal(await expandTerms(["desk lamp"], client), null);
});

test("valid response returns keywords, without sending user details", async () => {
  process.env.OPENAI_API_KEY = "test-only";
  delete process.env.OPENAI_MODEL;
  const result = await expandTerms(["desk lamp"], fakeClient('{"terms":["lamp","light","led"]}'));
  assert.deepEqual(result, ["lamp", "light", "led"]);
});

test("bad JSON and refusal return null", async () => {
  process.env.OPENAI_API_KEY = "test-only";
  assert.equal(await expandTerms(["desk lamp"], fakeClient("not json")), null);
  assert.equal(await expandTerms(["desk lamp"], fakeClient("")), null);
});

test("API errors return null", async () => {
  process.env.OPENAI_API_KEY = "test-only";
  for (const status of [401, 429, 500]) {
    const client = { responses: { async create() { throw { status }; } } };
    assert.equal(await expandTerms(["desk lamp"], client), null);
  }
});

test("timeout returns null", async () => {
  process.env.OPENAI_API_KEY = "test-only";
  const client = { responses: { async create() { throw { name: "APIConnectionTimeoutError" }; } } };
  assert.equal(await expandTerms(["desk lamp"], client), null);
});

test.after(() => {
  if (oldKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = oldKey;
  if (oldModel === undefined) delete process.env.OPENAI_MODEL;
  else process.env.OPENAI_MODEL = oldModel;
});
