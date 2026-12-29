const assert = require("node:assert/strict");
const http = require("node:http");
const { after, before, test } = require("node:test");
const Primus = require("primus");
const WebSocket = require("ws");
const app = require("../app");
const attachPrimus = require("../realtime/primus");
const Submission = require("../models/Submission");

const allowedOrigin = "https://frontend.example.com";
const disallowedOrigin = "https://untrusted.example";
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
const secondAverages = {
  carTripsAroundTheWorld: 60,
  oneWayFlightsBrusselsToNewYork: 260,
  hotShowers: 126000,
  trees: 6000,
  fullSmartphoneCharges: 81000,
};

let server;
let primus;
let baseUrl;
let previousOrigins;
let connections = 0;
let disconnections = 0;
const clients = new Set();

before(async () => {
  previousOrigins = process.env.CORS_ORIGINS;
  process.env.CORS_ORIGINS = ` ${allowedOrigin} , https://preview.example.com `;

  server = http.createServer(app);
  primus = attachPrimus(server, app);
  primus.on("connection", () => {
    connections += 1;
  });
  primus.on("disconnection", () => {
    disconnections += 1;
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const client of clients) {
    client.end();
  }
  clients.clear();

  if (primus) {
    primus.destroy();
  }

  if (server?.listening) {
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
  }

  if (previousOrigins === undefined) {
    delete process.env.CORS_ORIGINS;
  } else {
    process.env.CORS_ORIGINS = previousOrigins;
  }
});

function mockSubmissionCreate(t, create) {
  const originalCreate = Submission.create;
  Submission.create = create;
  t.after(() => {
    Submission.create = originalCreate;
  });
}

function mockSubmissionAggregate(t, aggregate) {
  const originalAggregate = Submission.aggregate;
  Submission.aggregate = aggregate;
  t.after(() => {
    Submission.aggregate = originalAggregate;
  });
}

function postJson(body) {
  return fetch(`${baseUrl}/api/submissions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function connectClient(t, origin = allowedOrigin) {
  const Socket = Primus.createSocket({ transformer: "websockets" });
  const client = new Socket(baseUrl, {
    strategy: [],
    transport: { headers: { Origin: origin } },
  });
  clients.add(client);
  t.after(() => {
    client.end();
    clients.delete(client);
  });
  return client;
}

function waitForEvent(emitter, eventName, timeout = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${eventName}.`));
    }, timeout);
    const onEvent = (...values) => {
      cleanup();
      resolve(values[0]);
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    const cleanup = () => {
      clearTimeout(timer);
      emitter.removeListener(eventName, onEvent);
      if (eventName !== "error") {
        emitter.removeListener("error", onError);
      }
    };

    emitter.once(eventName, onEvent);
    if (eventName !== "error") {
      emitter.once("error", onError);
    }
  });
}

