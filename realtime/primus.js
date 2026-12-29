const Primus = require("primus");
const getAllowedOrigins = require("../config/allowedOrigins");
const { getCommunityAverages } = require("../services/communityAverages");

function createCommunityAveragesPublisher(primus) {
  let generation = 0;
  let pendingUpdate = Promise.resolve();

  return function publishLatestCommunityAverages() {
    const currentGeneration = ++generation;
    const update = pendingUpdate.then(async () => {
      if (currentGeneration !== generation) {
        return;
      }

      const averages = await getCommunityAverages();
      if (currentGeneration !== generation) {
        return;
      }

      primus.write({
        type: "community-averages",
        averages,
      });
    });

    pendingUpdate = update.catch((error) => {
      console.error("Community statistics update failed:", error?.name || "Error");
    });

    return pendingUpdate;
  };
}

function attachPrimus(server, app) {
  const primus = new Primus(server, { transformer: "websockets" });

  primus.authorize((req, done) => {
    if (req.headers.upgrade?.toLowerCase() !== "websocket") {
      return done();
    }

    const origin = req.headers.origin;
    if (typeof origin === "string" && getAllowedOrigins().includes(origin)) {
      return done();
    }

    return done({ statusCode: 403, message: "Origin not allowed." });
  });

  const publishLatestCommunityAverages = createCommunityAveragesPublisher(primus);
  app.locals.publishLatestCommunityAverages = publishLatestCommunityAverages;

  primus.on("destroy", () => {
    if (app.locals.publishLatestCommunityAverages === publishLatestCommunityAverages) {
      delete app.locals.publishLatestCommunityAverages;
    }
  });

  return primus;
}

module.exports = attachPrimus;
