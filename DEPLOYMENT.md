# DriveEase deployment preparation

## Release approval

- Confirm DriveEase is a personal, non-commercial demo for Vercel Hobby. Check that Railway offers Free or a no-card Trial in the target account and accepts both API and MySQL services before provisioning.
- Review the release diff and stage only the approved application files and deployment configuration. Keep the existing staged Git hygiene removals. Confirm that any reuse of the historical seed password has been handled. The environment-based seed is the release version.
- Keep GitHub integrations disconnected or automatic deployments disabled until the release and deployments are approved.

## Railway API and database

1. After approval, create a Free project with a private MySQL service named `MySQL` and an API service using this repository's root `Dockerfile`. Set its HTTP healthcheck path to `/`. The container listens on Railway's `PORT`.
2. Add these API service variables using Railway's private MySQL references. Adjust the service name if it differs.

   | API variable | Railway reference |
   | --- | --- |
   | `DB_HOST` | `${{MySQL.MYSQLHOST}}` |
   | `DB_PORT` | `${{MySQL.MYSQLPORT}}` |
   | `DB_NAME` | `${{MySQL.MYSQLDATABASE}}` |
   | `DB_USER` | `${{MySQL.MYSQLUSER}}` |
   | `DB_PASSWORD` | `${{MySQL.MYSQLPASSWORD}}` |

   Set a newly generated secret in `JWT_SECRET_KEY`, `JWT_ALGORITHM=HS256`, and `ACCESS_TOKEN_EXPIRE_MINUTES=30`. Put the stable Vercel HTTPS origin in `CORS_ALLOWED_ORIGINS` without a path. Use comma-separated exact origins if an approved preview also needs API access.
3. After separate migration approval, verify the private database target is the new, empty Railway database and run `python -m alembic upgrade head` once from the API service environment. The API startup does not migrate. Create the administrator separately with `python -m backend.seed` and the four temporary `RENTAL_ADMIN_*` variables. Use a new password and remove the temporary variables immediately. Keep the local database and its records separate.
4. Enable public HTTPS on the API service only. Keep MySQL on the private network.

## Vercel frontend

1. After deployment approval, import the approved release with Root Directory `frontend/react`, Vite preset and Node.js 24.x. Set `VITE_API_BASE_URL` to the Railway HTTPS URL ending in `/api` before building. Keep credentials in Railway only.
2. Deploy using `vercel.json`. Its build uses root-relative routes and its rewrite serves the SPA for direct links. The existing GitHub Pages base remains available for plain Vite builds.
3. Verify the API root, catalog and quote, then refresh a direct vehicle route and an admin route. Check each demo image and sign-in flow on the deployed origins. Only add demo records or run mutation checks with separate approval.

[Railway Free plan](https://docs.railway.com/pricing/free-plan) ? [Railway MySQL](https://docs.railway.com/databases/mysql) ? [Vercel Hobby](https://vercel.com/docs/plans/hobby) ? [Vercel Vite routing](https://vercel.com/docs/frameworks/frontend/vite)
