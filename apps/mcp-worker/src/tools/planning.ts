/** Events, vacation plans and trips. */
import {
  addDestination,
  addEventEntry,
  addStep,
  addTrip,
  DESTINATION_STATUSES,
  type Destination,
  emptyDestination,
  emptyStep,
  parseEvents,
  STEP_FIELDS,
  STEP_TYPES,
  type StepType,
  serializeEvents,
  serializeTravel,
  serializeVacation,
  type TravelStep,
  type Trip,
  updateDestination,
  updateStep,
  updateTrip,
  type VacationDoc,
} from '@kaihuman/formats';
import { z } from 'zod';
import { eventIds, indexOfId, parseTravelFile, parseVacationFile } from '../entries.js';
import { ToolError } from '../errors.js';
import {
  AMOUNT,
  clearable,
  DATE,
  FILE,
  ID,
  LINE,
  patchOf,
  required,
  TEXT,
  type ToolContext,
  tool,
  URL_INPUT,
} from './toolkit.js';

const CURRENCY = z.string().regex(/^[A-Z]{3}$/, 'Use a code like EUR');
const CUSTOM = z
  .array(z.strictObject({ key: z.string().min(1).max(200), value: z.string().max(2000) }))
  .max(50)
  .describe('Extra labelled fields; replaces the existing ones');

const checkRange = (from: string | undefined, to: string | undefined): void => {
  if (to && !from) throw new ToolError('Add a start date too.');
  if (from && to && to < from) throw new ToolError('The end date is before the start date.');
};

