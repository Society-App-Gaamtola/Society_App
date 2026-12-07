import pageModule from "../module/pageModule.js";

const pageController = {
    async privacyPolicy(request, res) {
        return pageModule.privacyPolicy(request, res);
    },

    async deleteAccountForm(request, res) {
        return pageModule.deleteAccountForm(request, res);
    },

    async deleteAccount(request, res) {
        return pageModule.deleteAccount(request, res);
    },
};

export default pageController;
