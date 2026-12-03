import { z } from 'zod';
import { activeJobFilter } from '../models/Job.js';
import {
  validate,
  queryText,
  categories,
  jobTypes,
  workModes,
  experienceLevels,
} from './validation.js';
import { assert, escapeRegex } from './errors.js';

export function buildJobSearch(query) {
  const filter = activeJobFilter();
  const q = queryText(query.q),
    location = queryText(query.location);
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: pattern }, { company: pattern }, { skills: pattern }];
  }
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  for (const [field, choices] of Object.entries({
    category: categories,
    type: jobTypes,
    workMode: workModes,
    experience: experienceLevels,
  })) {
    if (query[field]) filter[field] = validate(z.enum(choices), query[field]);
  }
  if (query.featured !== undefined && query.featured !== '')
    filter.featured = validate(z.enum(['true', 'false']), query.featured) === 'true';
  const sort = validate(
    z.enum(['newest', 'deadline', 'salary']).default('newest'),
    query.sort || undefined,
  );
  const sorting =
    sort === 'salary'
      ? { salaryMax: -1, _id: -1 }
      : sort === 'deadline'
        ? { deadline: 1, _id: -1 }
        : { createdAt: -1, _id: -1 };
  if (query.currency)
    filter.currency = validate(z.enum(['BDT', 'USD', 'EUR', 'GBP']), query.currency);
  if (sort === 'salary') {
    assert(filter.currency, 400, 'Select a currency before sorting by salary.');
    filter.salaryPeriod = validate(
      z.enum(['month', 'year']).default('month'),
      query.salaryPeriod || undefined,
    );
  }
  return { filter, sorting };
}
export const savedCriteriaSchema = z
  .object({
    q: z.string().trim().max(100).default(''),
    location: z.string().trim().max(100).default(''),
    category: z.union([z.literal(''), z.enum(categories)]).default(''),
    type: z.union([z.literal(''), z.enum(jobTypes)]).default(''),
    workMode: z.union([z.literal(''), z.enum(workModes)]).default(''),
    experience: z.union([z.literal(''), z.enum(experienceLevels)]).default(''),
    currency: z.union([z.literal(''), z.enum(['BDT', 'USD', 'EUR', 'GBP'])]).default(''),
    salaryPeriod: z.enum(['month', 'year']).default('month'),
    featured: z.enum(['', 'true', 'false']).default(''),
    sort: z.enum(['newest', 'deadline', 'salary']).default('newest'),
  })
  .strict()
  .refine((value) => value.sort !== 'salary' || Boolean(value.currency), {
    message: 'Select a currency before sorting by salary.',
  });
