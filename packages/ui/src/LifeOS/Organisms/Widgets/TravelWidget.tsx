import {
  type CustomField,
  mapsLink,
  nextTrip,
  parseTravel,
  safeHref,
  sortTrips,
  type TravelDoc,
  type TravelStep,
  type Trip,
  totalCost,
  tripCost,
} from '@kaihuman/formats';
import { ExternalLink, MapPin, Pencil, Plane } from 'lucide-preact';
import { useMemo } from 'preact/hooks';
import { cn } from '../../../utils';
import { Button } from '../../Atoms/Button';
import { MonoHeader, MonoText } from '../../Atoms/Typography';
import { CompactList, CompactWidgetLayout } from './CompactWidgetLayout';
import { money, STEP_FIELDS, STEP_ICON, STEP_LABEL } from './TravelMeta';

export interface TravelWidgetProps {
  content: string;
  mode?: 'SMALL' | 'FOCUS' | 'MOBILE_EXPANDED' | 'MOBILE_COLLAPSED';
  className?: string;
  /** Opens the trip editor; editing never happens in the widget itself. */
  onEditTrip?: (tripId: string) => void;
}

const localIsoDate = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const dayNumber = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y as number, (m as number) - 1, d as number) / 86_400_000;
};

const countdown = (trip: Trip, today: string): string => {
  if (!trip.start) return '';
  if (trip.start <= today) return 'now';
  const days = dayNumber(trip.start) - dayNumber(today);
  return days === 1 ? 'in 1 day' : `in ${days} days`;
};

const dateRange = (trip: Trip): string =>
  [trip.start, trip.end].filter(Boolean).join(' → ') || 'undated';

export const TravelWidget = ({
  content,
  mode = 'SMALL',
  className,
  onEditTrip,
}: TravelWidgetProps) => {
  const doc = useMemo(() => parseTravel(content), [content]);

  if (mode === 'SMALL' || mode === 'MOBILE_COLLAPSED') {
    return <Overview doc={doc} className={className} />;
  }

  const trips = sortTrips(doc.trips);

  const body =
    trips.length === 0 ? (
      <MonoText className="text-[var(--k-mut)] p-2">
        No trips yet. Use Add trip to create one.
      </MonoText>
    ) : (
      <div className="divide-y divide-[var(--k-edge)]">
        {trips.map((trip) => (
          <TripView key={trip.id} trip={trip} currency={doc.currency} onEdit={onEditTrip} />
        ))}
      </div>
    );

  if (mode === 'MOBILE_EXPANDED') {
    return (
      <CompactWidgetLayout className={className}>
        <CompactList>{body}</CompactList>
      </CompactWidgetLayout>
    );
  }

  return (
    <div className={cn('flex flex-col h-full w-full', className)}>
      <div className="p-2 flex justify-end items-center">
        <MonoText className="text-k-meta text-[var(--k-mut)]">
          {doc.trips.length} {doc.trips.length === 1 ? 'trip' : 'trips'} ·{' '}
          {money(totalCost(doc), doc.currency)}
        </MonoText>
      </div>
      <div className="flex-1 overflow-y-auto">{body}</div>
    </div>
  );
};

const Overview = ({ doc, className }: { doc: TravelDoc; className?: string }) => {
  if (doc.trips.length === 0) {
    return (
      <div
        className={cn(
          'flex flex-col h-full w-full justify-center items-center text-[var(--k-mut)]',
          className,
        )}
      >
        <Plane size={24} className="mb-2 opacity-50" />
        <MonoText>No trips yet</MonoText>
      </div>
    );
  }

  const today = localIsoDate(new Date());
  const next = nextTrip(doc, today);
  const stepTypes = next ? [...new Set(next.steps.map((s) => s.type))] : [];

  return (
    <div className={cn('flex flex-col h-full w-full justify-between p-3', className)}>
      {next ? (
        <div className="min-w-0">
          <MonoHeader className="text-k-row text-[var(--k-fg)] truncate">{next.title}</MonoHeader>
          <MonoText className="text-k-time tabular-nums text-[var(--k-mut)] block">
            {dateRange(next)}
          </MonoText>
          <MonoText className="text-k-body text-[var(--k-fg2)] block mt-1">
            {countdown(next, today)}
          </MonoText>
          <div className="flex gap-1.5 mt-2 text-[var(--k-mut)]">
            {stepTypes.map((type) => {
              const Icon = STEP_ICON[type];
              return <Icon key={type} size={16} strokeWidth={1.7} aria-label={STEP_LABEL[type]} />;
            })}
          </div>
        </div>
      ) : (
        <MonoText className="text-[var(--k-mut)]">No upcoming trips</MonoText>
      )}
      <MonoText className="text-k-meta text-[var(--k-mut)]">
        {doc.trips.length} {doc.trips.length === 1 ? 'trip' : 'trips'} ·{' '}
        {money(totalCost(doc), doc.currency)}
      </MonoText>
    </div>
  );
};

