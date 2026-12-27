
const express = require("express");
const { getTrustGraph } = require("../services/trust-graph.service");

const router = express.Router();

router.get("/", (req, res, next) => {
  try {
    const graph = getTrustGraph();
    return res.status(200).json(graph);
  } catch (error) {
    return next(error);
  }
});

module.exports = router;
