const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../app");
const Submission = require("../models/Submission");

const answerFields = [
  "carTripsAroundTheWorld",
  "oneWayFlightsBrusselsToNewYork",
  "hotShowers",
  "trees",
  "fullSmartphoneCharges",
];

const answers = {
  carTripsAroundTheWorld: 50,
  oneWayFlightsBrusselsToNewYork: 250,
  hotShowers: 125000,
  trees: 5000,
  fullSmartphoneCharges: 80000,
};

const zeroAnswers = Object.fromEntries(answerFields.map((field) => [field, 0]));

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.once("listening", resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!server) {
    return;
  }

  await new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
    server.closeAllConnections();
  });
});

function mockSubmissionCreate(t, create) {
  const originalCreate = Submission.create;
  Submission.create = create;
  t.after(() => {
    Submission.create = originalCreate;
  });
}

function postJson(body) {
  return fetch(`${baseUrl}/api/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function postRaw(body) {
  return fetch(`${baseUrl}/api/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });
}

test("stores a valid submission and returns its generated timestamp", async (t) => {
  const createdAt = new Date("2026-12-27T12:00:00.000Z");
  let storedAnswers;

  mockSubmissionCreate(t, async (values) => {
    storedAnswers = values;
    return { ...values, id: "submission-id", createdAt };
  });

  const response = await postJson({ answers });

  assert.equal(response.status, 201);
  assert.deepEqual(storedAnswers, answers);
  assert.deepEqual(await response.json(), {
    data: {
      id: "submission-id",
      answers,
      createdAt: createdAt.toISOString(),
    },
  });
});

test("accepts zero for all answers", async (t) => {
  mockSubmissionCreate(t, async (values) => ({
    ...values,
    id: "zero-submission",
    createdAt: new Date("2026-12-27T12:00:00.000Z"),
  }));

  const response = await postJson({ answers: zeroAnswers });

  assert.equal(response.status, 201);
  assert.deepEqual((await response.json()).data.answers, zeroAnswers);
});

test("rejects missing and unexpected fields before persistence", async (t) => {
  let createCalls = 0;
  mockSubmissionCreate(t, async () => {
    createCalls += 1;
    throw new Error("Submission.create must not be called for invalid input.");
  });

  const invalidBodies = [
    {},
    { answers: {} },
    { answers: { ...answers, trees: undefined } },
    { answers, createdAt: "2026-12-27T12:00:00.000Z" },
    { answers: { ...answers, extra: 1 } },
  ];

  for (const body of invalidBodies) {
    const response = await postJson(body);

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: { message: "Invalid submission." },
    });
  }

  assert.equal(createCalls, 0);
});

test("rejects invalid answer types and values before persistence", async (t) => {
  let createCalls = 0;
  mockSubmissionCreate(t, async () => {
    createCalls += 1;
    throw new Error("Submission.create must not be called for invalid input.");
  });

  const invalidAnswers = [
    { ...answers, carTripsAroundTheWorld: "50" },
    { ...answers, oneWayFlightsBrusselsToNewYork: true },
    { ...answers, hotShowers: null },
    { ...answers, trees: 1.5 },
    { ...answers, fullSmartphoneCharges: -1 },
    { ...answers, trees: Number.MAX_SAFE_INTEGER + 1 },
  ];

  for (const invalid of invalidAnswers) {
    const response = await postJson({ answers: invalid });

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: { message: "Invalid submission." },
    });
  }

  assert.equal(createCalls, 0);
});

test("returns JSON errors for malformed and oversized request bodies", async () => {
  const malformedResponse = await postRaw("{");

  assert.equal(malformedResponse.status, 400);
  assert.deepEqual(await malformedResponse.json(), {
    error: { message: "Invalid JSON request body." },
  });

  const oversizedBody = JSON.stringify({
    answers,
    extra: "x".repeat(10500),
  });
  const oversizedResponse = await postRaw(oversizedBody);

  assert.equal(oversizedResponse.status, 413);
  assert.deepEqual(await oversizedResponse.json(), {
    error: { message: "Request body exceeds the 10 KB limit." },
  });
});

test("returns a generic 500 response when persistence fails", async (t) => {
  const internalDetail = "Database rejected mongodb://user:password@example.test/quiz password=private";
  const loggedErrors = [];
  const originalConsoleError = console.error;
  const mongoError = new Error(internalDetail);
  mongoError.name = "MongoServerError";
  mongoError.code = 11000;
  mongoError.codeName = "DuplicateKey";

  console.error = (...values) => {
    loggedErrors.push(values);
  };
  t.after(() => {
    console.error = originalConsoleError;
  });
  mockSubmissionCreate(t, async () => {
    throw mongoError;
  });

  const response = await postJson({ answers });
  const responseText = await response.text();

  assert.equal(response.status, 500);
  assert.deepEqual(JSON.parse(responseText), {
    error: { message: "Internal server error." },
  });
  assert.equal(responseText.includes(internalDetail), false);
  assert.deepEqual(loggedErrors, [[
    "MongoDB server error:",
    {
      code: 11000,
      codeName: "DuplicateKey",
      message: "Database rejected [REDACTED_MONGODB_URI] password=[REDACTED]",
    },
  ]]);
});

test("preserves the health endpoint", async () => {
  const response = await fetch(`${baseUrl}/api/health`);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});
