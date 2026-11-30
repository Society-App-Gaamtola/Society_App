'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, ExternalLink, Eye, MousePointerClick, Pause, Play, Plus, TimerOff } from 'lucide-react';
import { ConfirmDialog, DetailList, Field, FileUpload, FormDialog, PageHeader, RowActions, StatCard, StatCardsSkeleton, StatusBadge, Tabs, ViewDialog } from '@/components/common';
import { DataTable, type Column } from '@/components/DataTable';
import { FilterBar } from '@/components/FilterBar';
import { Button, Input, NativeSelect } from '@/components/ui/primitives';
import { DEFAULT_PAGE_SIZE } from '@/config';
import { useAdsPage, useAdStatus, useDeleteAd, useSaveAd } from '@/hooks/useAds';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate, formatNumber, todayISO } from '@/lib/utils';
import { AD_STATE_LABEL, type Ad, type AdBody, type AdCounts, type AdQuery, type AdStatus } from '@/services/adminAds';
import { uploadAdImage } from '@/services/cloudinary';

/** Tabs: a status filter on GET /admin/ads; the counts come back with every page */
const TABS = {
  all: { label: 'All Campaigns', status: undefined },
  live: { label: 'Live', status: 'live' },
  scheduled: { label: 'Scheduled', status: 'scheduled' },
  paused: { label: 'Paused', status: 'paused' },
  ended: { label: 'Ended', status: 'ended' },
} as const satisfies Record<string, { label: string; status: AdQuery['status'] }>;
type TabKey = keyof typeof TABS;

/** Click-through rate: clicks per 100 views */
const ctr = (ad: Pick<Ad, 'views' | 'clicks'>) => (ad.views ? `${Math.round((ad.clicks / ad.views) * 1000) / 10}%` : '—');

/** A date 30 days after `day` (yyyy-mm-dd): the default end of a new campaign */
const plusDays = (day: string, days: number) => {
  const [y, m, d] = day.split('-').map(Number);
  const next = new Date(y, m - 1, d + days);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
};

const emptyDraft = (): AdBody => {
  const today = todayISO();
  return { title: '', sponsor_name: '', image_url: '', link_url: '', start_date: today, end_date: plusDays(today, 30), status: 'active', sort_order: 0 };
};

