
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");

const env = require("./config/env");
const db = require("./database/database");

const agentRoutes = require("./routes/agent.routes");
const taskRoutes = require("./routes/task.routes");
const trustRoutes = require("./routes/trust.routes");

const {
  notFoundHandler,
  errorHandler
} = require("./middleware/error.middleware");

const app = express();

app.disable("x-powered-by");
app.use(helmet());

app.use(cors({
  origin: env.FRONTEND_ORIGIN,
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type"]
}));

app.use(express.json({ limit: "32kb" }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    error: "Too many requests. Please try again later."
  }
});

app.use("/api", apiLimiter);

app.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    application: "AGENTVERSE",
    status: "operational",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/agents", agentRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/trust-graph", trustRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log("-----------------------------------");
  console.log(" AGENTVERSE BACKEND");
  console.log("-----------------------------------");
  console.log(` Server:     http://localhost:${env.PORT}`);
  console.log(` Health:     http://localhost:${env.PORT}/health`);
  console.log(` Agents:     http://localhost:${env.PORT}/api/agents`);
  console.log(` Tasks:      http://localhost:${env.PORT}/api/tasks`);
  console.log(` Trust Graph: http://localhost:${env.PORT}/api/trust-graph`);
  console.log("-----------------------------------");
});

function shutdown() {
  console.log("Shutting down AGENTVERSE...");

  server.close(() => {
    db.close();
    console.log("Database connection closed.");
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
