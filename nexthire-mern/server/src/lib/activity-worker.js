import { queueInterviewReminders, reconcileInterviewApplications } from './interviews.js';
import { processSavedSearches } from './discovery.js';

export function startActivityWorker() {
  let stopped = false,
    inFlight = null;
  const tick = () => {
    if (stopped || inFlight) return;
    inFlight = (async () => {
      await reconcileInterviewApplications();
      await queueInterviewReminders();
      await processSavedSearches();
    })()
      .catch(() =>
        console.error('Interview/job-alert worker paused after a database error; it will retry.'),
      )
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
