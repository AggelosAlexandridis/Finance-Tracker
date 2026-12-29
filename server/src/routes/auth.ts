import type { FastifyInstance } from 'fastify';
import { createSession, currentSession, endSession } from '../auth.ts';
import { prisma } from '../db.ts';
import { checkLogin, checkUserPassword, MAX_PASSWORD, setPassword } from '../users.ts';

const password = { type: 'string', maxLength: MAX_PASSWORD };

const loginSchema = {
  body: {
    type: 'object',
    required: ['username', 'password'],
    properties: { username: { type: 'string', maxLength: 100 }, password, remember: { type: 'boolean' } },
  },
};

const passwordSchema = {
  body: { type: 'object', required: ['current', 'password'], properties: { current: password, password } },
};

// A JSON body means a plain cross-site form can't trigger these.
const jsonBody = { schema: { body: { type: 'object' } } };

const tenPerQuarterHour = { rateLimit: { max: 10, timeWindow: '15 minutes' } };

export async function publicAuthRoutes(app: FastifyInstance) {
  app.get('/api/session', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    const session = await currentSession(req, reply);
    return session ? { signedIn: true, remember: session.remember, user: session.user } : { signedIn: false };
  });

  app.post<{ Body: { username: string; password: string; remember?: boolean } }>(
    '/api/login',
    { config: tenPerQuarterHour, schema: loginSchema },
    async (req, reply) => {
      const user = await checkLogin(req.body.username, req.body.password);
      if (!user) {
        req.log.warn({ ip: req.ip }, 'wrong username or password');
        return reply.code(401).send({ error: 'wrong-login', message: 'Wrong username or password' });
      }
      await createSession(req, reply, user.id, !!req.body.remember);
      return { ok: true, user: { id: user.id, username: user.username, admin: user.admin } };
    },
  );

  app.post('/api/logout', jsonBody, async (req, reply) => {
    await endSession(req, reply);
    return { ok: true };
  });
}

export async function accountRoutes(app: FastifyInstance) {
  app.post('/api/logout-all', jsonBody, async (req, reply) => {
    await prisma.session.deleteMany({ where: { userId: req.session.userId } });
    await endSession(req, reply);
    return { ok: true };
  });

  app.post<{ Body: { current: string; password: string } }>(
    '/api/password',
    { config: tenPerQuarterHour, schema: passwordSchema },
    async (req, reply) => {
      if (!(await checkUserPassword(req.session.userId, req.body.current))) {
        return reply.code(400).send({ error: 'wrong-password', message: 'Your current password is wrong.' });
      }
      await setPassword(req.session.userId, req.body.password, req.session.id);
      return { ok: true };
    },
  );
}
