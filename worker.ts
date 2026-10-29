import vinextWorker from 'vinext/server/fetch-handler';

type WorkerEnv = Record<string, unknown>;

export default {
  fetch(request: Request, env: WorkerEnv, context: ExecutionContext) {
    return vinextWorker.fetch(request, env, context);
  },

  scheduled(_controller: ScheduledController, env: WorkerEnv, context: ExecutionContext) {
    const request = new Request('https://flint.internal/api/monitor/check');
    context.waitUntil(
      vinextWorker.fetch(request, env, context).then(async (response) => {
        if (!response.ok) throw new Error(`Cloud wallet check returned ${response.status}: ${await response.text()}`);
      }),
    );
  },
};
