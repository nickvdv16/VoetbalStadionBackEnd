const mongoose = require("mongoose");

const answerFields = [
  "carTripsAroundTheWorld",
  "oneWayFlightsBrusselsToNewYork",
  "hotShowers",
  "trees",
  "fullSmartphoneCharges",
];

function createAnswerField() {
  return {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator: Number.isSafeInteger,
      message: "{PATH} must be a non-negative safe integer.",
    },
  };
}

const submissionSchema = new mongoose.Schema({
  carTripsAroundTheWorld: createAnswerField(),
  oneWayFlightsBrusselsToNewYork: createAnswerField(),
  hotShowers: createAnswerField(),
  trees: createAnswerField(),
  fullSmartphoneCharges: createAnswerField(),
  createdAt: {
    type: Date,
    required: true,
    default: Date.now,
    immutable: true,
  },
});

for (const field of answerFields) {
  submissionSchema.path(field).castFunction((value) => {
    if (typeof value !== "number") {
      throw new TypeError("Answer values must be JavaScript numbers.");
    }

    return value;
  });
}

module.exports = mongoose.model("Submission", submissionSchema);