export const linkClass =
  'inline-flex items-center gap-1 text-k-meta text-[var(--k-acc-text)] hover:underline';
const fieldLabelClass = 'text-k-meta text-[var(--k-mut)]';

// User-typed URLs become links; anything but http(s) (e.g. javascript:) is not linked.
export { safeHref };

export const Detail = ({ label, value }: { label: string; value?: string }) =>
  value ? (
    <div className="min-w-0">
      <span className={fieldLabelClass}>{label}</span>
      <MonoText className="text-k-body text-[var(--k-fg)] block break-words">{value}</MonoText>
    </div>
  ) : null;

export const CustomList = ({ fields }: { fields: CustomField[] }) => (
  <>
    {fields.map((c, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: custom fields have no id, order is the identity
      <Detail key={i} label={c.key || 'Field'} value={c.value} />
    ))}
  </>
);

const TripView = ({
  trip,
  currency,
  onEdit,
}: {
  trip: Trip;
  currency: string;
  onEdit?: (tripId: string) => void;
}) => (
  <div className="py-2 px-2 flex flex-col gap-2">
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <MonoText className="text-k-row text-[var(--k-fg)] block truncate">
          {trip.title || 'Untitled trip'}
        </MonoText>
        <MonoText className="text-k-time tabular-nums text-[var(--k-mut)] block">
          {dateRange(trip)} · {money(tripCost(trip), currency)}
        </MonoText>
      </div>
      {onEdit && (
        <Button kind="ghost" size="sm" aria-label="Edit trip" onClick={() => onEdit(trip.id)}>
          <Pencil size={16} strokeWidth={1.7} /> Edit
        </Button>
      )}
    </div>
    <div className="grid grid-cols-2 gap-2">
      <Detail label="Destination" value={trip.destination} />
      <Detail label="Notes" value={trip.notes} />
      <CustomList fields={trip.custom} />
    </div>
    {trip.steps.map((step) => (
      <StepView key={step.id} step={step} currency={currency} />
    ))}
  </div>
);

const StepView = ({ step, currency }: { step: TravelStep; currency: string }) => {
  const Icon = STEP_ICON[step.type];
  const values = step as unknown as Record<string, string | number | undefined>;
  const maps = safeHref(mapsLink(step));
  const website = safeHref(step.website);
  return (
    <div className="rounded-[14px] bg-[var(--k-pane)] p-3 flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Icon size={16} strokeWidth={1.7} className="text-[var(--k-fg2)]" />
        <MonoText className="text-k-body text-[var(--k-fg)] flex-1">
          {STEP_LABEL[step.type]}
        </MonoText>
        {'cost' in step && (
          <MonoText className="text-k-meta text-[var(--k-mut)]">
            {money(step.cost, currency)}
          </MonoText>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {STEP_FIELDS[step.type].map((f) => (
          <Detail key={f.key} label={f.label} value={String(values[f.key] ?? '')} />
        ))}
        <Detail label="Address" value={step.address} />
        <CustomList fields={step.custom} />
      </div>
      {(website || maps) && (
        <div className="flex gap-3">
          {website && (
            <a href={website} target="_blank" rel="noopener noreferrer" className={linkClass}>
              <ExternalLink size={16} strokeWidth={1.7} /> Website
            </a>
          )}
          {maps && (
            <a href={maps} target="_blank" rel="noopener noreferrer" className={linkClass}>
              <MapPin size={16} strokeWidth={1.7} /> Open in Maps
            </a>
          )}
        </div>
      )}
    </div>
  );
};
