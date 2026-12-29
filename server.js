const http = require("node:http");
const connectToDatabase = require("./database");
const app = require("./app");
const attachPrimus = require("./realtime/primus");
const port = Number(process.env.PORT ?? 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new RangeError("PORT must be an integer between 1 and 65535.");
}

async function startServer() {
  await connectToDatabase();

  const server = http.createServer(app);
  attachPrimus(server, app);
  server.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
