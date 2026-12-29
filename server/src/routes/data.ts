import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { DocInput } from '../document.ts';
import { getDocument, saveDocument } from '../store.ts';

const saveSchema = {
  body: {
    type: 'object',
    properties: {
      rev: { type: 'number' },
      client: { type: 'string', maxLength: 64 },
      seq: { type: 'integer' },
      updatedAt: { type: 'number' },
      plans: { type: 'array', minItems: 1, items: { type: 'object', required: ['id'] } },
      settings: { type: 'object' },
    },
    anyOf: [{ required: ['plans'] }, { required: ['settings'] }],
  },
};

export default async function dataRoutes(app: FastifyInstance) {
  app.get('/api/data', async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return (await getDocument(req.session.userId)) ?? null;
  });

  const save = async (req: FastifyRequest, reply: FastifyReply) => {
    const body = req.body as DocInput;
    // a tab still running an old version of the app sends a single plan
    const doc = body.plans ? body : { rev: body.rev, updatedAt: body.updatedAt, plans: [{ id: 'main', name: 'Plan A', ...body }] };

    const result = await saveDocument(req.session.userId, doc);
    if ('conflict' in result) return reply.code(409).send({ error: 'conflict', current: result.current });
    return { ok: true, rev: result.rev };
  };

  app.put('/api/data', { schema: saveSchema }, save);
  app.post('/api/data', { schema: saveSchema }, save);
}
