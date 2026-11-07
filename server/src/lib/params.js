import { z } from 'zod';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const idParam = z.object({ id: objectId });

// Date filters are exact instants ("2026-11-07T00:00:00+05:00"): the browser sends the
// start and end of the day in its own time zone.
export const instant = z.iso.datetime({ offset: true }).transform((v) => new Date(v));
