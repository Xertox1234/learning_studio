# Putting the site online with Railway and Cloudflare

Status on 2026-12-27: the code is ready to try, nothing has been created, and no step below has been run. Each step that creates or pays for something waits for the owner.

Railway runs the app, PostgreSQL, Redis and the daily jobs. Cloudflare R2 holds uploaded files: pictures, lesson videos and the tutors' recordings. `.railway/railway.ts` describes the Railway part. `docker-compose.prod.yml` is the other way to run the site, on one server of your own.

## What is off there

- **Running Python** (`CODE_EXECUTION_ENABLED=False`): Railway can't start the containers it needs. "Run" answers 503 and says it isn't available. It is a switch, not a fallback. HTML and CSS puzzles never use it.
- **The playground, the project workspace and the code demos** (`PLAYGROUND_ENABLED=False`): not ready for visitors. Their pages lead to the courses and nothing links to them. The projects API still answers a signed-in member.

Both are on in development.

## Before the first deploy

1. **Cloudflare R2**: make a bucket, connect a custom domain to it (`media.<site>`), and make an access key for that bucket only. The bucket needs a CORS rule, or video captions don't load:

   ```json
   [{ "AllowedOrigins": ["https://<site>"], "AllowedMethods": ["GET"], "AllowedHeaders": ["Range"], "MaxAgeSeconds": 3600 }]
   ```

2. **Resend**: verify the domain and make a key for sending. Railway allows SMTP on the Pro plan only.
3. **Railway**: make an empty project and set a usage limit. Then, with the [Railway CLI](https://docs.railway.com/infrastructure-as-code):

   ```bash
   (cd .railway && npm install)
   railway link
   railway config plan     # shows what would change; changes nothing
   railway config apply    # asks before it changes anything
   ```

4. Give the `web` service an address, and type these into `web` and `daily-jobs` (`preserve()` in the file means "keep what the dashboard has"):

   | Variable | Value |
   | --- | --- |
   | `SECRET_KEY` | a new one, never the development key (`.env.example` has the command) |
   | `R2_BUCKET` | the bucket's name |
   | `R2_PUBLIC_HOST` | `media.<site>`, without `https://` |
   | `R2_ENDPOINT_URL` | `https://<account id>.r2.cloudflarestorage.com` |
   | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | the bucket's key |
   | `EMAIL_HOST_PASSWORD` | the Resend key |
   | `DEFAULT_FROM_EMAIL` | an address at the verified domain |
   | `SENTRY_DSN` | optional |

   The AI and Stripe variables are left out on purpose: without them those features are off.

5. When the site has its own domain, write it in `SITE_HOST` in `.railway/railway.ts` and apply again.

Once `web` exists, every merge to `main` deploys. Railway runs the migrations first, and keeps the old version if they fail or `/healthz/` doesn't answer 200.

## Once, on the new database

In a shell on the `web` service (`railway ssh`):

```bash
python manage.py create_wagtail_site
python manage.py seed_default_forum
python manage.py createsuperuser
python manage.py import_course content/courses/html
python manage.py load_pool content/courses/html
```

Then, in the Wagtail admin, set the site's host name (Settings, Sites) and the name in Django's Sites record, which emails use. Imported lessons are drafts until published. The videos and recordings are not in git, so they have to be uploaded: videos in the admin, recordings with `manage.py load_voice` from a computer that has them.

## Check on the live address

- [ ] Sign up, receive the email and confirm it
- [ ] Open a lesson: pictures, video, captions and the tutor's voice
- [ ] Practise, and post in the forum
- [ ] Upload an avatar; its address starts with the R2 host
- [ ] The log lines for a sign-in show your own address, not Railway's (rate limits depend on it)
- [ ] `/playground/` answers 404 and nothing links to it
- [ ] `daily-jobs` ran and succeeded

## Not done yet

- Accounts made before AI help is switched on get the "has ended" email once it is, because the trial counts from sign-up. Decide what they should get before adding the AI key.
- A nightly copy of the database outside Railway. Railway keeps its own daily, weekly and monthly backups of the volume, but those go if the account does.
- A restore, tried once, before real learners sign up.
