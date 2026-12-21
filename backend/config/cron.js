import cron from "node-cron";
import db from "./db.js";
import constant from "./constant.js";
import common from "./common.js";

// Deletes every OTP whose expiry time has passed. Returns how many were removed
export const deleteExpiredOtps = async () => {
    try {
        const [result] = await db.query("DELETE FROM otp_codes WHERE expires_at < NOW()");
        console.log(`[cron] OTP cleanup: ${result.affectedRows} expired OTP(s) deleted`);
        return result.affectedRows;
    } catch (error) {
        console.error("[cron] OTP cleanup failed:", error);
        return 0;
    }
};

// Posts scheduled events whose publish time has come. Returns how many were posted
export const publishScheduledEvents = async () => {
    try {
        const [result] = await db.query(
            `UPDATE events SET status = ?, posted_at = publish_at
             WHERE status = ? AND publish_at <= NOW() AND is_deleted = 0`,
            [constant.EVENT_STATUS.POSTED, constant.EVENT_STATUS.SCHEDULED],
        );
        if (result.affectedRows > 0) {
            console.log(`[cron] ${result.affectedRows} scheduled event(s) posted`);
        }
        return result.affectedRows;
    } catch (error) {
        console.error("[cron] Publishing scheduled events failed:", error);
        return 0;
    }
};

// Deletes each user's copy of a notification read more than NOTIFICATION_READ_KEEP_DAYS ago, then the notifications
// nobody has a copy of any more (only ones older than the same days, so one being sent right now is never touched).
// Unread notifications stay. Returns how many copies were removed
export const deleteOldReadNotifications = async () => {
    try {
        const days = constant.NOTIFICATION_READ_KEEP_DAYS;
        const [copies] = await db.query(
            "DELETE FROM notification_recipients WHERE read_at < NOW() - make_interval(days => ?::int)",
            [days],
        );
        const [orphans] = await db.query(
            `DELETE FROM notifications n
             WHERE n.created_at < NOW() - make_interval(days => ?::int)
               AND NOT EXISTS (SELECT 1 FROM notification_recipients r WHERE r.notification_id = n.id)`,
            [days],
        );
        if (copies.affectedRows > 0 || orphans.affectedRows > 0) {
            console.log(`[cron] Notification cleanup: ${copies.affectedRows} read copy(ies), ${orphans.affectedRows} notification(s) deleted`);
        }
        return copies.affectedRows;
    } catch (error) {
        console.error("[cron] Notification cleanup failed:", error);
        return 0;
    }
};

// A member's UPI donation is saved before they pay (its receipt number goes in the UPI note). One that never got its
// UTR within DONATION_UNPAID_KEEP_HOURS was not paid: it is removed (soft delete). Panel entries are never touched
export const deleteUnpaidDonations = async () => {
    try {
        const [result] = await db.query(
            `UPDATE donations SET is_deleted = 1
             WHERE status = ? AND reference_no IS NULL AND method = ANY(?::text[]) AND entered_by IS NULL AND is_deleted = 0
               AND created_at < NOW() - make_interval(hours => ?::int)`,
            [constant.DONATION_STATUS.PENDING, constant.UPI_METHODS, constant.DONATION_UNPAID_KEEP_HOURS],
        );
        if (result.affectedRows > 0) console.log(`[cron] ${result.affectedRows} unpaid UPI donation(s) removed`);
        return result.affectedRows;
    } catch (error) {
        console.error("[cron] Unpaid donation cleanup failed:", error);
        return 0;
    }
};

// Keeps Render's free server awake: a request to its own public /health (no database query, so Neon can still sleep).
// It can't wake a server that is already stopped; an outside uptime monitor on the same URL can
export const pingHealth = async () => {
    try {
        const response = await fetch(constant.KEEP_AWAKE_URL, { signal: AbortSignal.timeout(constant.KEEP_AWAKE_TIMEOUT_MS) });
        await response.text();
        if (!response.ok) console.error(`[cron] Keep-awake ping: HTTP ${response.status}`);
        return response.ok;
    } catch (error) {
        console.error("[cron] Keep-awake ping failed:", error.message);
        return false;
    }
};

const startCronJobs = () => {
    // Every 5 minutes, on Render only (see KEEP_AWAKE_SCHEDULE)
    if (constant.KEEP_AWAKE_URL) cron.schedule(constant.KEEP_AWAKE_SCHEDULE, pingHealth);

    // Once on start, so a server that was off at midnight still cleans up
    deleteExpiredOtps();

    // Then every 24 hours (see OTP_CLEANUP_SCHEDULE)
    cron.schedule(constant.OTP_CLEANUP_SCHEDULE, deleteExpiredOtps);

    // Scheduled events go live and new content is announced: once on start, then every 24 hours
    // (see EVENT_PUBLISH_SCHEDULE)
    const publishAndNotify = async () => {
        await publishScheduledEvents();
        const sent = await common.notifyNewContent();
        if (sent > 0) console.log(`[cron] ${sent} new event / notice notification(s) sent`);
    };
    publishAndNotify();
    cron.schedule(constant.EVENT_PUBLISH_SCHEDULE, publishAndNotify);

    // Read notifications older than NOTIFICATION_READ_KEEP_DAYS: once on start, then every day
    deleteOldReadNotifications();
    cron.schedule(constant.NOTIFICATION_CLEANUP_SCHEDULE, deleteOldReadNotifications);

    // UPI donations that never got a UTR: once on start, then every day
    deleteUnpaidDonations();
    cron.schedule(constant.DONATION_CLEANUP_SCHEDULE, deleteUnpaidDonations);
};

export default startCronJobs;
