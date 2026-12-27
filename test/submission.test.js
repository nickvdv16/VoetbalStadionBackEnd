const assert = require("node:assert/strict");
const test = require("node:test");
const Submission = require("../models/Submission");

const answerFields = [
  "carTripsAroundTheWorld",
  "oneWayFlightsBrusselsToNewYork",
  "hotShowers",
  "trees",
  "fullSmartphoneCharges",
];

const zeroAnswers = Object.fromEntries(answerFields.map((field) => [field, 0]));

test("accepts zero answers and adds a creation timestamp", async () => {
  const submission = new Submission(zeroAnswers);

  await submission.validate();
  assert.ok(submission.createdAt instanceof Date);
});

test("accepts the largest JavaScript safe integer", async () => {
  const answers = Object.fromEntries(
    answerFields.map((field) => [field, Number.MAX_SAFE_INTEGER]),
  );

  await new Submission(answers).validate();
});

test("requires all five answers", async () => {
  for (const field of answerFields) {
    const answers = { ...zeroAnswers };
    delete answers[field];

    await assert.rejects(
      new Submission(answers).validate(),
      (error) => Boolean(error.errors[field]),
      `${field} should be required`,
    );
  }
});

test("rejects non-number values instead of allowing Mongoose to cast them", async () => {
  const invalidValues = ["1", true, false, null];

  for (const field of answerFields) {
    for (const value of invalidValues) {
      await assert.rejects(
        new Submission({ ...zeroAnswers, [field]: value }).validate(),
        (error) => Boolean(error.errors[field]),
        `${field} should reject ${String(value)}`,
      );
    }
  }
});

test("rejects negative, fractional, non-finite, and unsafe integer answers", async () => {
  const invalidValues = [
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
  ];

  for (const field of answerFields) {
    for (const value of invalidValues) {
      await assert.rejects(
        new Submission({ ...zeroAnswers, [field]: value }).validate(),
        (error) => Boolean(error.errors[field]),
        `${field} should reject ${String(value)}`,
      );
    }
  }
});
