# TWA Atelier Admin

Next.js admin interface for the TWA storefront. The UI calls same-origin server routes; the routes use a MySQL repository (`src/lib/admin-data.ts`) so credentials and SQL stay on the server.

## Run locally

```bash
cp .env.example .env.local
npm install
npm run dev
```

The admin app runs at [http://localhost:3002](http://localhost:3002). Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:8081` in `.env.local`; the API client appends `/api` and sends all admin requests to that server. The session lifecycle uses `GET`, `POST`, and `DELETE /api/admin/session`; `GET` and `POST` are expected to return `{ "authenticated": boolean }`, and `POST` accepts JSON username/password and establishes the backend session cookie. The backend must allow credentialed CORS from the exact admin origin (`http://localhost:3002` locally), including `OPTIONS`, the API methods and `Content-Type` header. Cookies are host-scoped, so separate production hostnames require the backend to issue a cookie usable by the API host. Never use `NEXT_PUBLIC_` for secrets. `.env.local` is gitignored.

The backend is responsible for issuing and validating its HTTP-only session cookie. The application's remaining local database routes use a server-side connection pool with TLS when `useSSL=true`; the browser never connects to MySQL. If the MySQL server uses a private CA, set `SPRING_DATASOURCE_SSL_CA_PATH` to the CA certificate file from the database host. Certificate verification remains enabled; do not disable it to work around TLS errors. The DB user needs only the `SELECT`, `INSERT`, `UPDATE`, and `DELETE` grants required for these panel operations. The app does not create or alter tables.

## Deploy on MilesWeb Node.js hosting

The app uses `app.js` as its production startup file and listens on the `PORT` assigned by the hosting panel (falling back to port 3002 for local production runs).

1. In MilesWeb cPanel, create a Node.js application using Node.js 20.9 or newer (use Node.js 22 if available), select the domain/subdomain, and set the startup file to `app.js`.
2. Upload the contents of this `adminpanel` directory into the application root. Keep the application root and environment files out of any publicly served static directory. Do not upload `.env.local` or `node_modules`.
3. Set `NODE_ENV` to `production`.
4. Set `NEXT_PUBLIC_API_BASE_URL` to the backend host (for example, `https://api.example.com`) and `NEXT_PUBLIC_STOREFRONT_URL` as needed before building; Next.js embeds `NEXT_PUBLIC_*` values into the client bundle at build time. The backend must allow credentialed CORS requests from the admin domain and accept the admin session cookie. Do not put credentials in any `NEXT_PUBLIC_*` variable.
5. From the application root, using the Node version selected for the app, run:

   ```bash
   npm ci --include=dev
   npm run build
   ```

6. Restart the Node.js application from cPanel and open the selected domain. On later code updates, rebuild with `npm run build` and restart the application.

The admin user's browser connects directly to the host configured by `NEXT_PUBLIC_API_BASE_URL`. For production, use HTTPS and configure the backend to allow the exact admin-panel origin (not `*`), credentials, `OPTIONS` and required API methods, and required headers.

## Deploy as an AWS Lightsail container

This guide uses AWS IAM Identity Center (AWS SSO) for CLI authentication and deploys this app as a Lightsail container service. You need AWS CLI v2, Docker with its daemon running, and permission in your selected AWS account to manage Lightsail container services. Ask your AWS administrator to grant the required account/role access if it is not available in the SSO role list.

### 1. Configure and sign in to AWS SSO

Start the interactive profile setup:

```bash
aws configure sso --profile lightsail-deploy
```

Enter your organization's IAM Identity Center start URL (or issuer URL) and its SSO region when prompted. Complete the browser sign-in, then select the AWS account and role that can deploy Lightsail containers. Set the CLI's default region to the AWS region where your Lightsail service will run, and choose `json` as the output format. Use that same region for all Lightsail commands below.

Sign in and confirm which account and role the profile uses:

```bash
aws sso login --profile lightsail-deploy
aws sts get-caller-identity --profile lightsail-deploy
```

The SSO login expires; repeat `aws sso login` when a command reports expired credentials. The profile name is local to your machine and is not an AWS secret.

### 2. Create or choose a Lightsail container service

If you already have a container service in the selected region, use its service name and skip the creation command. Otherwise, create one (change the name and size to suit your deployment):

```bash
aws lightsail create-container-service \
  --service-name twa-admin \
  --power nano \
  --scale 1 \
  --profile lightsail-deploy
```

Container services are region-specific. Note the service name; the first service creation may take a few minutes to finish provisioning.

### 3. Build the production Docker image

Run these commands from the `adminpanel` directory. The image builds the app with Node.js 22 and runs the production server as the unprivileged `node` user. `NEXT_PUBLIC_*` values are embedded at build time, so provide the storefront URL now. `linux/amd64` makes the image compatible when building on an ARM-based Mac:

```bash
docker build \
  --platform linux/amd64 \
  --build-arg NEXT_PUBLIC_STOREFRONT_URL=https://store.example.com \
  --build-arg NEXT_PUBLIC_API_BASE_URL=https://api.example.com \
  -t twa-admin-panel:latest .
```

`NEXT_PUBLIC_API_BASE_URL` is embedded in the browser bundle at image build time. The API server must allow credentialed CORS requests from the deployed admin-panel domain.

Optionally smoke-test the image locally. Create `.env.production` locally with the server-side settings from `.env.example` (do not commit it), then run:

```bash
docker run --rm -p 3002:3002 --env-file .env.production twa-admin-panel
```

### 4. Push the image to Lightsail

Replace `twa-admin` if you chose a different service name:

```bash
aws lightsail push-container-image \
  --service-name twa-admin \
  --label adminpanel \
  --image twa-admin-panel:latest \
  --profile default
```

The command prints the Lightsail image identifier, usually in the form `:adminpanel.latest.1`. Copy the exact identifier from your output; use it in the next step.

### 5. Configure and deploy the container

Create a `containers.json` file outside the repository with the pushed image identifier and the app's runtime settings. Replace all placeholder values. Restrict access to it because it contains credentials (for example, run `chmod 600 containers.json` on macOS/Linux).

```json
{
  "adminpanel": {
    "image": ":adminpanel.latest.1",
    "ports": {
      "3002": "HTTP"
    },
    "environment": {
      "SPRING_DATASOURCE_URL": "jdbc:mysql://DB_HOST:3306/DB_NAME?useSSL=true",
      "SPRING_DATASOURCE_USERNAME": "DB_USERNAME",
      "SPRING_DATASOURCE_PASSWORD": "DB_PASSWORD",
      "ADMIN_USERNAME": "YOUR_ADMIN_USERNAME",
      "ADMIN_PASSWORD": "USE_A_LONG_UNIQUE_PASSWORD",
      "ADMIN_SESSION_SECRET": "USE_A_LONG_RANDOM_SECRET"
    }
  }
}
```

Create a `public-endpoint.json` file in the same directory to expose the app on port `3002`:

```json
{
  "containerName": "adminpanel",
  "containerPort": 3002
}
```

Deploy both files to the service:

```bash
aws lightsail create-container-service-deployment \
  --service-name twa-admin \
  --containers file://containers.json \
  --public-endpoint file://public-endpoint.json \
  --profile lightsail-deploy
```

The image already sets `NODE_ENV=production` and `PORT=3002`. `NEXT_PUBLIC_API_BASE_URL` is embedded at build time; use the external API host in the Docker build command, not `localhost`. The API must allow credentialed CORS from the public admin domain. Keep credentials out of the image and source control. Delete the local deployment files after confirming the deployment; the active Lightsail deployment retains its configured environment variables, which are accessible to principals with sufficient AWS permissions. If a `NEXT_PUBLIC_*` value changes, rebuild and push a new image.

All admin requests, including login/session checks, products, orders, customers, and content, use the backend host configured by `NEXT_PUBLIC_API_BASE_URL`. The product table uses the authenticated `/api/admin/products` endpoint, which returns an array; the public `/api/products` endpoint is paginated and intended for storefront reads. Read-only categories, banners, testimonials, and social settings use the documented `/api/public/...` endpoints.

### 6. Wait for the deployment and open the site

Check the service state and public URL:

```bash
aws lightsail get-container-services \
  --service-name twa-admin \
  --query 'containerServices[0].[state,url]' \
  --output table \
  --profile lightsail-deploy
```

Wait until the deployment is active, then open the URL shown in the output.

Allow the Lightsail service to connect to the MySQL server; if the database restricts inbound connections by IP, allow the service's outbound IP. If the database requires a private CA, include the CA certificate in the image and set `SPRING_DATASOURCE_SSL_CA_PATH` to its path in the container.

## Database-backed workflows

The admin API routes implement product, customer, order, banner, testimonial, social settings, and dashboard operations against the tables in `db/schema.sql`. Product size inventory is stored in `product_sizes`; product availability updates `products.is_active`. Customer passwords are BCrypt-hashed before insertion, matching the storefront user service. Database foreign keys prevent deletion of records still referenced by orders.

The current schema stores an order tracking number but has no carrier column or order-to-carrier relationship. The panel therefore persists tracking numbers and shipped status only; carrier names are not collected or silently discarded.

Use the existing storefront API for its public read routes if desired; the panel itself does not depend on that service's admin endpoints. If the remote database only accepts allowlisted connections, allow the machine/container running the Next.js server.
