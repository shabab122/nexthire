import { z } from 'zod';
import { HttpError } from './errors.js';

const text = (min, max) => z.string().trim().min(min).max(max);
export const safeUrl = z.union([
  z.literal(''),
  z
    .string()
    .trim()
    .url()
    .max(1000)
    .refine((value) => {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    }, 'Use a public HTTPS link without credentials'),
]);
export const categories = [
  'Engineering',
  'Design',
  'Marketing',
  'Business',
  'Data & Analytics',
  'Customer Success',
];
export const jobTypes = ['Full-time', 'Part-time', 'Contract', 'Internship'];
export const workModes = ['On-site', 'Hybrid', 'Remote'];
export const experienceLevels = ['Entry level', 'Mid level', 'Senior level'];
const skills = z.array(text(1, 40)).max(15);
export const passwordSchema = z
  .string()
  .min(8)
  .max(72)
  .refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Password must be at most 72 UTF-8 bytes',
  );
export const forgotPasswordSchema = z.object({ email: z.email().trim().toLowerCase().max(254) });
export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  password: passwordSchema,
});
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(100),
  password: passwordSchema,
});
export const logoUrlSchema = z.union([
  safeUrl,
  z
    .string()
    .max(80000)
    .refine((value) => {
      const match = /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value);
      if (!match) return false;
      const bytes = Buffer.from(match[2], 'base64');
      if (bytes.length > 60000 || bytes.length < 16) return false;
      return (
        (match[1] === 'png' && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') ||
        (match[1] === 'jpeg' && bytes.subarray(0, 3).toString('hex') === 'ffd8ff') ||
        (match[1] === 'webp' &&
          bytes.subarray(0, 4).toString() === 'RIFF' &&
          bytes.subarray(8, 12).toString() === 'WEBP')
      );
    }, 'Use a HTTPS logo URL or a PNG, JPEG or WebP image under 60 KB'),
]);
export const companySchema = z.object({
  name: text(2, 100),
  tagline: text(0, 160).default(''),
  description: text(0, 4000).default(''),
  website: safeUrl.default(''),
  logoUrl: logoUrlSchema.default(''),
  industry: text(0, 80).default(''),
  size: z.enum(['', '1–10', '11–50', '51–200', '201–500', '501–1000', '1000+']).default(''),
  location: text(0, 120).default(''),
  foundedYear: z.number().int().min(1800).max(new Date().getUTCFullYear()).nullable().default(null),
  benefits: z.array(text(2, 120)).max(12).default([]),
});
export const registerSchema = z
  .object({
    name: text(2, 80),
    email: z.email().trim().toLowerCase().max(254),
    password: z
      .string()
      .min(8)
      .max(72)
      .refine(
        (value) => Buffer.byteLength(value, 'utf8') <= 72,
        'Password must be at most 72 bytes',
      ),
    role: z.enum(['candidate', 'recruiter']),
    company: text(0, 100).default(''),
    discoverable: z.boolean().default(false),
  })
  .refine((data) => data.role !== 'recruiter' || data.company.length >= 2, {
    path: ['company'],
    message: 'Recruiters must provide a company name',
  });
export const loginSchema = z.object({
  email: z.email().trim().toLowerCase().max(254),
  password: z.string().min(1).max(100),
});
export const profileSchema = z.object({
  name: text(2, 80),
  headline: text(0, 160),
  location: text(0, 100),
  bio: text(0, 1500),
  company: text(0, 100),
  website: safeUrl,
  resumeUrl: safeUrl,
  skills,
  discoverable: z.boolean(),
});
export const jobSchema = z
  .object({
    title: text(4, 120),
    company: text(2, 100),
    location: text(2, 100),
    category: z.enum(categories),
    type: z.enum(jobTypes),
    workMode: z.enum(workModes),
    experience: z.enum(experienceLevels),
    salaryMin: z.number().int().min(0).max(100000000),
    salaryMax: z.number().int().min(0).max(100000000),
    currency: z.enum(['BDT', 'USD', 'EUR', 'GBP']),
    salaryPeriod: z.enum(['month', 'year']),
    description: text(80, 12000),
    responsibilities: z.array(text(5, 500)).min(1).max(20),
    requirements: z.array(text(5, 500)).min(1).max(20),
    benefits: z.array(text(2, 200)).max(15),
    skills,
    deadline: z.iso
      .date()
      .refine(
        (value) => value >= new Date().toISOString().slice(0, 10),
        'Deadline must be today or later',
      ),
    status: z.enum(['open', 'closed']).default('open'),
    companyId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
  })
  .refine((data) => data.salaryMax >= data.salaryMin, {
    path: ['salaryMax'],
    message: 'Maximum salary must be at least the minimum',
  });
export const applicationSchema = z
  .object({
    coverLetter: text(80, 5000),
    resumeUrl: safeUrl.default(''),
    resumeFileId: z
      .string()
      .regex(/^[a-f\d]{24}$/i)
      .optional(),
  })
  .refine((data) => Boolean(data.resumeUrl || data.resumeFileId), {
    message: 'Choose an uploaded CV or provide a public HTTPS resume link',
  });
export const contactSchema = z.object({
  name: text(2, 80),
  email: z.email().trim().toLowerCase().max(254),
  subject: text(4, 120),
  message: text(20, 3000),
});
export const idSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
export function validate(schema, value) {
  const result = schema.safeParse(value);
  if (!result.success) {
    const first = result.error.issues[0];
    throw new HttpError(400, `${first.path.join('.') || 'Request'}: ${first.message}`);
  }
  return result.data;
}
export function validId(value) {
  return validate(idSchema, value);
}
export function pagination(query, defaultLimit = 9) {
  const parsed = validate(
    z.object({
      page: z.coerce.number().int().min(1).max(10000).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(defaultLimit),
    }),
    query,
  );
  return { ...parsed, skip: (parsed.page - 1) * parsed.limit };
}
export function queryText(value, max = 100) {
  return validate(z.string().trim().max(max).default(''), value);
}
