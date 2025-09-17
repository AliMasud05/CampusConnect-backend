import express from "express";
import auth from "../../middlewares/auth";
import { UserRole } from "@prisma/client";
import { EmailController } from "./success.controller";
import { upload } from "../../utils/multer";

const router = express.Router();

router.post('/success', 
    auth(),   
    EmailController.sendWelcomeEmail      
  
);
router.post(
  "/broadcast",
  upload.array("attachments"), // This should match the field name in FormData
  auth(), // Your auth middleware
  // validateRequest, // Your validation middleware
  EmailController.sendBroadcastEmail
);

export const successRoutes = router;
