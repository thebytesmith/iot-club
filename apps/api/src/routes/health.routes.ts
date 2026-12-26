import { Router } from "express";
import mongoose from "mongoose";
import { serviceUnavailable } from "../lib/errors.js";
import { sendSuccess } from "../lib/response.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res, next) => {
  if (mongoose.connection.readyState !== mongoose.ConnectionStates.connected) {
    next(serviceUnavailable("Database connection is not ready"));
    return;
  }
  sendSuccess(res, 200, {
    status: "ok",
    database: "connected",
  });
});
