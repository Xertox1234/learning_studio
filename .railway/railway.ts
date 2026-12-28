// The live site on Railway: the app, PostgreSQL, Redis and the daily jobs.
// docs/deployment-railway.md says how to preview and apply this. Nothing applies it by itself.
import { defineRailway, github, postgres, preserve, project, redis, service } from 'railway/iac'

// The name visitors type. Railway's own address until the site has a domain: then write it here.
const SITE_HOST = '${{web.RAILWAY_PUBLIC_DOMAIN}}'

export default defineRailway(() => {
  // The database's volume is backed up every day, week and month.
  const db = postgres('db', { volume: { backupSchedules: ['DAILY', 'WEEKLY', 'MONTHLY'] } })
  const cache = redis('cache')

  const source = github('Xertox1234/learning_studio', { branch: 'main' })
  const build = { builder: 'DOCKERFILE' as const, dockerfilePath: 'Dockerfile.prod' }

  // preserve() keeps the value typed in Railway's dashboard: no secret is written in this file.
  const env = {
    DJANGO_SETTINGS_MODULE: 'learning_community.settings.production',
    SECRET_KEY: preserve(),
    // The second name is the one Railway's health check asks for.
    ALLOWED_HOSTS: `${SITE_HOST},healthcheck.railway.app`,
    CSRF_TRUSTED_ORIGINS: `https://${SITE_HOST}`,
    FRONTEND_BASE_URL: `https://${SITE_HOST}`,
    WAGTAILADMIN_BASE_URL: `https://${SITE_HOST}`,
    NUM_PROXIES: '1',
    CLIENT_IP_FROM_X_REAL_IP: 'True',

    DB_NAME: db.env.PGDATABASE,
    DB_USER: db.env.PGUSER,
    DB_PASSWORD: db.env.PGPASSWORD,
    DB_HOST: db.env.PGHOST,
    DB_PORT: db.env.PGPORT,
    REDIS_URL: cache.env.REDIS_URL,

    // Railway can't start the containers that learners' Python runs in.
    CODE_EXECUTION_ENABLED: 'False',
    // Not ready for visitors; it stays on in development.
    PLAYGROUND_ENABLED: 'False',

    // Uploaded files, in Cloudflare R2. A Railway container's own disk is emptied by every deploy.
    R2_BUCKET: preserve(),
    R2_PUBLIC_HOST: preserve(),
    R2_ENDPOINT_URL: preserve(),
    R2_ACCESS_KEY_ID: preserve(),
    R2_SECRET_ACCESS_KEY: preserve(),

    EMAIL_HOST: 'smtp.resend.com',
    EMAIL_PORT: '587',
    EMAIL_HOST_USER: 'resend',
    EMAIL_HOST_PASSWORD: preserve(),
    DEFAULT_FROM_EMAIL: preserve(),
    SENTRY_DSN: preserve(),
  }

  const web = service('web', {
    source,
    build,
    // Dockerfile.prod's own command listens on 8000.
    env: { ...env, PORT: '8000' },
    preDeploy: 'python manage.py migrate --noinput',
    healthcheck: '/healthz/',
  })

  const daily = service('daily-jobs', {
    source,
    build,
    env,
    startCommand: 'python manage.py run_daily_jobs',
    // 10:00 UTC, the middle of the night in Alberta.
    deploy: { cronSchedule: '0 10 * * *', restartPolicyType: 'NEVER' },
  })

  return project('learning-studio', { resources: [db, cache, web, daily] })
})
