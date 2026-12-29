const Submission = require("../models/Submission");

const answerFields = [
  "carTripsAroundTheWorld",
  "oneWayFlightsBrusselsToNewYork",
  "hotShowers",
  "trees",
  "fullSmartphoneCharges",
];

async function getCommunityAverages() {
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

  return Object.fromEntries(
    answerFields.map((field) => [field, averages[field]]),
  );
}

module.exports = { answerFields, getCommunityAverages };
