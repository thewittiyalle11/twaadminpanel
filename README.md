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

## Database-backed workflows

The admin API routes implement product, customer, order, banner, testimonial, social settings, and dashboard operations against the tables in `db/schema.sql`. Product size inventory is stored in `product_sizes`; product availability updates `products.is_active`. Customer passwords are BCrypt-hashed before insertion, matching the storefront user service. Database foreign keys prevent deletion of records still referenced by orders.

The current schema stores an order tracking number but has no carrier column or order-to-carrier relationship. The panel therefore persists tracking numbers and shipped status only; carrier names are not collected or silently discarded.

Use the existing storefront API for its public read routes if desired; the panel itself does not depend on that service's admin endpoints. If the remote database only accepts allowlisted connections, allow the machine/container running the Next.js server.
