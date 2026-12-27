
const express = require("express");
const { z } = require("zod");

const {
  createInventoryAnalysisTask,
  getTaskById,
  listTasks,
  approveTask,
  rejectTask,
  stopTask
} = require("../services/task.service");

const router = express.Router();

const inventorySchema = z.object({
  title: z.string().trim().min(3).max(120),
  simulateBadWork: z.boolean().optional().default(false),
  rows: z.array(
    z.object({
      sku: z.string().trim().min(1).max(40),
      name: z.string().trim().min(1).max(100),
      unitsSold: z.number().int().min(0).max(1000000),
      currentStock: z.number().int().min(0).max(1000000),
      unitPrice: z.number().min(0).max(10000000),
      leadTimeDays: z.number().int().min(1).max(365)
    }).strict()
  ).min(1).max(500).refine(
    rows => new Set(rows.map(row => row.sku)).size === rows.length,
    "SKU values must be unique"
  )
}).strict();

function handleError(error, res, next) {
  if (error.statusCode) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message
    });
  }

  return next(error);
}

router.post("/inventory-analysis", (req, res, next) => {
  try {
    const parsed = inventorySchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: "Invalid inventory data",
        details: parsed.error.issues
      });
    }

    const task = createInventoryAnalysisTask(parsed.data);

    return res.status(201).json({
      success: true,
      message: task.final_output.verification.verificationPassed
        ? "Three-agent collaboration completed. Human review required."
        : "Verification detected incorrect work. Human approval is blocked.",
      task
    });
  } catch (error) {
    return handleError(error, res, next);
  }
});

router.get("/", (req, res, next) => {
  try {
    const tasks = listTasks();

    return res.json({
      success: true,
      count: tasks.length,
      tasks
    });
  } catch (error) {
    return next(error);
  }
});

router.get("/:id", (req, res, next) => {
  try {
    const task = getTaskById(req.params.id);

    if (!task) {
      return res.status(404).json({
        success: false,
        error: "Task not found"
      });
    }

    return res.json({ success: true, task });
  } catch (error) {
    return next(error);
  }
});

router.post("/:id/approve", (req, res, next) => {
  try {
    const task = approveTask(
      req.params.id,
      "local-human-operator"
    );

    return res.json({
      success: true,
      message: "Task approved by human operator.",
      task
    });
  } catch (error) {
    return handleError(error, res, next);
  }
});

router.post("/:id/reject", (req, res, next) => {
  try {
    const reasonSchema = z.object({
      reason: z.string().trim().min(3).max(500)
    }).strict();

    const parsed = reasonSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: "A rejection reason is required.",
        details: parsed.error.issues
      });
    }

    const task = rejectTask(
      req.params.id,
      parsed.data.reason,
      "local-human-operator"
    );

    return res.json({
      success: true,
      message: "Task rejected by human operator.",
      task
    });
  } catch (error) {
    return handleError(error, res, next);
  }
});

router.post("/:id/stop", (req, res, next) => {
  try {
    const task = stopTask(
      req.params.id,
      "local-human-operator"
    );

    return res.json({
      success: true,
      message: "Task stopped by human operator.",
      task
    });
  } catch (error) {
    return handleError(error, res, next);
  }
});

module.exports = router;
