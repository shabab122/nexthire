import { queueInterviewReminders, reconcileInterviewApplications } from './interviews.js';
import { processSavedSearches } from './discovery.js';
import { withWriteLease } from './operation-state.js';
import { processBillingActivity } from './billing-worker.js';
import { recordOperationalError } from './monitoring.js';

export function startActivityWorker() {
  let stopped = false,
    inFlight = null;
  const tick = () => {
    if (stopped || inFlight) return;
    inFlight = withWriteLease(
      async () => {
        await reconcileInterviewApplications();
        await queueInterviewReminders();
        await processSavedSearches();
        await processBillingActivity();
      },
      { skipIfBusy: true },
    )
      .catch(() => recordOperationalError({ code: 'ACTIVITY_WORKER_FAILED', source: 'activity' }))
      .finally(() => {
        inFlight = null;
      });
  };
  const timer = setInterval(tick, 30000);
  timer.unref();
  tick();
  return async () => {
    stopped = true;
    clearInterval(timer);
    await inFlight;
  };
}
