import type { FastifyInstance } from 'fastify';
import { getVersion, listHistory } from '../store.ts';

const listSchema = {
  querystring: {
    type: 'object',
    properties: {
      limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      offset: { type: 'integer', minimum: 0, default: 0 },
    },
  },
};

const versionSchema = { params: { type: 'object', properties: { id: { type: 'integer' } }, required: ['id'] } };

export default async function historyRoutes(app: FastifyInstance) {
  app.get<{ Querystring: { limit: number; offset: number } }>('/api/history', { schema: listSchema }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return listHistory(req.session.userId, req.query.limit, req.query.offset);
  });

  app.get<{ Params: { id: number } }>('/api/history/:id', { schema: versionSchema }, async (req, reply) => {
    const json = await getVersion(req.session.userId, req.params.id);
    if (!json) return reply.code(404).send({ error: 'No such version' });
    return reply.header('Content-Type', 'application/json').header('Cache-Control', 'no-store').send(json);
  });
}