async function waitForCondition(predicate, message) {
  const deadline = Date.now() + 2000;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      throw new Error(message);
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

async function assertNoMessage(client) {
  let received = false;
  const onData = () => {
    received = true;
  };
  client.on("data", onData);
  await new Promise((resolve) => setTimeout(resolve, 50));
  client.removeListener("data", onData);
  assert.equal(received, false);
}

test("accepts configured Primus clients and observes their disconnection", async (t) => {
  const initialConnections = connections;
  const initialDisconnections = disconnections;
  const client = connectClient(t);
  const opened = waitForEvent(client, "open");

  await opened;
  await waitForCondition(
    () => connections === initialConnections + 1,
    "Primus did not report the client connection.",
  );

  const disconnected = waitForCondition(
    () => disconnections === initialDisconnections + 1,
    "Primus did not report the client disconnection.",
  );
  client.end();
  await disconnected;
});

test("rejects WebSocket handshakes with missing or disallowed origins", async () => {
  for (const origin of [undefined, disallowedOrigin]) {
    const socket = new WebSocket(`${baseUrl}/primus`, {
      ...(origin ? { origin } : {}),
    });
    const [response] = await new Promise((resolve, reject) => {
      socket.once("unexpected-response", (_request, res) => resolve([res]));
      socket.once("open", () => reject(new Error("Disallowed origin connected.")));
      socket.once("error", reject);
    });
    assert.equal(response.statusCode, 403);
    socket.terminate();
  }
});

test("broadcasts all five averages to connected Primus clients after a stored submission", async (t) => {
  const client = connectClient(t);
  await waitForEvent(client, "open");
  mockSubmissionCreate(t, async (values) => ({
    ...values,
    id: "stored-submission",
    createdAt: new Date("2026-12-27T12:00:00.000Z"),
  }));
  mockSubmissionAggregate(t, async () => [answers]);

  const messagePromise = waitForEvent(client, "data");
  const response = await postJson({ answers });
  const message = await messagePromise;
  const parsedMessage = JSON.parse(JSON.stringify(message));

  assert.equal(response.status, 201);
  assert.deepEqual(parsedMessage, {
    type: "community-averages",
    averages: answers,
  });
  assert.deepEqual(Object.keys(parsedMessage.averages), answerFields);
  assert.equal(Object.hasOwn(parsedMessage, "answers"), false);
  assert.equal(Object.hasOwn(parsedMessage, "submissionId"), false);
});

test("does not broadcast invalid or failed submissions", async (t) => {
  const client = connectClient(t);
  await waitForEvent(client, "open");
  let aggregateCalls = 0;
  mockSubmissionAggregate(t, async () => {
    aggregateCalls += 1;
    return [answers];
  });
  mockSubmissionCreate(t, async () => {
    throw new Error("storage failed");
  });
  const originalConsoleError = console.error;
  console.error = () => {};
  t.after(() => {
    console.error = originalConsoleError;
  });

  const invalidResponse = await postJson({ answers: { ...answers, trees: -1 } });
  const failedResponse = await postJson({ answers });

  assert.equal(invalidResponse.status, 400);
  assert.equal(failedResponse.status, 500);
  assert.equal(aggregateCalls, 0);
  await assertNoMessage(client);
});

test("notification failures do not fail a successfully stored submission", async (t) => {
  const client = connectClient(t);
  await waitForEvent(client, "open");
  mockSubmissionCreate(t, async (values) => ({
    ...values,
    id: "stored-submission",
    createdAt: new Date("2026-12-27T12:00:00.000Z"),
  }));
  mockSubmissionAggregate(t, async () => [answers]);
  const originalWrite = primus.write;
  const originalConsoleError = console.error;
  primus.write = () => {
    throw new Error("socket write failed");
  };
  console.error = () => {};
  t.after(() => {
    primus.write = originalWrite;
    console.error = originalConsoleError;
  });

  const response = await postJson({ answers });

  assert.equal(response.status, 201);
  await assertNoMessage(client);
});

test("skips an older aggregation when a newer submission is stored", async (t) => {
  const client = connectClient(t);
  await waitForEvent(client, "open");
  mockSubmissionCreate(t, async (values) => ({
    ...values,
    id: "stored-submission",
    createdAt: new Date("2026-12-27T12:00:00.000Z"),
  }));

  const pendingAggregations = [];
  mockSubmissionAggregate(t, () => new Promise((resolve) => {
    pendingAggregations.push(resolve);
  }));

  const firstResponse = postJson({ answers });
  await waitForCondition(
    () => pendingAggregations.length === 1,
    "First community averages query did not start.",
  );

  const newerAnswers = Object.fromEntries(
    answerFields.map((field) => [field, answers[field] + 10]),
  );
  const secondResponse = postJson({ answers: newerAnswers });
  await waitForCondition(
    () => pendingAggregations.length === 1,
    "The newer submission should wait behind the active refresh.",
  );
  await new Promise((resolve) => setTimeout(resolve, 20));

  pendingAggregations[0]([answers]);
  await waitForCondition(
    () => pendingAggregations.length === 2,
    "Latest refresh did not run after the older refresh completed.",
  );
  await assertNoMessage(client);

  const messagePromise = waitForEvent(client, "data");
  pendingAggregations[1]([secondAverages]);
  const [first, second, message] = await Promise.all([
    firstResponse,
    secondResponse,
    messagePromise,
  ]);

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.deepEqual(JSON.parse(JSON.stringify(message)), {
    type: "community-averages",
    averages: secondAverages,
  });
});

test("WebSocket origin checks do not change HTTP CORS behavior", async () => {
  const response = await fetch(`${baseUrl}/api/health`, {
    headers: { Origin: disallowedOrigin },
  });
  const primusHttpResponse = await fetch(`${baseUrl}/primus`);

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
  assert.equal(primusHttpResponse.status, 426);
});
