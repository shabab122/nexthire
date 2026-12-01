import { AuditLog } from '../models/AuditLog.js';

export async function audit(user, action, target, detail = '') {
  await AuditLog.create({
    actor: user?._id,
    action,
    target: String(target || ''),
    detail: detail.slice(0, 1000),
  });
}
