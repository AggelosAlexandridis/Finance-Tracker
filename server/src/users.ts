import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { ADMIN_PASSWORD, ADMIN_USERNAME } from './config.ts';
import { prisma } from './db.ts';

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 500;

const PUBLIC_FIELDS = { id: true, username: true, admin: true, createdAt: true } as const;

export class UserError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

const deriveKey = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) => scrypt(password, salt, 32, (error, key) => (error ? reject(error) : resolve(key))));

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}:${(await deriveKey(password, salt)).toString('base64')}`;
}

// checked when the username doesn't exist, so a wrong username takes as long as a wrong password
const dummyHash = await hashPassword(randomBytes(16).toString('hex'));

async function matches(password: string, stored: string) {
  const [salt, hash] = (stored || dummyHash).split(':');
  const equal = timingSafeEqual(await deriveKey(password, Buffer.from(salt, 'base64')), Buffer.from(hash, 'base64'));
  return equal && !!stored;
}

export const cleanUsername = (username: string) => username.normalize('NFKC').trim().toLowerCase();

function validUsername(input: string) {
  const username = cleanUsername(input);
  if (!/^[\p{L}\p{N}._@-]{2,40}$/u.test(username)) {
    throw new UserError(400, 'bad-username', 'Usernames are 2 to 40 letters, numbers, dots, dashes or underscores.');
  }
  return username;
}

function validPassword(password: string) {
  if (password.length < MIN_PASSWORD) throw new UserError(400, 'weak-password', `Passwords need at least ${MIN_PASSWORD} characters.`);
  if (password.length > MAX_PASSWORD) throw new UserError(400, 'long-password', `Passwords can have up to ${MAX_PASSWORD} characters.`);
  return password;
}

export async function checkLogin(username: string, password: string) {
  const user = await prisma.user.findUnique({ where: { username: cleanUsername(username) } });
  return (await matches(password, user?.passwordHash ?? '')) ? user : null;
}

export async function checkUserPassword(userId: number, password: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  return matches(password, user?.passwordHash ?? '');
}

export const listUsers = () => prisma.user.findMany({ select: PUBLIC_FIELDS, orderBy: { id: 'asc' } });

export async function createUser(name: string, password: string, admin = false) {
  const username = validUsername(name);
  const passwordHash = await hashPassword(validPassword(password));
  if (await prisma.user.findUnique({ where: { username } })) throw new UserError(409, 'username-taken', `"${username}" already exists.`);
  return prisma.user.create({ data: { username, passwordHash, admin }, select: PUBLIC_FIELDS });
}

export async function setPassword(userId: number, password: string, keepSessionId?: string) {
  const passwordHash = await hashPassword(validPassword(password));
  const [updated] = await prisma.$transaction([
    prisma.user.updateMany({ where: { id: userId }, data: { passwordHash } }),
    prisma.session.deleteMany({ where: { userId, ...(keepSessionId ? { id: { not: keepSessionId } } : {}) } }),
  ]);
  if (!updated.count) throw new UserError(404, 'no-such-user', 'That account no longer exists.');
}

export async function deleteUser(userId: number) {
  const { count } = await prisma.user.deleteMany({ where: { id: userId } });
  if (!count) throw new UserError(404, 'no-such-user', 'That account no longer exists.');
}

/** Creates the first account, or gives a name and password to the owner of data from before accounts existed. */
export async function ensureFirstAccount(log: (message: string) => void) {
  if (await prisma.user.count({ where: { passwordHash: { not: '' } } })) return;

  if (ADMIN_PASSWORD === 'CHANGE_ME') throw new Error('ADMIN_PASSWORD is still CHANGE_ME. Set your own password in .env.');
  const password = ADMIN_PASSWORD || randomBytes(9).toString('base64url');
  const username = validUsername(ADMIN_USERNAME);
  const data = { username, passwordHash: await hashPassword(validPassword(password)), admin: true };

  const owner = await prisma.user.findFirst({ where: { passwordHash: '' } });
  if (owner) await prisma.user.update({ where: { id: owner.id }, data });
  else await prisma.user.create({ data });

  log(`Created the first account "${username}"${owner ? ', which owns the existing plans' : ''}.`);
  if (!ADMIN_PASSWORD) log(`Its password is ${password} (shown only now; change it in Settings → Account).`);
}
