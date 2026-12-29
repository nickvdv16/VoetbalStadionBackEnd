const assert = require("node:assert/strict");
const { after, before, test } = require("node:test");
const app = require("../app");
const Submission = require("../models/Submission");

const defaultOrigin = "http://localhost:5173";
const configuredOrigins = [
  "https://frontend.example.com",
  "https://preview.example.com",
];
const answers = {
  carTripsAroundTheWorld: 50,
  oneWayFlightsBrusselsToNewYork: 250,
  hotShowers: 125000,
  trees: 5000,
  fullSmartphoneCharges: 80000,
};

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

function setOrigins(t, origins) {
  const previousValue = process.env.CORS_ORIGINS;
  if (origins === undefined) {
    delete process.env.CORS_ORIGINS;
  } else {
    process.env.CORS_ORIGINS = origins;
  }

  t.after(() => {
    if (previousValue === undefined) {
      delete process.env.CORS_ORIGINS;
    } else {
      process.env.CORS_ORIGINS = previousValue;
    }
  });
}

function mockSubmissionCreate(t) {
  const originalCreate = Submission.create;
  Submission.create = async (values) => ({
    ...values,
    id: "submission-id",
    createdAt: new Date("2026-12-27T12:00:00.000Z"),
  });
  t.after(() => {
    Submission.create = originalCreate;
  });
}

function request(path, { method = "GET", origin, headers = {}, body } = {}) {
  const requestHeaders = { ...headers };
  if (origin) {
    requestHeaders.Origin = origin;
  }
  if (body !== undefined) {
    requestHeaders["Content-Type"] = "application/json";
  }

  return fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body,
  });
}

test("allows the default local frontend origin", async (t) => {
  setOrigins(t, undefined);

  const response = await request("/api/health", { origin: defaultOrigin });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), defaultOrigin);
  assert.match(response.headers.get("vary"), /Origin/i);
});

test("allows multiple explicitly configured origins", async (t) => {
  setOrigins(t, ` ${configuredOrigins[0]} , ${configuredOrigins[1]} `);

  for (const origin of configuredOrigins) {
    const response = await request("/api/health", { origin });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
  }

  const defaultResponse = await request("/api/health", { origin: defaultOrigin });
  assert.equal(defaultResponse.headers.get("access-control-allow-origin"), null);
});

test("does not grant CORS permission to a disallowed origin", async (t) => {
  setOrigins(t, configuredOrigins.join(","));

  const response = await request("/api/health", { origin: "https://untrusted.example" });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), null);
  assert.equal(response.headers.get("access-control-allow-credentials"), null);
});

test("preserves requests without an Origin header", async (t) => {
  setOrigins(t, undefined);

  const response = await request("/api/health");

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
  assert.equal(response.headers.get("access-control-allow-origin"), null);
});

test("handles JSON POST preflight requests", async (t) => {
  setOrigins(t, undefined);

  const response = await request("/api/submissions", {
    method: "OPTIONS",
    origin: defaultOrigin,
    headers: {
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get("access-control-allow-origin"), defaultOrigin);
  assert.match(response.headers.get("access-control-allow-methods"), /\bGET\b/);
  assert.match(response.headers.get("access-control-allow-methods"), /\bPOST\b/);
  assert.match(response.headers.get("access-control-allow-methods"), /\bOPTIONS\b/);
  assert.match(response.headers.get("access-control-allow-headers"), /content-type/i);
  assert.equal(response.headers.get("access-control-allow-credentials"), null);
});

test("adds CORS headers to GET and successful POST responses", async (t) => {
  setOrigins(t, undefined);
  mockSubmissionCreate(t);

  const getResponse = await request("/api/health", { origin: defaultOrigin });
  const postResponse = await request("/api/submissions", {
    method: "POST",
    origin: defaultOrigin,
    body: JSON.stringify({ answers }),
  });

  assert.equal(getResponse.status, 200);
  assert.equal(getResponse.headers.get("access-control-allow-origin"), defaultOrigin);
  assert.equal(postResponse.status, 201);
  assert.equal(postResponse.headers.get("access-control-allow-origin"), defaultOrigin);
  assert.deepEqual((await postResponse.json()).data.answers, answers);
});

test("adds CORS headers to API error responses", async (t) => {
  setOrigins(t, undefined);

  const response = await request("/api/submissions", {
    method: "POST",
    origin: defaultOrigin,
    body: "{",
  });

  assert.equal(response.status, 400);
  assert.equal(response.headers.get("access-control-allow-origin"), defaultOrigin);
  assert.deepEqual(await response.json(), {
    error: { message: "Invalid JSON request body." },
  });
});
