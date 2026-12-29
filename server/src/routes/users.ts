import type { FastifyInstance } from 'fastify';
import { createUser, deleteUser, listUsers, MAX_PASSWORD, setPassword } from '../users.ts';

const password = { type: 'string', maxLength: MAX_PASSWORD };
const params = { type: 'object', required: ['id'], properties: { id: { type: 'integer' } } };

export default async function userRoutes(app: FastifyInstance) {
  app.addHook('preHandler', async (req, reply) => {
    if (!req.session.user.admin) return reply.code(403).send({ error: 'admins-only', message: 'Only an admin can manage accounts.' });
  });

  app.get('/api/users', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return { users: await listUsers() };
  });

  app.post<{ Body: { username: string; password: string } }>(
    '/api/users',
    { schema: { body: { type: 'object', required: ['username', 'password'], properties: { username: { type: 'string', maxLength: 100 }, password } } } },
    async (req) => ({ ok: true, user: await createUser(req.body.username, req.body.password) }),
  );

  app.post<{ Params: { id: number }; Body: { password: string } }>(
    '/api/users/:id/password',
    { schema: { params, body: { type: 'object', required: ['password'], properties: { password } } } },
    async (req) => {
      await setPassword(req.params.id, req.body.password, req.session.id);
      return { ok: true };
    },
  );

  app.delete<{ Params: { id: number } }>('/api/users/:id', { schema: { params } }, async (req, reply) => {
    if (req.params.id === req.session.userId) {
      return reply.code(400).send({ error: 'own-account', message: "You can't delete the account you're signed in with." });
    }
    await deleteUser(req.params.id);
    return { ok: true };
  });
}
