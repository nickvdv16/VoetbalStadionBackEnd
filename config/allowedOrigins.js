function getAllowedOrigins() {
  const configuredOrigins = process.env.CORS_ORIGINS
    ?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configuredOrigins?.length
    ? configuredOrigins
    : ["http://localhost:5173"];
}

module.exports = getAllowedOrigins;
