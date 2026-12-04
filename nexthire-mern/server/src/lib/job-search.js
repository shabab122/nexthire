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

const amount = z
  .union([
    z.literal(''),
    z.number().int().min(0).max(100000000),
    z
      .string()
      .regex(/^\d{1,9}$/)
      .transform(Number)
      .refine((n) => n <= 100000000),
  ])
  .default('');
export const searchCriteriaSchema = z
  .object({
    q: z.string().trim().max(100).default(''),
    location: z.string().trim().max(100).default(''),
    category: z.union([z.literal(''), z.enum(categories)]).default(''),
    type: z.union([z.literal(''), z.enum(jobTypes)]).default(''),
    workMode: z.union([z.literal(''), z.enum(workModes)]).default(''),
    experience: z.union([z.literal(''), z.enum(experienceLevels)]).default(''),
    currency: z.union([z.literal(''), z.enum(['BDT', 'USD', 'EUR', 'GBP'])]).default(''),
    salaryPeriod: z.enum(['month', 'year']).default('month'),
    salaryMin: amount,
    salaryMax: amount,
    skills: z.string().trim().max(220).default(''),
    postedWithin: z.enum(['', '1', '3', '7', '14', '30', '90']).default(''),
    searchMode: z.enum(['keyword', 'indexed']).default('keyword'),
    featured: z.enum(['', 'true', 'false']).default(''),
    sort: z.enum(['newest', 'deadline', 'salary', 'relevance']).default('newest'),
  })
  .superRefine((data, context) => {
    if (
      (data.sort === 'salary' || data.salaryMin !== '' || data.salaryMax !== '') &&
      !data.currency
    )
      context.addIssue({
        code: 'custom',
        message: 'Select a currency when filtering or sorting salary.',
      });
    if (data.salaryMin !== '' && data.salaryMax !== '' && data.salaryMax < data.salaryMin)
      context.addIssue({ code: 'custom', message: 'Maximum salary must be at least the minimum.' });
    const skills = data.skills
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (skills.length > 5 || skills.some((value) => value.length > 40))
      context.addIssue({
        code: 'custom',
        message: 'Use up to five skills, at most 40 characters each.',
      });
    if (data.sort === 'relevance' && (data.searchMode !== 'indexed' || !data.q))
      context.addIssue({
        code: 'custom',
        message: 'Relevance sorting requires an indexed keyword search.',
      });
  });
export const savedCriteriaSchema = searchCriteriaSchema.strict();
export function buildJobSearch(query) {
  // Old saved searches and existing query strings remain compatible.
  const data = validate(searchCriteriaSchema, query);
  const filter = activeJobFilter(),
    { q, location } = data;
  if (q && data.searchMode === 'indexed') {
    const terms = q.match(/[\p{L}\p{N}+#.]+/gu)?.slice(0, 10) || [];
    assert(terms.length, 400, 'Enter words or skills for indexed search.');
    filter.$text = { $search: terms.map((value) => '"' + value + '"').join(' ') };
  } else if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: pattern }, { company: pattern }, { skills: pattern }];
  }
  if (location) filter.location = new RegExp(escapeRegex(location), 'i');
  for (const field of ['category', 'type', 'workMode', 'experience', 'currency'])
    if (data[field]) filter[field] = data[field];
  if (data.featured !== '') filter.featured = data.featured === 'true';
  if (data.sort === 'salary' || data.salaryMin !== '' || data.salaryMax !== '')
    filter.salaryPeriod = data.salaryPeriod;
  if (data.salaryMin !== '') filter.salaryMax = { $gte: data.salaryMin };
  if (data.salaryMax !== '') filter.salaryMin = { $lte: data.salaryMax };
  const skills = [
    ...new Set(
      data.skills
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  ];
  if (skills.length)
    filter.skills = {
      $all: skills.map((value) => new RegExp('^' + escapeRegex(value) + '$', 'i')),
    };
  if (data.postedWithin)
    filter.publishedAt = { $gte: new Date(Date.now() - Number(data.postedWithin) * 86400000) };
  const sorting =
    data.sort === 'salary'
      ? { salaryMax: -1, _id: -1 }
      : data.sort === 'deadline'
        ? { deadline: 1, _id: -1 }
        : data.sort === 'relevance'
          ? { _searchScore: -1, _id: -1 }
          : { _promotionRank: -1, createdAt: -1, _id: -1 };
  return { filter, sorting, criteria: data, indexed: Boolean(filter.$text) };
}
export function searchPipeline({ filter, sorting, indexed }, skip, limit) {
  return [
    { $match: filter },
    {
      $set: {
        _promotionRank: {
          $cond: [{ $gt: [{ $ifNull: ['$promotedUntil', new Date(0)] }, new Date()] }, 1, 0],
        },
        ...(indexed ? { _searchScore: { $meta: 'textScore' } } : {}),
      },
    },
    { $sort: sorting },
    { $skip: skip },
    { $limit: limit },
    { $project: { _promotionRank: 0, _searchScore: 0 } },
  ];
}
