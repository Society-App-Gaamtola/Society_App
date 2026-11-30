import { request } from './client';
import type { Pagination } from './user';
import type { McIconName } from '../icons';
import type { DonationMethod, DonationPurpose, MyDonation } from '../types';

// The member's own things (backend/modules/v1/module/memberModule.js): notifications, member directory,
// donations and the Executive Request.

/** "?page=2&search=x", leaving out empty values. */
const toQuery = (params: Record<string, string | number | boolean | undefined | null>) =>
  '?' +
  Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(String(value))}`)
    .join('&');

// ---------- Notifications ----------

export type ApiNotificationType = 'event' | 'notice' | 'donation' | 'general';

export type ApiNotification = {
  id: number;
  type: ApiNotificationType;
  priority: 'normal' | 'high';
  /** Already in the app's language for system messages. */
  title: string;
  body: string;
  /** What it is about: an event, notice or gallery item (open it from the details screen). */
  ref_type: 'event' | 'notice' | 'media' | null;
  ref_id: number | null;
  created_at: string;
  is_read: 0 | 1;
  read_at: string | null;
};

export const getNotifications = (page: number, type?: ApiNotificationType) =>
  request<{ notifications: ApiNotification[]; unread_count: number; pagination: Pagination }>(
    'GET',
    `/user/notifications${toQuery({ page, type })}`,
  );

export const readNotification = (id: number) => request('PUT', `/user/notifications/${id}/read`);

export const readAllNotifications = () => request('PUT', '/user/notifications/read-all');

// ---------- Member directory ----------

export type ApiRole = 'super_admin' | 'executive' | 'member';

export type ApiMember = {
  id: number;
  name: string;
  member_code: string | null;
  role: ApiRole;
  photo_url: string | null;
  /** Null when the member keeps it private (executives always see it). */
  mobile: string | null;
  email: string | null;
};

export const getMembers = (page: number, filters: { search?: string; role?: ApiRole }) =>
  request<{ members: ApiMember[]; pagination: Pagination }>('GET', `/user/members${toQuery({ page, ...filters })}`);

// ---------- Donations ----------

/** upi_app / upi_qr / cash from the app; bank / cheque only when the panel enters them */
export type ApiDonationMethod = 'upi_app' | 'upi_qr' | 'cash' | 'bank' | 'cheque';
export type ApiDonationStatus = 'pending' | 'success' | 'failed' | 'cancelled' | 'rejected';
type MemberMethod = 'upi_app' | 'upi_qr' | 'cash';

export type ApiDonation = {
  id: number;
  amount: number;
  purpose: string | null;
  method: ApiDonationMethod;
  status: ApiDonationStatus;
  /** UPI transaction ID (UTR) or receipt number. */
  reference_no: string | null;
  /** The payment screenshot, if one was sent */
  proof_url: string | null;
  note: string | null;
  created_at: string;
  confirmed_at: string | null;
};

export type DonationSettings = {
  /** Null until the admin adds the society's UPI ID. */
  upi: { payee_name: string; upi_id: string; qr_image_url: string | null; display_note: string | null } | null;
  purposes: string[];
  min_amount: number;
  max_amount: number;
  executive_min_donation: number;
};

// Icons for the usual purposes; any other purpose typed in App Settings gets the hand-heart icon
const PURPOSE_ICONS: Record<string, McIconName> = {
  festival: 'firework',
  garba: 'firework',
  aarti: 'candle',
  'sandhya aarti': 'candle',
  'aarti prasad': 'candle',
  cultural: 'drama-masks',
  'general fund': 'bank-outline',
  prasad: 'food-variant',
  'prasad vitaran': 'food-variant',
  'prasad distribution': 'food-variant',
  'garba prasad': 'food-variant',
  'batuk bhojan': 'food-variant',
  'volunteer activities': 'account-group-outline',
};

export const donationPurposeIcon = (purpose: DonationPurpose): McIconName => PURPOSE_ICONS[purpose.trim().toLowerCase()] ?? 'hand-heart';

export const METHOD_TO_API: Record<DonationMethod, MemberMethod> = {
  'UPI App': 'upi_app',
  'QR Code': 'upi_qr',
  Cash: 'cash',
};
const METHOD_LABEL: Record<ApiDonationMethod, MyDonation['method']> = {
  upi_app: 'UPI App',
  upi_qr: 'QR Code',
  cash: 'Cash',
  bank: 'Bank Transfer',
  cheque: 'Cheque',
};
const STATUS_LABEL: Record<ApiDonationStatus, MyDonation['status']> = {
  pending: 'Pending',
  success: 'Successful',
  failed: 'Failed',
  cancelled: 'Failed',
  rejected: 'Failed',
};

/** A UPI donation saved before paying that has no UTR yet (the backend removes it after 48 hours if never paid) */
export const isAwaitingPayment = (d: ApiDonation) => d.status === 'pending' && !d.reference_no && (d.method === 'upi_app' || d.method === 'upi_qr');

export const toMyDonation = (d: ApiDonation): MyDonation => {
  const purpose: DonationPurpose = d.purpose ?? 'Other';
  return {
    id: String(d.id),
    title: `${purpose} Donation`,
    purpose,
    date: d.confirmed_at ?? d.created_at,
    amount: d.amount,
    status: isAwaitingPayment(d) ? 'Awaiting payment' : STATUS_LABEL[d.status],
    icon: donationPurposeIcon(purpose),
    method: METHOD_LABEL[d.method] ?? 'UPI App',
    reference: d.reference_no ?? undefined,
  };
};

export const getDonationSettings = () => request<DonationSettings>('GET', '/user/donation-settings');

export const getMyDonations = (page = 1, limit = 50) =>
  request<{ donations: ApiDonation[]; summary: { total: number; this_year: number }; pagination: Pagination }>(
    'GET',
    `/user/donations${toQuery({ page, limit })}`,
  );

/**
 * Saves a donation as "pending" for the treasurer. UPI (app / QR): saved before paying, so its receipt number
 * (DON042) goes in the UPI note; the same amount and purpose again gives back the same unpaid donation. The UTR then
 * goes with submitDonationPayment. Cash: paid at the office later.
 */
export const createDonation = (body: { amount: number; purpose: string; method: MemberMethod }) =>
  request<{ donation: ApiDonation }>('POST', '/user/donations', { body });

/** After paying by UPI: the 12-digit UTR, the UPI way used and an optional screenshot (Cloudinary proofs/user_<id>/) */
export const submitDonationPayment = (id: number, body: { reference_no: string; method: 'upi_app' | 'upi_qr'; proof_url?: string }) =>
  request<{ donation: ApiDonation }>('PUT', `/user/donations/${id}/payment`, { body });

// ---------- Executive Request ----------

export type ApiExecutiveApplication = {
  id: number;
  status: 'pending' | 'approved' | 'rejected' | 'suspended';
  donation_amount: number;
  reference_no: string | null;
  reason: string | null;
  payment_proof_url: string | null;
  /** The admin's note when reviewing (e.g. why it was rejected). */
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

export const getExecutiveRequest = () =>
  request<{ application: ApiExecutiveApplication | null; executive_min_donation: number }>('GET', '/user/executive-request');

export const createExecutiveRequest = (body: { donation_amount: number; reference_no: string; reason: string; payment_proof_url?: string }) =>
  request<{ application: ApiExecutiveApplication; executive_min_donation: number }>('POST', '/user/executive-request', { body });
