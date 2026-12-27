function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: "Endpoint not found"
  });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  console.error("[AGENTVERSE ERROR]", error.message);

  res.status(500).json({
    success: false,
    error: "Internal server error"
  });
}

module.exports = {
  notFoundHandler,
  errorHandler
};