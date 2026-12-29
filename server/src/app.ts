import Fastify, { LogController, type FastifyError, type FastifyServerOptions } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { CORS_ORIGINS, DIST_DIR, MAX_BODY } from './config.ts';
import { prisma } from './db.ts';
import { currentSession, type Session } from './auth.ts';
import { accountRoutes, publicAuthRoutes } from './routes/auth.ts';
import dataRoutes from './routes/data.ts';
import historyRoutes from './routes/history.ts';
import userRoutes from './routes/users.ts';

declare module 'fastify' {
  interface FastifyRequest {
    session: Session;
  }
}

export async function buildApp({ logger = { level: process.env.LOG_LEVEL || 'info' } }: Pick<FastifyServerOptions, 'logger'> = {}) {
  // Nginx Proxy Manager's headers give the client IP (rate limit) and https (secure cookie). Only private addresses are
  // trusted as a proxy, or clients could fake their IP with their own X-Forwarded-For header.
  const app = Fastify({
    logger,
    bodyLimit: MAX_BODY,
    trustProxy: 'loopback, linklocal, uniquelocal',
    logController: new LogController({ disableRequestLogging: true }),
  });

  app.setErrorHandler((error: FastifyError, req, reply) => {
    const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    const isServerError = statusCode >= 500;

    if (isServerError) req.log.error({ err: error, method: req.method, url: req.url }, 'request failed');
    reply.code(statusCode).send({
      error: isServerError ? 'Internal Server Error' : error.code || 'Bad Request',
      message: isServerError ? 'Something went wrong on the server' : error.message,
      statusCode,
    });
  });

  if (CORS_ORIGINS.length) {
    await app.register(fastifyCors, { origin: CORS_ORIGINS, methods: ['GET', 'PUT', 'POST', 'DELETE'], credentials: true, maxAge: 86400 });
  }
  await app.register(fastifyCookie);
  await app.register(fastifyRateLimit, { global: false });

  app.get('/api/health', async () => ({ ok: true }));
  await app.register(publicAuthRoutes);

  await app.register(async (signedIn) => {
    signedIn.decorateRequest('session');
    signedIn.addHook('onRequest', async (req, reply) => {
      const session = await currentSession(req, reply);
      if (!session) return reply.code(401).send({ error: 'signed-out', message: 'Please sign in' });
      req.session = session;
    });

    await signedIn.register(accountRoutes);
    await signedIn.register(userRoutes);

    await signedIn.register(async (ownData) => {
      // Tabs share one cookie. If another tab signed in as someone else, this one must not read or save under that account.
      ownData.addHook('onRequest', async (req, reply) => {
        if (Number(req.headers['x-tracker-user']) !== req.session.userId) {
          return reply.code(401).send({ error: 'other-user', message: 'Another account is signed in in this browser' });
        }
      });
      await ownData.register(dataRoutes);
      await ownData.register(historyRoutes);
    });
  });

  if (existsSync(DIST_DIR)) {
    await app.register(fastifyStatic, {
      root: DIST_DIR,
      cacheControl: false,
      setHeaders(reply, file) {
        reply.header('Cache-Control', file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
  }

  app.setNotFoundHandler((req, reply) => {
    const isPage = (req.method === 'GET' || req.method === 'HEAD') && !req.url.startsWith('/api/') && !req.url.startsWith('/assets/');

    if (!isPage) return reply.code(404).send({ error: 'Not found' });
    if (!existsSync(DIST_DIR)) {
      return reply.code(404).send({ error: 'Not found', message: 'This server only serves the API (/api/…). Locally, run `pnpm build` to serve the app too.' });
    }
    return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
  });

  app.addHook('onClose', () => prisma.$disconnect());
  return app;
}
