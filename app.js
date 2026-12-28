const express = require("express");
const cors = require("cors");
const submissionsRouter = require("./routes/submissions");

const app = express();

function getAllowedOrigins() {
  const configuredOrigins = process.env.CORS_ORIGINS
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configuredOrigins?.length
    ? configuredOrigins
    : ["http://localhost:5173"];
}

app.use(cors({
  origin: (origin, callback) => {
    callback(null, !origin || getAllowedOrigins().includes(origin));
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
  credentials: false,
}));

function sanitizeMongoDiagnosticValue(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    return value.replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 100) || null;
  }

  return null;
}

function sanitizeMongoErrorMessage(message) {
  if (typeof message !== "string") {
    return "";
  }

  return message
    .replace(/\bmongodb(?:\+srv)?:\/\/[^\s"'<>),;]+/gi, "[REDACTED_MONGODB_URI]")
    .replace(
      /(\b(?:mongodb_uri|connection(?:_string|string)?|username|user|password|passwd|pwd|secret|token|credentials?)\b["']?\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}]+)/gi,
      "$1[REDACTED]",
    )
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .slice(0, 500);
}

app.use(express.json({ limit: "10kb" }));

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/submissions", submissionsRouter);

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error?.status === 413 || error?.type === "entity.too.large") {
    return res.status(413).json({
      error: { message: "Request body exceeds the 10 KB limit." },
    });
  }

  if (error?.status >= 400 && error.status < 500) {
    return res.status(400).json({
      error: { message: "Invalid JSON request body." },
    });
  }

  if (error?.name === "MongoServerError") {
    console.error("MongoDB server error:", {
      code: sanitizeMongoDiagnosticValue(error.code),
      codeName: sanitizeMongoDiagnosticValue(error.codeName),
      message: sanitizeMongoErrorMessage(error.message),
    });
  } else {
    console.error("Unhandled API request error:", error.name);
  }

  return res.status(500).json({
    error: { message: "Internal server error." },
  });
});

module.exports = app;
