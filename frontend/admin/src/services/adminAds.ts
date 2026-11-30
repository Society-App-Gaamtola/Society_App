import { fromUtc } from '@/lib/utils';
import { api, type Pagination } from './core/backend';

/**
 * Ads Campaigns (GET / POST / PUT / DELETE /admin/ads): sponsor banners shown in a slider on the app's Home screen
 * while their dates run (GET /user/ads counts the views, a tap counts a click).
 */

export type AdStatus = 'active' | 'paused';
/** live = active and running today; scheduled = active, starts later; ended = past its end date */
export type AdState = 'live' | 'scheduled' | 'ended' | 'paused';

export type Ad = {
  id: number;
  title: string;
  sponsor_name: string | null;
  image_url: string;
  link_url: string | null;
  /** yyyy-mm-dd */
  start_date: string;
  end_date: string;
  status: AdStatus;
  state: AdState;
  sort_order: number;
  views: number;
  clicks: number;
  created_at: string;
  updated_at: string;
};

export type AdCounts = { all: number; live: number; scheduled: number; ended: number; paused: number; active: number };

export type AdQuery = {
  page: number;
  limit: number;
  search?: string;
  status?: 'live' | 'scheduled' | 'ended' | 'paused' | 'active';
  sort?: 'start' | 'end' | 'views' | 'clicks';
  order?: 'asc' | 'desc';
};

export type AdBody = {
  title: string;
  sponsor_name: string;
  image_url: string;
  link_url: string;
  start_date: string;
  end_date: string;
  status: AdStatus;
  sort_order: number;
};

export const AD_STATE_LABEL: Record<AdState, string> = { live: 'Live', scheduled: 'Scheduled', ended: 'Ended', paused: 'Paused' };

const local = (ad: Ad): Ad => ({ ...ad, created_at: fromUtc(ad.created_at) ?? ad.created_at, updated_at: fromUtc(ad.updated_at) ?? ad.updated_at });

export const adsApi = {
  list: async (query: AdQuery) => {
    const { data } = await api<{ ads: Ad[]; counts: AdCounts; pagination: Pagination }>('GET', '/admin/ads', { query });
    return { ...data, ads: data.ads.map(local) };
  },
  save: (id: number | undefined, body: AdBody) => api<{ ad: Ad }>(id ? 'PUT' : 'POST', id ? `/admin/ads/${id}` : '/admin/ads', { body }),
  setStatus: (id: number, status: AdStatus) => api<{ ad: Ad }>('PUT', `/admin/ads/${id}/status`, { body: { status } }),
  remove: (id: number) => api<undefined>('DELETE', `/admin/ads/${id}`),
};
