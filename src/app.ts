import express, { Application, NextFunction, Request, Response } from "express"

import httpStatus from "http-status"
import cors from "cors"
import cookieParser from "cookie-parser"
import GlobalErrorHandler from "./app/middlewares/globalErrorHandler"
import router from "./app/routes"
import morgan from "morgan"
import { SubscriptionService } from "./app/modules/subscription/subscription.service"
import cron from "node-cron";


const app: Application = express()
export const corsOptions = {
  origin: [
    "http://localhost:3001",
    "http://localhost:3000",
    "http://172.252.13.75:7007",
    "http://localhost:7007",
    "https://hk-academy.com",
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
};

// Middleware setup
app.use(cors(corsOptions))
app.use(cookieParser())
app.use(express.json())
app.use(express.urlencoded({ extended: true }))
app.use(express.static("public"))
app.use(morgan("dev")) // Logging middleware

// Route handler for root endpoint
app.get("/", (req: Request, res: Response) => {
  res.send({
    success: true,
    statusCode: httpStatus.OK,
    message: "Welcome to Initial API!",
  })
})

// Router setup
app.use("/api/v1", router)

// Error handling middleware
app.use(GlobalErrorHandler)


// Not found handler
app.use((req: Request, res: Response, next: NextFunction) => {
  res.status(httpStatus.NOT_FOUND).json({
    success: false,
    message: "API NOT FOUND!",
    error: {
      path: req.originalUrl,
      message: "Your requested path is not found!",
    },
  })
})
// Schedule subscription cleanup to run every hour using cron
// export const scheduleSubscriptionCleanup = () => {
//   // Schedule cron job to run every hour (0th minute of every hour)
//   cron.schedule("0 * * * *", async () => {
//     try {
//       await SubscriptionService.deleteExpiredSubscriptions();
//       console.log("Expired subscriptions cleanup completed.");
//     } catch (error) {
//       console.error("Scheduled cleanup failed:", error);
//     }
//   });
// };

// Schedule subscription cleanup to run every 5 minutes using cron

// Schedule subscription cleanup to run every 5 minutes using cron
export const scheduleSubscriptionCleanup = () => {
  // Schedule cron job to run every 5 minutes
  const task = cron.schedule("*/5 * * * *", async () => {
    try {
      console.log("Running scheduled cleanup at:", new Date().toISOString());
      await SubscriptionService.deleteExpiredSubscriptions();
      console.log("Expired subscriptions cleanup completed.");
    } catch (error) {
      console.error("Scheduled cleanup failed:", error);
    }
  }, {
    scheduled: true,
    timezone: "UTC" // Ensure consistent timezone
  });
  return task; // Return the cron task for stopping later
};


export default app;


