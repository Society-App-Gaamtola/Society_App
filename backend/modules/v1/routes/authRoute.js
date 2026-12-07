import express from "express";
import authController from "../controllers/authController.js";
import middleware from "../../../middleware/middleware.js";
import schemas from "../validation_rules/authValidation.js";
import upload from "../../../config/multer.js";
import constant from "../../../config/constant.js";

const {
  signupSchema,
  loginSchema,
  sendOtpSchema,
  verifyOtpSchema,
  completeProfileSchema,
  editProfileSchema,
  verifyEmailChangeSchema,
  changePasswordSchema,
  deviceTokenSchema,
  deleteAccountSchema,
} = schemas;

const authRoutes = express.Router();

// Public (listed in constant.BYPASS_ROUTES). Rate limited first (constant.RATE_LIMITS, no database query)
const { authLimits } = middleware;

authRoutes.post("/signup", authLimits.ip, authLimits.otpSend, middleware.validateJoi(signupSchema), authController.signUp);

authRoutes.post("/login", authLimits.ip, authLimits.login, middleware.validateJoi(loginSchema), authController.login);

authRoutes.post("/send-otp", authLimits.ip, authLimits.otpSend, middleware.validateJoi(sendOtpSchema), authController.sendOtp);

authRoutes.post("/verify-otp", authLimits.ip, authLimits.otpVerify, middleware.validateJoi(verifyOtpSchema), authController.verifyOtp);

authRoutes.delete("/logout", authController.logout);

// Logged-in app users (Executive / Member)
authRoutes.put(
  "/complete-profile",
  middleware.allowedRoles(constant.ROLES.EXECUTIVE, constant.ROLES.MEMBER),
  upload.single("profile_image"),
  middleware.validateJoi(completeProfileSchema),
  authController.completeProfile,
);

// Any logged-in user on their own account: app members / executives and the admin panel's Super Admin.
// Listed explicitly like every protected route (rule 8)
const { SUPER_ADMIN, EXECUTIVE, MEMBER } = constant.ROLES;
const anyRole = middleware.allowedRoles(SUPER_ADMIN, EXECUTIVE, MEMBER);

authRoutes.get("/profile", anyRole, authController.getProfile);

// allowEmpty: a request with only a profile_image has no body fields
authRoutes.put(
  "/edit-profile",
  anyRole,
  upload.single("profile_image"),
  middleware.validateJoi(editProfileSchema, true),
  authController.editProfile,
);

authRoutes.post("/verify-email-change", anyRole, middleware.validateJoi(verifyEmailChangeSchema), authController.verifyEmailChange);

// This phone's Expo push token (null turns push off for this phone), saved on the session of the token sent
authRoutes.put("/device-token", anyRole, middleware.validateJoi(deviceTokenSchema), authController.saveDeviceToken);

// Logs out every other device of this user (this one stays logged in)
authRoutes.put("/change-password", anyRole, middleware.validateJoi(changePasswordSchema), authController.changePassword);

// The app's Settings → Delete Account (Play Store rule). Members and executives; the Super Admin's account can't be
// deleted. The web page /delete-account (pageRoute.js) does the same without the app
authRoutes.delete(
  "/account",
  middleware.allowedRoles(EXECUTIVE, MEMBER),
  authLimits.login,
  middleware.validateJoi(deleteAccountSchema),
  authController.deleteAccount,
);

export default authRoutes;
