const assert = require("node:assert/strict");
const test = require("node:test");
const correctAnswers = require("../config/correctAnswers");

test("exports the confirmed correct answer for each quiz question", () => {
  assert.deepEqual(correctAnswers, {
    carTripsAroundTheWorld: 26,
    oneWayFlightsBrusselsToNewYork: 157,
    hotShowers: 196000,
    trees: 8180,
    fullSmartphoneCharges: 14500000,
  });
});

test("prevents modification of the correct answers", () => {
  assert.equal(Object.isFrozen(correctAnswers), true);
  assert.equal(Reflect.set(correctAnswers, "trees", 0), false);
  assert.equal(correctAnswers.trees, 8180);
});
