const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../app");
const correctAnswers = require("../config/correctAnswers");
const Submission = require("../models/Submission");

const answerFields = [
  "carTripsAroundTheWorld",
  "oneWayFlightsBrusselsToNewYork",
  "hotShowers",
  "trees",
  "fullSmartphoneCharges",
];

const validId = "507f1f77bcf86cd799439011";
const submittedAnswers = {
  carTripsAroundTheWorld: 10,
  oneWayFlightsBrusselsToNewYork: 20,
  hotShowers: 30,
  trees: 40,
  fullSmartphoneCharges: 50,
};
const singleSubmissionAverages = { ...submittedAnswers };
const expectedAggregation = [{
  $group: {
    _id: null,
    carTripsAroundTheWorld: { $avg: "$carTripsAroundTheWorld" },
    oneWayFlightsBrusselsToNewYork: { $avg: "$oneWayFlightsBrusselsToNewYork" },
    hotShowers: { $avg: "$hotShowers" },
    trees: { $avg: "$trees" },
    fullSmartphoneCharges: { $avg: "$fullSmartphoneCharges" },
  },
}];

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

function mockSubmissionQueries(t, { findById, aggregate }) {
  const originalFindById = Submission.findById;
  const originalAggregate = Submission.aggregate;
  Submission.findById = findById;
  Submission.aggregate = aggregate;
  t.after(() => {
    Submission.findById = originalFindById;
    Submission.aggregate = originalAggregate;
  });
}

function getResults(id) {
  return fetch(`${baseUrl}/api/submissions/${id}/results`);
}

test("returns submitted, average, and configured correct values for all five questions", async (t) => {
  const averages = {
    carTripsAroundTheWorld: 10.5,
    oneWayFlightsBrusselsToNewYork: 21,
    hotShowers: 31.5,
    trees: 42,
    fullSmartphoneCharges: 52.5,
  };
  mockSubmissionQueries(t, {
    findById: async (id) => {
      assert.equal(id, validId);
      return { ...submittedAnswers };
    },
    aggregate: async (pipeline) => {
      assert.deepEqual(pipeline, expectedAggregation);
      return [averages];
    },
  });

  const response = await getResults(validId);

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    data: {
      carTripsAroundTheWorld: {
        submittedValue: 10,
        averageValue: 10.5,
        correctValue: correctAnswers.carTripsAroundTheWorld,
      },
      oneWayFlightsBrusselsToNewYork: {
        submittedValue: 20,
        averageValue: 21,
        correctValue: correctAnswers.oneWayFlightsBrusselsToNewYork,
      },
      hotShowers: {
        submittedValue: 30,
        averageValue: 31.5,
        correctValue: correctAnswers.hotShowers,
      },
      trees: {
        submittedValue: 40,
        averageValue: 42,
        correctValue: correctAnswers.trees,
      },
      fullSmartphoneCharges: {
        submittedValue: 50,
        averageValue: 52.5,
        correctValue: correctAnswers.fullSmartphoneCharges,
      },
    },
  });
});

test("averages all stored submissions, including the participant's submission", async (t) => {
  const otherSubmission = {
    carTripsAroundTheWorld: 11,
    oneWayFlightsBrusselsToNewYork: 22,
    hotShowers: 33,
    trees: 44,
    fullSmartphoneCharges: 55,
  };
  const allSubmissions = [submittedAnswers, otherSubmission];
  const averages = Object.fromEntries(
    answerFields.map((field) => [
      field,
      allSubmissions.reduce((sum, submission) => sum + submission[field], 0)
        / allSubmissions.length,
    ]),
  );
  let pipelineReceived;

  mockSubmissionQueries(t, {
    findById: async () => ({ ...submittedAnswers }),
    aggregate: async (pipeline) => {
      pipelineReceived = pipeline;
      return [averages];
    },
  });

  const response = await getResults(validId);
  const { data } = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(pipelineReceived, expectedAggregation);
  assert.equal(pipelineReceived.some((stage) => stage.$match), false);
  assert.equal(data.carTripsAroundTheWorld.averageValue, 10.5);
  assert.equal(data.oneWayFlightsBrusselsToNewYork.averageValue, 21);
  assert.equal(data.hotShowers.averageValue, 31.5);
  assert.equal(data.trees.averageValue, 42);
  assert.equal(data.fullSmartphoneCharges.averageValue, 52.5);
});

test("returns the participant's answers as averages when only one submission exists", async (t) => {
  mockSubmissionQueries(t, {
    findById: async () => ({ ...submittedAnswers }),
    aggregate: async () => [singleSubmissionAverages],
  });

  const response = await getResults(validId);
  const { data } = await response.json();

  assert.equal(response.status, 200);
  for (const field of answerFields) {
    assert.equal(data[field].submittedValue, submittedAnswers[field]);
    assert.equal(data[field].averageValue, submittedAnswers[field]);
    assert.equal(data[field].correctValue, correctAnswers[field]);
  }
});

test("returns zero-valued answers and averages", async (t) => {
  const zeroAnswers = Object.fromEntries(answerFields.map((field) => [field, 0]));
  mockSubmissionQueries(t, {
    findById: async () => ({ ...zeroAnswers }),
    aggregate: async () => [zeroAnswers],
  });

  const response = await getResults(validId);
  const { data } = await response.json();

  assert.equal(response.status, 200);
  for (const field of answerFields) {
    assert.equal(data[field].submittedValue, 0);
    assert.equal(data[field].averageValue, 0);
    assert.equal(data[field].correctValue, correctAnswers[field]);
  }
});

test("rejects invalid submission IDs before querying MongoDB", async (t) => {
  let queryCalls = 0;
  mockSubmissionQueries(t, {
    findById: async () => {
      queryCalls += 1;
    },
    aggregate: async () => {
      queryCalls += 1;
    },
  });

  for (const id of ["not-an-id", "0123456789ab", "507f1f77bcf86cd79943901"]) {
    const response = await getResults(id);

    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      error: { message: "Invalid submission ID." },
    });
  }

  assert.equal(queryCalls, 0);
});

test("returns 404 when the submission ID is valid but unknown", async (t) => {
  let aggregateCalls = 0;
  mockSubmissionQueries(t, {
    findById: async () => null,
    aggregate: async () => {
      aggregateCalls += 1;
      return [];
    },
  });

  const response = await getResults("507f1f77bcf86cd799439012");

  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    error: { message: "Submission not found." },
  });
  assert.equal(aggregateCalls, 0);
});

test("returns a generic 500 response when results aggregation fails", async (t) => {
  const internalDetail = "Aggregation failed at mongodb://user:password@example.test/quiz";
  const mongoError = new Error(internalDetail);
  mongoError.name = "MongoServerError";
  mongoError.code = 123;
  mongoError.codeName = "InternalError";
  const loggedErrors = [];
  const originalConsoleError = console.error;

  console.error = (...values) => {
    loggedErrors.push(values);
  };
  t.after(() => {
    console.error = originalConsoleError;
  });
  mockSubmissionQueries(t, {
    findById: async () => ({ ...submittedAnswers }),
    aggregate: async () => {
      throw mongoError;
    },
  });

  const response = await getResults(validId);
  const responseText = await response.text();

  assert.equal(response.status, 500);
  assert.deepEqual(JSON.parse(responseText), {
    error: { message: "Internal server error." },
  });
  assert.equal(responseText.includes(internalDetail), false);
  assert.deepEqual(loggedErrors, [[
    "MongoDB server error:",
    {
      code: 123,
      codeName: "InternalError",
      message: "Aggregation failed at [REDACTED_MONGODB_URI]",
    },
  ]]);
});
