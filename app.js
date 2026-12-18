process.env.NODE_ENV = 'production';

const { createServer } = require('node:http');
const next = require('next');

const port = Number.parseInt(process.env.PORT || '3002', 10);
const hostname = '0.0.0.0';
const app = next({ dev: false, hostname, port });
const handle = app.getRequestHandler();

app.prepare()
  .then(() => {
    createServer((request, response) => handle(request, response))
      .listen(port, hostname, () => {
        console.log(`Admin panel listening on ${hostname}:${port}`);
      });
  })
  .catch((error) => {
    console.error('Failed to start the admin panel:', error);
    process.exit(1);
  });
