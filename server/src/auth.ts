import { createHash, randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { prisma } from './db.ts';

const COOKIE = 'tracker_session';
const HOUR = 60 * 60 * 1000;
const REMEMBER_MS = 30 * 24 * HOUR;
const SHORT_MS = 12 * HOUR;
const RENEW_AFTER_MS = HOUR;

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function cookieOptions(req: FastifyRequest, maxAgeMs: number) {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: req.protocol === 'https',
    ...(maxAgeMs ? { maxAge: Math.floor(maxAgeMs / 1000) } : {}),
  };
}

export async function createSession(req: FastifyRequest, reply: FastifyReply, userId: number, remember: boolean) {
  const token = randomBytes(32).toString('base64url');
  const now = Date.now();

  await prisma.session.create({
    data: {
      id: sha256(token),
      userId,
      remember,
      expiresAt: new Date(now + (remember ? REMEMBER_MS : SHORT_MS)),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 200) || null,
    },
  });
  reply.setCookie(COOKIE, token, cookieOptions(req, remember ? REMEMBER_MS : 0));

  prisma.session.deleteMany({ where: { expiresAt: { lt: new Date(now) } } }).catch(() => {});
}

export async function currentSession(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies?.[COOKIE];
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { id: sha256(token) },
    include: { user: { select: { id: true, username: true, admin: true } } },
  });
  const now = Date.now();
  if (!session || session.expiresAt.getTime() < now) return null;

  if (now - session.lastUsedAt.getTime() > RENEW_AFTER_MS) {
    const lifetime = session.remember ? REMEMBER_MS : SHORT_MS;
    await prisma.session.updateMany({ where: { id: session.id }, data: { lastUsedAt: new Date(now), expiresAt: new Date(now + lifetime) } });
    if (session.remember) reply.setCookie(COOKIE, token, cookieOptions(req, lifetime));
  }
  return session;
}

export type Session = NonNullable<Awaited<ReturnType<typeof currentSession>>>;

export async function endSession(req: FastifyRequest, reply: FastifyReply) {
  const token = req.cookies?.[COOKIE];
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  reply.clearCookie(COOKIE, cookieOptions(req, 0));
}
