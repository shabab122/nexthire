export const initials = (name) =>
  (name || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
export function colorClass(name) {
  return `tone-${[...(name || '')].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 5}`;
}
export function salary(job) {
  const amount = (value) =>
    new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 0,
      notation: value >= 10000 ? 'compact' : 'standard',
    }).format(value);
  return `${job.currency} ${amount(job.salaryMin)}–${amount(job.salaryMax)}/${job.salaryPeriod === 'month' ? 'mo' : 'yr'}`;
}
export const dateLabel = (value) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export function timeAgo(value) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(value)) / 86400000));
  return days === 0 ? 'Posted today' : days === 1 ? 'Posted yesterday' : `Posted ${days} days ago`;
}
export function jobIsOpen(job) {
  return (
    job?.status === 'open' &&
    new Date(job.deadline).toISOString().slice(0, 10) >= new Date().toISOString().slice(0, 10)
  );
}
export const statusLabel = (status) =>
  ({
    submitted: 'Submitted',
    reviewing: 'In review',
    shortlisted: 'Shortlisted',
    rejected: 'Not selected',
    hired: 'Hired',
    withdrawn: 'Withdrawn',
    open: 'Open',
    closed: 'Closed',
    deleted: 'Removed',
  })[status] || status;
