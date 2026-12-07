import express from "express";
import pageController from "../controllers/pageController.js";
import middleware from "../../../middleware/middleware.js";

// Public web pages for Google Play (HTML, opened in a browser): mounted in server.js before checkApi, so no api-key
// and no token. The delete form is rate limited like the login (it checks a password)
const pageRoutes = express.Router();
const { authLimits } = middleware;

pageRoutes.get("/privacy-policy", pageController.privacyPolicy);
pageRoutes.get("/delete-account", pageController.deleteAccountForm);
pageRoutes.post("/delete-account", authLimits.ip, authLimits.login, pageController.deleteAccount);

export default pageRoutes;
