const mongoose = require("mongoose");

async function connectToDatabase() {
  const uri = process.env.MONGODB_URI;
  if (typeof uri !== "string" || uri.trim() === "") {
    throw new Error("MONGODB_URI environment variable is required.");
  }

  try {
    await mongoose.connect(uri);
  } catch {
    throw new Error("MongoDB connection failed. Check MONGODB_URI and Atlas network access.");
  }

  console.log("MongoDB connection established.");
}

module.exports = connectToDatabase;