export function registerPlanningTools(ctx: ToolContext): void {
  const { workspace } = ctx;

  tool(
    ctx,
    'event_save',
    'write',
    'Add or change an event',
    'Without id a new event or birthday is added (name and start_date needed). With id, only the given fields change.',
    {
      file: FILE,
      id: ID.optional(),
      name: LINE.optional(),
      type: z.enum(['general', 'birthday']).optional().describe('A birthday repeats every year'),
      start_date: DATE.optional().describe('For a birthday the date of birth'),
      end_date: DATE.optional(),
    },
    async ({ file, id, name, type, start_date, end_date }) =>
      workspace.edit('events', file, id ? 'change an event' : 'add an event', (content) => {
        const { entries } = parseEvents(content);
        const index = id ? indexOfId(eventIds(entries), id) : -1;
        const old = entries[index];
        const startDate = start_date ?? old?.startDate ?? required(start_date, 'start_date');
        // Moving a one-day event moves its end with it.
        const oneDay = old !== undefined && old.endDate === old.startDate;
        const endDate = end_date ?? (oneDay ? startDate : old?.endDate);
        // Goes through the shared add, which holds the format's rules.
        const added = parseEvents(
          addEventEntry('', {
            name: name ?? old?.name ?? required(name, 'name'),
            type: type ?? old?.type ?? 'general',
            startDate,
            endDate,
          }),
        ).entries;
        return serializeEvents({
          entries: old ? entries.toSpliced(index, 1, ...added) : [...entries, ...added],
        });
      }),
  );

  tool(
    ctx,
    'vacation_update',
    'write',
    'Update a vacation',
    'Changes a vacation plan’s dates, budget, travellers, title or notes. Fields left out stay; null clears one.',
    {
      file: FILE,
      title: LINE.optional(),
      from: clearable(DATE),
      to: clearable(DATE),
      budget: clearable(AMOUNT.nonnegative()),
      currency: CURRENCY.optional(),
      travelers: clearable(z.number().int().min(1).max(1000)),
      notes: clearable(TEXT),
      custom: CUSTOM.optional(),
    },
    async ({ file, ...fields }) => {
      let vacation: unknown;
      const saved = await workspace.edit('vacation', file, 'update the vacation', (content) => {
        const doc: VacationDoc = { ...parseVacationFile(content), ...patchOf(fields) };
        checkRange(doc.from, doc.to);
        const { destinations: _d, version: _v, ...shown } = doc;
        vacation = shown;
        return serializeVacation(doc);
      });
      return { ...saved, vacation };
    },
  );

  tool(
    ctx,
    'vacation_save_destination',
    'write',
    'Add or change a destination',
    'A candidate destination of a vacation plan. Without id a new one is added (name needed). With id, fields left out stay and null clears one.',
    {
      file: FILE,
      id: ID.optional(),
      name: LINE.optional(),
      status: z.enum(DESTINATION_STATUSES as [Destination['status']]).optional(),
      rating: clearable(z.number().int().min(1).max(5)),
      price: clearable(AMOUNT.nonnegative()),
      duration: clearable(LINE).describe('Free text, e.g. “5 nights”'),
      website: clearable(URL_INPUT),
      address: clearable(LINE),
      maps_url: clearable(URL_INPUT),
      notes: clearable(TEXT),
      custom: CUSTOM.optional(),
    },
    async ({ file, id, maps_url, ...fields }) => {
      let destination: unknown;
      const saved = await workspace.edit('vacation', file, 'save a destination', (content) => {
        const doc = parseVacationFile(content);
        const patch = patchOf({ ...fields, mapsUrl: maps_url });
        let key = id;
        let next: VacationDoc;
        if (key) {
          indexOfId(
            doc.destinations.map((d) => d.id),
            key,
          );
          next = updateDestination(doc, key, patch);
        } else {
          required(fields.name, 'name');
          const added = { ...emptyDestination(), ...patch };
          key = added.id;
          next = addDestination(doc, added);
        }
        destination = next.destinations.find((d) => d.id === key);
        return serializeVacation(next);
      });
      return { ...saved, destination };
    },
  );

  tool(
    ctx,
    'travel_save_trip',
    'write',
    'Add or change a trip',
    'Without id a new trip is added (title needed). With id, fields left out stay and null clears one. Flights, trains, hotels and so on are steps: travel_save_step.',
    {
      file: FILE,
      id: ID.optional(),
      title: LINE.optional(),
      start: clearable(DATE),
      end: clearable(DATE),
      destination: clearable(LINE),
      notes: clearable(TEXT),
      custom: CUSTOM.optional(),
    },
    async ({ file, id, ...fields }) => {
      let trip: Trip | undefined;
      const saved = await workspace.edit('travel', file, 'save a trip', (content) => {
        const doc = parseTravelFile(content);
        const patch = patchOf(fields);
        const key = id ?? crypto.randomUUID();
        if (id) {
          indexOfId(
            doc.trips.map((t) => t.id),
            id,
          );
        }
        const next = id
          ? updateTrip(doc, id, patch)
          : addTrip(doc, { ...patch, title: required(fields.title, 'title') }, key);
        trip = next.trips.find((t) => t.id === key);
        checkRange(trip?.start, trip?.end);
        return serializeTravel(next);
      });
      return { ...saved, trip };
    },
  );

  const fieldGuide = STEP_TYPES.map(
    (type) => `${type}: ${STEP_FIELDS[type].map((f) => f.key).join(', ')}`,
  ).join('; ');

  tool(
    ctx,
    'travel_save_step',
    'write',
    'Add or change a trip step',
    'A flight, train, hotel, rental, car toll or other step of a trip. Without id a new one is added (trip_id and type needed). With id, only the given fields change.',
    {
      file: FILE,
      trip_id: ID.optional(),
      id: ID.optional().describe('Id of the step to change'),
      type: z.enum(STEP_TYPES as [StepType, ...StepType[]]).optional(),
      fields: z
        .record(z.string(), LINE)
        .default({})
        .describe(
          `By type: ${fieldGuide}. For a hotel, from and to are the check-in and check-out dates.`,
        ),
      cost: AMOUNT.nonnegative().optional().describe('In the widget’s currency; not for general'),
      website: clearable(URL_INPUT),
      address: clearable(LINE),
      maps_url: clearable(URL_INPUT),
      custom: CUSTOM.optional(),
    },
    async ({ file, trip_id, id, type, fields, cost, website, address, maps_url, custom }) => {
      let step: TravelStep | undefined;
      const saved = await workspace.edit('travel', file, 'save a trip step', (content) => {
        const doc = parseTravelFile(content);
        const trip = id
          ? doc.trips.find((t) => t.steps.some((s) => s.id === id))
          : doc.trips.find((t) => t.id === required(trip_id, 'trip_id'));
        if (!trip) throw new ToolError('There is no such trip or step. Read the widget for ids.');
        const old = trip.steps.find((s) => s.id === id);
        const kind = old?.type ?? required(type, 'type');
        if (old && type && type !== old.type) {
          throw new ToolError('A step keeps its type. Delete it and add a new one.');
        }
        const allowed = STEP_FIELDS[kind];
        for (const [key, value] of Object.entries(fields)) {
          const field = allowed.find((f) => f.key === key);
          if (!field) {
            const names = allowed.map((f) => f.key).join(', ');
            throw new ToolError(`A ${kind} step has no “${key}”. It has: ${names}`);
          }
          if (field.type === 'date' && !DATE.safeParse(value).success) {
            throw new ToolError(`"${key}" must be a date, YYYY-MM-DD.`);
          }
        }
        if (cost !== undefined && kind === 'general') {
          throw new ToolError('A general step has no cost.');
        }
        const patch = {
          ...fields,
          ...patchOf({ cost, website, address, mapsUrl: maps_url, custom }),
        } as Partial<TravelStep>;
        const base = old ?? emptyStep(kind);
        const next = old
          ? updateStep(doc, trip.id, old.id, patch)
          : addStep(doc, trip.id, { ...base, ...patch } as TravelStep);
        step = next.trips.flatMap((t) => t.steps).find((s) => s.id === base.id);
        return serializeTravel(next);
      });
      return { ...saved, step };
    },
  );

  tool(
    ctx,
    'travel_set_currency',
    'write',
    'Set the travel currency',
    'The currency all costs of a travel widget are in. Amounts are not converted.',
    { file: FILE, currency: CURRENCY },
    async ({ file, currency }) =>
      workspace.edit('travel', file, 'set the currency', (content) =>
        serializeTravel({ ...parseTravelFile(content), currency }),
      ),
  );
}
