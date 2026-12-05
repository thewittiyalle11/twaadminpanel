import 'server-only';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mysql, { type Pool } from 'mysql2/promise';

type MysqlGlobal = typeof globalThis & { __twaAdminPool?: Pool };

function getConnectionOptions() {
  const jdbcUrl = process.env.SPRING_DATASOURCE_URL;
  const user = process.env.SPRING_DATASOURCE_USERNAME;
  const password = process.env.SPRING_DATASOURCE_PASSWORD;

  if (!jdbcUrl || !user || !password) {
    throw new Error('Database connection is not configured. Set the SPRING_DATASOURCE_* variables.');
  }

  const url = new URL(jdbcUrl.replace(/^jdbc:/, ''));
  if (url.protocol !== 'mysql:') {
    throw new Error('SPRING_DATASOURCE_URL must use the jdbc:mysql scheme.');
  }
  const sslEnabled = url.searchParams.get('useSSL') === 'true';
  const caPath = process.env.SPRING_DATASOURCE_SSL_CA_PATH;

  return {
    host: url.hostname,
    port: Number(url.port || 3306),
    database: decodeURIComponent(url.pathname.slice(1)),
    user,
    password,
    ssl: sslEnabled
      ? caPath
        ? { ca: readFileSync(resolve(caPath), 'utf8'), rejectUnauthorized: true }
        : {}
      : undefined,
    timezone: 'Z',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: false,
  };
}

export function getDatabase(): Pool {
  const globalForMysql = globalThis as MysqlGlobal;
  if (!globalForMysql.__twaAdminPool) {
    globalForMysql.__twaAdminPool = mysql.createPool(getConnectionOptions());
  }
  return globalForMysql.__twaAdminPool;
}
