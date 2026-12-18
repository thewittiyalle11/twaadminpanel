# TWA Atelier Admin

Next.js admin interface for the TWA storefront. The UI calls same-origin server routes; the routes use a MySQL repository (`src/lib/admin-data.ts`) so credentials and SQL stay on the server.

## Run locally

```bash
cp .env.example .env.local
npm install
npm run dev
```

The admin app runs at [http://localhost:3002](http://localhost:3002). Copy the database URL, username, and password from your existing server environment into the matching `SPRING_DATASOURCE_*` variables in `.env.local`. Also set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and a long random `ADMIN_SESSION_SECRET`. Never use `NEXT_PUBLIC_` for database or admin credentials. These values are server-only and `.env.local` is gitignored.

Admin access uses a signed, HTTP-only, same-site session cookie. The database pool is created on the server with TLS when `useSSL=true`; the browser never connects to MySQL. If the MySQL server uses a private CA, set `SPRING_DATASOURCE_SSL_CA_PATH` to the CA certificate file from the database host. Certificate verification remains enabled; do not disable it to work around TLS errors. The DB user needs only the `SELECT`, `INSERT`, `UPDATE`, and `DELETE` grants required for these panel operations. The app does not create or alter tables.

## Deploy on MilesWeb Node.js hosting

The app uses `app.js` as its production startup file and listens on the `PORT` assigned by the hosting panel (falling back to port 3002 for local production runs).

1. In MilesWeb cPanel, create a Node.js application using Node.js 20.9 or newer (use Node.js 22 if available), select the domain/subdomain, and set the startup file to `app.js`.
2. Upload the contents of this `adminpanel` directory into the application root. Keep the application root and environment files out of any publicly served static directory. Do not upload `.env.local` or `node_modules`.
3. Add the environment variables in the Node.js application settings: `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET`. Set `NODE_ENV` to `production`. If MySQL requires a private CA, upload its CA certificate somewhere readable by the app and set `SPRING_DATASOURCE_SSL_CA_PATH` to its absolute path.
4. If you use `NEXT_PUBLIC_STOREFRONT_URL`, set it in the application environment before building; Next.js embeds `NEXT_PUBLIC_*` values into the client bundle at build time. Do not put database or admin credentials in any `NEXT_PUBLIC_*` variable.
5. From the application root, using the Node version selected for the app, run:

   ```bash
   npm ci --include=dev
   npm run build
   ```

6. Restart the Node.js application from cPanel and open the selected domain. On later code updates, rebuild with `npm run build` and restart the application.

The database must allow connections from the MilesWeb server's outbound IP. Use the IP supplied by MilesWeb for your hosting account; it may differ from the IP of your development computer.

## Deploy as an AWS Lightsail container

The Docker image builds the app with Node.js 22 and runs the production server as the unprivileged `node` user. Build it from this directory, supplying the storefront URL because `NEXT_PUBLIC_*` values are embedded during the build:

```bash
docker build \
  --build-arg NEXT_PUBLIC_STOREFRONT_URL=https://store.example.com \
  -t twa-admin-panel .
```

For a local container smoke test, create an environment file outside the image containing the server-side settings from `.env.example`, then run:

```bash
docker run --rm -p 3002:3002 --env-file .env.production twa-admin-panel
```

Push the image to your Lightsail container service:

```bash
aws lightsail push-container-image \
  --service-name YOUR_SERVICE_NAME \
  --label adminpanel \
  --image twa-admin-panel:latest
```

In the Lightsail deployment, select the pushed image, configure its container port as `3002` with HTTP, and set the runtime environment variables `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET`. The image already sets `NODE_ENV=production` and `PORT=3002`. Keep credentials out of the image and source control. Build a new image if `NEXT_PUBLIC_STOREFRONT_URL` changes.

Allow the Lightsail service to connect to the MySQL server; if the database restricts inbound connections by IP, allow the service's outbound IP. If the database requires a private CA, make the CA certificate available inside the container and set `SPRING_DATASOURCE_SSL_CA_PATH` to its path.

## Database-backed workflows

The admin API routes implement product, customer, order, banner, testimonial, social settings, and dashboard operations against the tables in `db/schema.sql`. Product size inventory is stored in `product_sizes`; product availability updates `products.is_active`. Customer passwords are BCrypt-hashed before insertion, matching the storefront user service. Database foreign keys prevent deletion of records still referenced by orders.

The current schema stores an order tracking number but has no carrier column or order-to-carrier relationship. The panel therefore persists tracking numbers and shipped status only; carrier names are not collected or silently discarded.

Use the existing storefront API for its public read routes if desired; the panel itself does not depend on that service's admin endpoints. If the remote database only accepts allowlisted connections, allow the machine/container running the Next.js server.
