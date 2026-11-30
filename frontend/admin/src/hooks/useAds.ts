import { adsApi, type AdBody, type AdQuery, type AdStatus } from '@/services/adminAds';
import { useBackendAction, useBackendList } from './useBackend';

const ADS = 'adminAds';

export const useAdsPage = (query: AdQuery) => useBackendList(ADS, query, adsApi.list);
export const useSaveAd = () => useBackendAction([ADS], ({ id, body }: { id?: number; body: AdBody }) => adsApi.save(id, body));
export const useAdStatus = () => useBackendAction([ADS], ({ id, status }: { id: number; status: AdStatus }) => adsApi.setStatus(id, status));
export const useDeleteAd = () => useBackendAction([ADS], (id: number) => adsApi.remove(id));
