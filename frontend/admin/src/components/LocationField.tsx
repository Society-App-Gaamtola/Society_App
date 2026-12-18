'use client';

import { useState } from 'react';
import { Building2, Loader2, MapPin, Navigation, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Input } from '@/components/ui/primitives';
import { useAppSettings } from '@/hooks/useFinance';
import { currentPosition, isLink, linkCoords, pinLink, typedCoords } from '@/lib/location';
import { cn } from '@/lib/utils';

/** society = App Settings' address / map link / pin (read when shown); custom = the place typed here; none = no location */
export type PlaceMode = 'society' | 'custom' | 'none';
export type PlaceDraft = { mode: PlaceMode; venue_address: string; map_link: string; latitude: number | null; longitude: number | null };

type Saved = { venue_address?: string | null; map_link?: string | null; latitude?: number | null; longitude?: number | null };

/**
 * A saved item's place for the form. `mode`: a notice's location_type. An event has none: its own address / map link
 * / pin make it "Another place", nothing makes it the society's (also a new event)
 */
export const toPlaceDraft = (saved: Saved, mode?: PlaceMode): PlaceDraft => {
  const own = !!(saved.venue_address || saved.map_link || saved.latitude != null);
  return {
    mode: mode ?? (own ? 'custom' : 'society'),
    venue_address: saved.venue_address ?? '',
    map_link: saved.map_link ?? '',
    latitude: saved.latitude ?? null,
    longitude: saved.longitude ?? null,
  };
};

/** What is wrong with the place, or '' ("Another place" needs an address, a map link or a pin) */
export const placeProblem = (p: PlaceDraft) => {
  if (p.mode !== 'custom') return '';
  if (p.map_link.trim() && !isLink(p.map_link)) return 'Paste the full Google Maps link (https://…) or coordinates like 22.3072, 73.1812.';
  if (!p.venue_address.trim() && !p.map_link.trim() && p.latitude == null) return 'Add the address, a Google Maps link or your current location.';
  return '';
};

/** The saved fields: only "Another place" keeps its own; the society's / none are sent empty */
export const placeBody = (p: PlaceDraft) => {
  const custom = p.mode === 'custom';
  return {
    venue_address: custom ? p.venue_address.trim() : '',
    map_link: custom ? p.map_link.trim() : '',
    latitude: custom ? p.latitude : null,
    longitude: custom ? p.longitude : null,
  };
};

const OPTIONS: { mode: PlaceMode; title: string }[] = [
  { mode: 'society', title: 'Society / Temple location' },
  { mode: 'custom', title: 'Another place' },
  { mode: 'none', title: 'No location' },
];

/**
 * Where an event / notice is (the same choice as the app's Create Event / Post Notice): the society's location
 * (App Settings → address, map link and pin) by default, or another place: an address, a Google Maps link or
 * coordinates, and / or this browser's current location as the pin
 */
export function LocationField({ value, onChange, allowNone, error }: { value: PlaceDraft; onChange: (next: PlaceDraft) => void; allowNone?: boolean; error?: string }) {
  const settings = useAppSettings().data?.settings;
  const [locating, setLocating] = useState(false);
  const set = (patch: Partial<PlaceDraft>) => onChange({ ...value, ...patch });

  const societyPin =
    settings?.society_latitude != null && settings?.society_longitude != null ? { latitude: settings.society_latitude, longitude: settings.society_longitude } : null;
  const societyMap = societyPin ? pinLink(societyPin) : settings?.map_link || null;

  const useMyLocation = async () => {
    setLocating(true);
    try {
      set(await currentPosition());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not get your location.');
    } finally {
      setLocating(false);
    }
  };

  return (
    <fieldset className="text-sm">
      <legend className="mb-1 block text-xs font-medium text-muted-foreground">Location</legend>
      <div role="radiogroup" className="space-y-2">
        {OPTIONS.filter((o) => allowNone || o.mode !== 'none').map((option) => {
          const active = value.mode === option.mode;
          return (
            <div key={option.mode} className={cn('rounded-lg border', active ? 'border-maroon bg-[#FDF3F3]' : 'border-border bg-white')}>
              <button
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => set({ mode: option.mode })}
                className="flex w-full items-center gap-2 px-3 py-2 text-left font-medium"
              >
                <span className={cn('h-4 w-4 rounded-full border-2', active ? 'border-maroon bg-maroon shadow-[inset_0_0_0_2px_white]' : 'border-muted-foreground')} />
                {option.mode === 'society' ? <Building2 className="h-4 w-4 text-maroon" /> : option.mode === 'custom' ? <Navigation className="h-4 w-4 text-maroon" /> : null}
                {option.title}
              </button>

              {active && option.mode === 'society' ? (
                <div className="space-y-1 px-3 pb-3 text-xs">
                  <p>{settings?.address || 'The society address is not set yet (App Settings → General).'}</p>
                  {societyMap ? (
                    <a href={societyMap} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-maroon underline">
                      <MapPin className="h-3.5 w-3.5" /> View on map
                    </a>
                  ) : null}
                </div>
              ) : null}

              {active && option.mode === 'custom' ? (
                <div className="space-y-2 px-3 pb-3">
                  <Input aria-label="Venue address" placeholder="Street, area, city" value={value.venue_address} maxLength={512} onChange={(e) => set({ venue_address: e.target.value })} />
                  <Input
                    aria-label="Google Maps link or coordinates"
                    value={value.map_link}
                    placeholder="Google Maps link (https://…) or coordinates like 22.3072, 73.1812"
                    onChange={(e) => {
                      // Coordinates typed / pasted here become the pin; a full Google Maps link is kept and its
                      // coordinates become the pin as well (the app's map shows the place)
                      const coords = typedCoords(e.target.value);
                      if (coords) return set({ map_link: '', ...coords });
                      set({ map_link: e.target.value, ...(linkCoords(e.target.value) ?? {}) });
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" size="sm" variant="outline" className="border-maroon text-maroon" onClick={useMyLocation} disabled={locating}>
                      {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
                      {value.latitude != null ? 'Update pin to my location' : 'Use my current location'}
                    </Button>
                    {value.latitude != null && value.longitude != null ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#E6F6EC] px-2 py-1 text-xs text-[#1E8E4E]">
                        <MapPin className="h-3.5 w-3.5" /> Pin: {value.latitude}, {value.longitude}
                        <a className="underline" href={pinLink({ latitude: value.latitude, longitude: value.longitude })} target="_blank" rel="noreferrer">
                          open
                        </a>
                        <button type="button" aria-label="Remove pin" onClick={() => set({ latitude: null, longitude: null })}>
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      {value.mode !== 'none' ? <span className="mt-1 block text-xs text-muted-foreground">Shared with it on WhatsApp and shown on its map in the app.</span> : null}
      {error ? <span className="mt-1 block text-xs text-[#C62828]">{error}</span> : null}
    </fieldset>
  );
}
