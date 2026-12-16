/**
 * Drifting Warrior — Sole Hourly Cloudflare Worker Cron Trigger (v12.6)
 * Fires EVERY HOUR (27 * * * * in wrangler.toml — :57 IST) as the ONLY scheduled trigger
 * dispatching GitHub Actions `auto-build.yml` via `workflow_dispatch` (GitHub native cron disabled).
 *
 * Anti-Overlap Guard:
 *   Before dispatching, checks the latest workflow runs and skips cleanly if a run is already
 *   active/queued OR was manually triggered within the last 40 minutes (prevents overlapping runs
 *   while guaranteeing every 60-minute hourly slot fires cleanly).
 *
 * Required Worker Secret:
 *   GH_PAT         - Fine-grained GitHub PAT with Actions: Read & Write on your repo
 * Optional Worker Secret:
 *   TRIGGER_SECRET - Bearer token to enable manual HTTP POST /trigger (disabled by default)
 *
 * Optional Worker Variables (defaults work for lohitash12/drifting-warrior-lohitash12):
 *   GH_OWNER      - GitHub username (default: "lohitash12")
 *   GH_REPO       - GitHub repository name (default: "drifting-warrior-lohitash12")
 *   GH_WORKFLOW   - Workflow filename (default: "auto-build.yml")
 *   GH_BRANCH     - Target branch (default: "main")
 */
const COOLDOWN_MS = 40 * 60 * 1000;

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(triggerGitHubBuild(env, { force: false }));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/trigger' && request.method === 'POST') {
      if (!env.TRIGGER_SECRET) {
        return new Response(
          JSON.stringify({ ok: false, error: 'Manual HTTP /trigger disabled (set TRIGGER_SECRET to enable)' }),
          { status: 403, headers: { 'Content-Type': 'application/json' } }
        );
      }
      const auth = request.headers.get('Authorization') || '';
      if (auth !== `Bearer ${env.TRIGGER_SECRET}`) {
        return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const force = url.searchParams.get('force') === '1';
      const result = await triggerGitHubBuild(env, { force });
      return new Response(JSON.stringify(result, null, 2), {
        status: result.ok ? 200 : 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return new Response(
      JSON.stringify({
        service: 'drifting-warrior-cron-trigger',
        version: 'v12.6',
        schedule: 'hourly (27 * * * * — :57 IST)',
        cooldownMinutes: 40,
        status: 'ready',
        target: `${env.GH_OWNER || 'lohitash12'}/${env.GH_REPO || 'drifting-warrior-lohitash12'}`,
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  },
};

async function triggerGitHubBuild(env, { force = false } = {}) {
  const token = env.GH_PAT;
  if (!token) {
    console.error('Missing GH_PAT secret in Cloudflare Worker environment.');
    return { ok: false, error: 'Missing GH_PAT secret' };
  }

  const owner = (env.GH_OWNER || 'lohitash12').trim();
  const repo = (env.GH_REPO || 'drifting-warrior-lohitash12').trim();
  const workflow = (env.GH_WORKFLOW || 'auto-build.yml').trim();
  const branch = (env.GH_BRANCH || 'main').trim();

  const getHeaders = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'User-Agent': 'drifting-warrior-cf-cron-v12.6',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  const postHeaders = {
    ...getHeaders,
    'Content-Type': 'application/json',
  };

  // Fail-open anti-duplicate check: skip if a run is active/queued OR started within the last 40 minutes
  if (!force) {
    try {
      const runsUrl = `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflow}/runs?per_page=5`;
      const runsRes = await fetch(runsUrl, { method: 'GET', headers: getHeaders, signal: AbortSignal.timeout(10_000) });
      if (runsRes.ok) {
        const runsData = await runsRes.json();
        const runs = Array.isArray(runsData.workflow_runs) ? runsData.workflow_runs : [];
        const activeStatuses = new Set(['in_progress', 'queued', 'waiting', 'pending', 'requested']);
        const activeRun = runs.find((r) => activeStatuses.has(r.status));
        if (activeRun) {
          console.log(`Skipping dispatch: run #${activeRun.run_number} is already ${activeRun.status}.`);
          return { ok: true, skipped: true, reason: `run_${activeRun.status}`, runNumber: activeRun.run_number };
        }
        const now = Date.now();
        const recentRun = runs.find((r) => {
          const ts = Date.parse(r.created_at || '');
          return Number.isFinite(ts) && now - ts < COOLDOWN_MS;
        });
        if (recentRun) {
          const minsAgo = Math.max(0, Math.round((now - Date.parse(recentRun.created_at)) / 60000));
          console.log(`Skipping dispatch: run #${recentRun.run_number} already ran ${minsAgo}m ago (40m hourly cooldown).`);
          return { ok: true, skipped: true, reason: 'recent_run_within_40m', runNumber: recentRun.run_number, minsAgo };
        }
      }
    } catch (err) {
      console.warn(`Active/recent run check failed (failing open to dispatch): ${err.message}`);
    }
  }

  const endpoint = `https://api.github.com/repos/${owner}/${repo}/actions/workflows/${workflow}/dispatches`;
  let res;
  try {
    res = await fetch(endpoint, {
      method: 'POST',
      headers: postHeaders,
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        ref: branch,
        inputs: {
          primary_model: 'gemini-4-hydrogen',
          milestones_per_run: '2',
          strict_model: 'false',
        },
      }),
    });
  } catch (netErr) {
    console.error(`GitHub dispatch network error: ${netErr.message}`);
    return { ok: false, error: `Network error: ${netErr.message}` };
  }

  if (res.ok) {
    console.log(`Dispatched ${owner}/${repo}/${workflow} on ${branch} (HTTP ${res.status}).`);
    return { ok: true, status: res.status, target: `${owner}/${repo}` };
  }

  const body = await res.text().catch(() => '');
  console.error(`GitHub dispatch failed (HTTP ${res.status}): ${body.slice(0, 400)}`);
  return { ok: false, status: res.status, error: body.slice(0, 400) };
}