function AdForm({ open, onOpenChange, ad }: { open: boolean; onOpenChange: (open: boolean) => void; ad?: Ad }) {
  const save = useSaveAd();
  const [draft, setDraft] = useState<AdBody>(emptyDraft());
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setDraft(
      ad
        ? {
            title: ad.title,
            sponsor_name: ad.sponsor_name ?? '',
            image_url: ad.image_url,
            link_url: ad.link_url ?? '',
            start_date: ad.start_date,
            end_date: ad.end_date,
            status: ad.status,
            sort_order: ad.sort_order,
          }
        : emptyDraft(),
    );
  }, [open, ad]);

  const set = <K extends keyof AdBody>(key: K, value: AdBody[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = () => {
    const found: Record<string, string> = {};
    if (draft.title.trim().length < 2) found.title = 'Enter a campaign title.';
    if (!draft.image_url) found.image_url = 'Upload the banner image.';
    if (draft.link_url.trim() && !/^https?:\/\/\S+\.\S+/.test(draft.link_url.trim())) found.link_url = 'Enter the full link, starting with https://';
    if (!draft.start_date) found.start_date = 'Choose the start date.';
    if (!draft.end_date) found.end_date = 'Choose the end date.';
    else if (draft.end_date < draft.start_date) found.end_date = "The end date can't be before the start date.";
    setErrors(found);
    if (Object.keys(found).length) return;
    save.mutate(
      { id: ad?.id, body: { ...draft, title: draft.title.trim(), sponsor_name: draft.sponsor_name.trim(), link_url: draft.link_url.trim() } },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={ad ? 'Edit Campaign' : 'New Ad Campaign'}
      description="The banner shows in a slider on the app's Home screen while the campaign runs."
      submitLabel={ad ? 'Save Changes' : 'Create Campaign'}
      pending={save.isPending}
      onSubmit={submit}
      className="max-w-2xl"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Campaign Title" error={errors.title} className="sm:col-span-2">
          <Input value={draft.title} maxLength={128} onChange={(e) => set('title', e.target.value)} autoFocus />
        </Field>
        <Field label="Sponsor / Business Name">
          <Input value={draft.sponsor_name} maxLength={128} onChange={(e) => set('sponsor_name', e.target.value)} placeholder="Optional" />
        </Field>
        <Field label="Link (opens on tap)" error={errors.link_url}>
          <Input value={draft.link_url} onChange={(e) => set('link_url', e.target.value)} placeholder="https://… (optional)" />
        </Field>
        <Field label="Start Date" error={errors.start_date}>
          <Input type="date" value={draft.start_date} onChange={(e) => set('start_date', e.target.value)} />
        </Field>
        <Field label="End Date" error={errors.end_date}>
          <Input type="date" value={draft.end_date} min={draft.start_date} onChange={(e) => set('end_date', e.target.value)} />
        </Field>
        <Field label="Status">
          <NativeSelect value={draft.status} onChange={(e) => set('status', e.target.value as AdStatus)}>
            <option value="active">Active (shown while the dates run)</option>
            <option value="paused">Paused (hidden)</option>
          </NativeSelect>
        </Field>
        <Field label="Display Order (0 first)">
          <Input type="number" min={0} max={999} value={draft.sort_order} onChange={(e) => set('sort_order', Math.max(0, Math.min(999, Number(e.target.value) || 0)))} />
        </Field>
      </div>
      <Field label="Banner Image (wide, about 1200 × 500)" error={errors.image_url}>
        <FileUpload value={draft.image_url || null} onChange={(url) => set('image_url', url ?? '')} accept="image/*" label="Upload banner" maxMb={5} upload={uploadAdImage} />
      </Field>
    </FormDialog>
  );
}

export default function AdsPage() {
  const url = useUrlState();
  const tab: TabKey = (url.get('tab') as TabKey) in TABS ? (url.get('tab') as TabKey) : 'all';
  const query: AdQuery = {
    page: url.page,
    limit: DEFAULT_PAGE_SIZE,
    search: url.search || undefined,
    status: TABS[tab].status,
    sort: (url.sort?.field as AdQuery['sort']) ?? 'start',
    order: url.sort?.order ?? 'desc',
  };
  const list = useAdsPage(query);
  const setStatus = useAdStatus();
  const remove = useDeleteAd();
  const [form, setForm] = useState<{ open: boolean; ad?: Ad }>({ open: false });
  const [viewing, setViewing] = useState<Ad | null>(null);
  const [deleting, setDeleting] = useState<Ad | null>(null);
  const counts: AdCounts | undefined = list.data?.counts;
  const pageTotals = useMemo(
    () => (list.data?.ads ?? []).reduce((sum, ad) => ({ views: sum.views + ad.views, clicks: sum.clicks + ad.clicks }), { views: 0, clicks: 0 }),
    [list.data],
  );

  const columns = useMemo<Column<Ad>[]>(
    () => [
      {
        key: 'banner',
        header: 'Banner',
        render: (ad) => (
          <button type="button" onClick={() => setViewing(ad)} className="block h-12 w-28 overflow-hidden rounded-md border border-border bg-[#F5EEE4]" aria-label={`View ${ad.title}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={ad.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
        ),
      },
      {
        key: 'title',
        header: 'Campaign',
        render: (ad) => (
          <span>
            <span className="block font-medium">{ad.title}</span>
            <span className="block text-xs text-muted-foreground">{ad.sponsor_name || 'No sponsor name'}</span>
          </span>
        ),
      },
      { key: 'start', header: 'Starts', sortable: true, className: 'whitespace-nowrap px-4 py-3', render: (ad) => formatDate(ad.start_date) },
      { key: 'end', header: 'Ends', sortable: true, className: 'whitespace-nowrap px-4 py-3', render: (ad) => formatDate(ad.end_date) },
      { key: 'state', header: 'Status', render: (ad) => <StatusBadge status={AD_STATE_LABEL[ad.state]} /> },
      { key: 'views', header: 'Views', sortable: true, className: 'px-4 py-3 text-right', render: (ad) => formatNumber(ad.views) },
      { key: 'clicks', header: 'Clicks', sortable: true, className: 'px-4 py-3 text-right', render: (ad) => formatNumber(ad.clicks) },
      { key: 'ctr', header: 'CTR', className: 'px-4 py-3 text-right', render: (ad) => ctr(ad) },
      {
        key: 'actions',
        header: 'Actions',
        render: (ad) => (
          <RowActions
            label={ad.title}
            onEdit={() => setForm({ open: true, ad })}
            onView={() => setViewing(ad)}
            onDelete={() => setDeleting(ad)}
            more={[
              { label: 'Pause', icon: Pause, hidden: ad.status === 'paused', onSelect: () => setStatus.mutate({ id: ad.id, status: 'paused' }) },
              { label: 'Activate', icon: Play, hidden: ad.status === 'active', onSelect: () => setStatus.mutate({ id: ad.id, status: 'active' }) },
            ]}
          />
        ),
      },
    ],
    [setStatus],
  );

  return (
    <>
      <PageHeader
        title="Ads Campaigns"
        subtitle="Sponsor banners shown in a slider on the app's Home screen while their dates run"
        actions={
          <Button onClick={() => setForm({ open: true })}>
            <Plus className="h-4 w-4" /> New Campaign
          </Button>
        }
      />
      {!counts ? (
        <StatCardsSkeleton />
      ) : (
        <div className="mb-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard icon={CheckCircle2} value={counts.live} label="Live now" tone="green" />
          <StatCard icon={CalendarClock} value={counts.scheduled} label="Scheduled" tone="amber" />
          <StatCard icon={Eye} value={formatNumber(pageTotals.views)} label="Views (this page)" tone="orange" />
          <StatCard icon={MousePointerClick} value={formatNumber(pageTotals.clicks)} label="Clicks (this page)" tone="red" />
        </div>
      )}
      <Tabs
        tabs={(Object.keys(TABS) as TabKey[]).map((key) => ({ value: key, label: TABS[key].label, count: counts?.[key] }))}
        value={tab}
        onChange={(value) => url.setParams({ tab: value === 'all' ? undefined : value })}
      />
      <FilterBar searchPlaceholder="Search by campaign or sponsor..." keep={['tab']} />
      <DataTable
        columns={columns}
        rows={list.data?.ads}
        total={list.data?.pagination.total ?? 0}
        page={url.page}
        pageSize={DEFAULT_PAGE_SIZE}
        isLoading={list.isLoading}
        isFetching={list.isFetching}
        isError={list.isError}
        errorMessage={list.error?.message}
        onRetry={() => list.refetch()}
        sort={{ field: query.sort ?? 'start', order: query.order ?? 'desc' }}
        onSortChange={({ field, order }) => url.setParams({ sort: field, order })}
        onPageChange={(page) => url.setParams({ page })}
        itemLabel="campaigns"
        emptyMessage={tab === 'live' ? 'No campaign is running today.' : 'No ad campaigns yet. Create one to show a banner in the app.'}
      />

      <AdForm open={form.open} ad={form.ad} onOpenChange={(open) => setForm((f) => ({ ...f, open }))} />
      <ViewDialog
        open={!!viewing}
        onOpenChange={(open) => !open && setViewing(null)}
        title={viewing?.title ?? ''}
        className="max-w-2xl"
        footer={
          viewing ? (
            <Button variant="outline" onClick={() => setForm({ open: true, ad: viewing })}>
              Edit
            </Button>
          ) : null
        }
      >
        {viewing ? (
          <div className="space-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewing.image_url} alt={viewing.title} className="max-h-72 w-full rounded-lg object-contain" />
            <DetailList
              items={[
                ['Sponsor', viewing.sponsor_name || '—'],
                ['Status', <StatusBadge key="s" status={AD_STATE_LABEL[viewing.state]} />],
                ['Runs', `${formatDate(viewing.start_date)} – ${formatDate(viewing.end_date)}`],
                [
                  'Link',
                  viewing.link_url ? (
                    <a key="l" href={viewing.link_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-maroon underline">
                      {viewing.link_url} <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    'No link'
                  ),
                ],
                ['Display Order', String(viewing.sort_order)],
                ['Views', formatNumber(viewing.views)],
                ['Clicks', `${formatNumber(viewing.clicks)} (${ctr(viewing)})`],
              ]}
            />
            {viewing.state === 'ended' ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <TimerOff className="h-4 w-4" /> This campaign has ended. Edit its dates to run it again.
              </p>
            ) : null}
          </div>
        ) : null}
      </ViewDialog>
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`Delete "${deleting?.title ?? ''}"?`}
        description="The banner stops showing in the app. Its views and clicks are deleted with it."
        confirmLabel="Delete"
        destructive
        onConfirm={() => deleting && remove.mutate(deleting.id)}
      />
    </>
  );
}
