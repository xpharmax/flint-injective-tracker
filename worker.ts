import vinextWorker from 'vinext/server/fetch-handler';

type WorkerEnv = Record<string, unknown> & { MONITOR_SECRET?: string };

export default {
  fetch(request: Request, env: WorkerEnv, context: ExecutionContext) {
    return vinextWorker.fetch(request, env, context);
  },

  scheduled(_controller: ScheduledController, env: WorkerEnv, context: ExecutionContext) {
    if (!env.MONITOR_SECRET) throw new Error('MONITOR_SECRET is not configured.');
    const request = new Request('https://flint.internal/api/monitor/check', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.MONITOR_SECRET}` },
    });
    context.waitUntil(
      vinextWorker.fetch(request, env, context).then(async (response: Response) => {
        const payload = await response.json() as { ok?: boolean; error?: string };
        if (!response.ok || payload.ok === false) {
          throw new Error(payload.error ?? `Cloud wallet check returned ${response.status}`);
        }
      }),
    );
  },
};
