import bcrypt from "bcryptjs";
import common from "../../../config/common.js";
import constant from "../../../config/constant.js";
import schemas from "../validation_rules/authValidation.js";
import authModule from "./authModule.js";
import { privacyPolicyPage, deleteAccountPage } from "../../../config/pages.js";

// The public web pages Google Play asks for (pageRoute.js): HTML, not the JSON API

// The society shown on the pages: App Settings, read at that moment
const pageSociety = async () => ({
    ...(await common.mailSociety()),
    contact_email: (await common.getSettings()).contact_email,
});

// ?lang=en|hi|gu (the links on the page), else the browser's language (extractHeaderLanguage)
const pageLanguage = (request) => (constant.LANGUAGES.includes(request.query.lang) ? request.query.lang : request.lang);

// The page's text in its language (English when a line is missing)
const translator = (lang) => (key) => common.translate(lang, key, common.translate("en", key, key));

const sendPage = (res, html, status = 200) => res.status(status).type("html").send(html);

const pageModule = {
    // GET /privacy-policy: Privacy Policy + Terms of Use (#terms). Linked from the app and from Play Console
    async privacyPolicy(request, res) {
        try {
            return sendPage(res, privacyPolicyPage(await pageSociety()));
        } catch (error) {
            console.error("[privacyPolicy]", error);
            return sendPage(res, "Please try again later.", 500);
        }
    },

    // GET /delete-account: the form (Play Console's "Delete account URL")
    async deleteAccountForm(request, res) {
        try {
            const lang = pageLanguage(request);
            return sendPage(res, deleteAccountPage({ society: await pageSociety(), lang, t: translator(lang) }));
        } catch (error) {
            console.error("[deleteAccountForm]", error);
            return sendPage(res, "Please try again later.", 500);
        }
    },

    // POST /delete-account: email + password (form fields). The same deletion as the app's (authModule.eraseAccount)
    async deleteAccount(request, res) {
        const lang = pageLanguage(request);
        const t = translator(lang);
        const show = async (key, ok = false) => sendPage(res, deleteAccountPage({
            society: await pageSociety(), lang, t, message: { text: t(key), ok },
        }));
        try {
            const { value, error } = schemas.deleteAccountPageSchema.validate(request.body ?? {}, { stripUnknown: true });
            if (error) {
                return show("rest_invalid_login_credentials");
            }
            const user = await common.getUserDetails({ email: value.email });
            if (!user || !(await bcrypt.compare(value.password, user.password_hash))) {
                return show("rest_invalid_login_credentials");
            }
            const errorKey = await authModule.eraseAccount(user);
            return show(errorKey || "rest_account_deleted", !errorKey);
        } catch (error) {
            console.error("[deleteAccountPage]", error);
            return show("rest_keywords_error").catch(() => sendPage(res, "Please try again later.", 500));
        }
    },
};

export default pageModule;
