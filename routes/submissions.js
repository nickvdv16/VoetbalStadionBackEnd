const express = require("express");
const mongoose = require("mongoose");
const Submission = require("../models/Submission");
const correctAnswers = require("../config/correctAnswers");

const answerFields = [
  "carTripsAroundTheWorld",
  "oneWayFlightsBrusselsToNewYork",
  "hotShowers",
  "trees",
  "fullSmartphoneCharges",
];

const router = express.Router();

function isPlainObject(value) {
  return value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.getPrototypeOf(value) === Object.prototype;
}

function hasExactKeys(value, expectedKeys) {
  const actualKeys = Object.keys(value);
  return actualKeys.length === expectedKeys.length
    && expectedKeys.every((key) => Object.hasOwn(value, key));
}

function isValidSubmission(body) {
  if (!isPlainObject(body) || !hasExactKeys(body, ["answers"])) {
    return false;
  }

  const { answers } = body;
  if (!isPlainObject(answers) || !hasExactKeys(answers, answerFields)) {
    return false;
  }

  return answerFields.every((field) => (
    typeof answers[field] === "number"
      && Number.isSafeInteger(answers[field])
      && answers[field] >= 0
  ));
}

router.post("/", async (req, res, next) => {
  if (!isValidSubmission(req.body)) {
    return res.status(400).json({
      error: { message: "Invalid submission." },
    });
  }

  try {
    const submission = await Submission.create(req.body.answers);
    const answers = Object.fromEntries(
      answerFields.map((field) => [field, submission[field]]),
    );

    return res.status(201).json({
      data: {
        id: submission.id,
        answers,
        createdAt: submission.createdAt,
      },
    });
  } catch (error) {
    if (
      error instanceof mongoose.Error.ValidationError
      || error instanceof mongoose.Error.CastError
    ) {
      return res.status(400).json({
        error: { message: "Invalid submission." },
      });
    }

    return next(error);
  }
});

router.get("/:id/results", async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isObjectIdOrHexString(id)) {
    return res.status(400).json({
      error: { message: "Invalid submission ID." },
    });
  }

  try {
    const submission = await Submission.findById(id);
    if (!submission) {
      return res.status(404).json({
        error: { message: "Submission not found." },
      });
    }

    const [averages] = await Submission.aggregate([
      {
        $group: {
          _id: null,
          ...Object.fromEntries(
            answerFields.map((field) => [field, { $avg: `$${field}` }]),
          ),
        },
      },
    ]);

    if (!averages) {
      throw new Error("Submission averages were not returned.");
    }

    const results = Object.fromEntries(
      answerFields.map((field) => [
        field,
        {
          submittedValue: submission[field],
          averageValue: averages[field],
          correctValue: correctAnswers[field],
        },
      ]),
    );

    return res.status(200).json({ data: results });
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
