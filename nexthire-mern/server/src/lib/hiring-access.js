import { Application } from '../models/Application.js';
import { Job } from '../models/Job.js';
import { validId } from './validation.js';
import { assert } from './errors.js';
import { canManageJob } from './companies.js';

export async function applicationAccess(id, user, { hiringOnly = false } = {}) {
  const application = await Application.findById(validId(id));
  assert(application, 404, 'Application not found.');
  const job = await Job.findById(application.job);
  assert(job, 404, 'The job linked to this application is unavailable.');
  const own = user.role === 'candidate' && String(application.candidate) === String(user._id);
  const manages = await canManageJob(user, job);
  assert(hiringOnly ? manages : own || manages, 403, 'You do not have access to this application.');
  return { application, job, own, manages };
}
