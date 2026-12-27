require("dotenv").config();

const env = {
  PORT: Number(process.env.PORT || 5000),
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_PATH: process.env.DATABASE_PATH || "./data/agentverse.db",
  FRONTEND_ORIGIN: process.env.FRONTEND_ORIGIN || "http://localhost:5173"
};

if (!Number.isInteger(env.PORT) || env.PORT < 1 || env.PORT > 65535) {
  throw new Error("Invalid PORT configuration");
}

module.exports = env;