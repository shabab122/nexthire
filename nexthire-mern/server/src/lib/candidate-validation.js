import { z } from 'zod';
import { safeUrl } from './validation.js';

const text = (min, max) => z.string().trim().min(min).max(max);
const month = z.union([z.literal(''), z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/)]);
const period = (data) =>
  (!data.endDate || !data.startDate || data.endDate >= data.startDate) &&
  (!data.current || !data.endDate) &&
  (!data.startDate || data.startDate <= new Date().toISOString().slice(0, 7));
const education = z
  .object({
    institution: text(2, 150),
    degree: text(2, 120),
    fieldOfStudy: text(0, 120).default(''),
    startDate: month.default(''),
    endDate: month.default(''),
    current: z.boolean().default(false),
    description: text(0, 1200).default(''),
  })
  .refine(period, { message: 'Use valid education dates; a current entry has no end date' });
const experience = z
  .object({
    company: text(2, 150),
    title: text(2, 120),
    location: text(0, 120).default(''),
    startDate: month.default(''),
    endDate: month.default(''),
    current: z.boolean().default(false),
    description: text(0, 2000).default(''),
  })
  .refine(period, { message: 'Use valid work dates; a current role has no end date' });
const project = z.object({
  title: text(2, 150),
  description: text(10, 2000),
  url: safeUrl.default(''),
  technologies: z.array(text(1, 40)).max(15).default([]),
});
const certification = z
  .object({
    name: text(2, 150),
    issuer: text(2, 150),
    issueDate: month.default(''),
    expiryDate: month.default(''),
    credentialId: text(0, 120).default(''),
    credentialUrl: safeUrl.default(''),
  })
  .refine((value) => !value.expiryDate || !value.issueDate || value.expiryDate >= value.issueDate, {
    message: 'Certification expiry must not be before its issue date',
  });
export const candidateProfileSchema = z.object({
  education: z.array(education).max(10).default([]),
  experience: z.array(experience).max(15).default([]),
  projects: z.array(project).max(12).default([]),
  certifications: z.array(certification).max(15).default([]),
});
