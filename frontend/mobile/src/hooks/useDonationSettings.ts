import { useEffect, useState } from 'react';
import { getDonationSettings, type DonationSettings } from '../api/member';

// The last copy shows at once; it is reloaded every time a screen opens, so a purpose or UPI ID the admin changes
// in App Settings reaches the app without restarting it
let cached: DonationSettings | null = null;

/**
 * The society's UPI details, donation purposes (App Settings → Donation Categories) and limits
 * (GET /user/donation-settings). null while loading the first time, or offline.
 */
export function useDonationSettings() {
  const [settings, setSettings] = useState<DonationSettings | null>(cached);

  useEffect(() => {
    let active = true;
    getDonationSettings()
      .then(({ data }) => {
        cached = data;
        if (active) setSettings(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return settings;
}
