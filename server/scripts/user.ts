import { randomBytes } from 'node:crypto';
import { prisma } from '../src/db.ts';
import { cleanUsername, listUsers, setPassword } from '../src/users.ts';

const [command, name] = process.argv.slice(2);
const users = await listUsers();

if (command === 'list') {
  for (const user of users) console.log(`${user.username}${user.admin ? ' (admin)' : ''}`);
} else if (command === 'password' && name) {
  const user = users.find((candidate) => candidate.username === cleanUsername(name));
  if (user) {
    const password = randomBytes(9).toString('base64url');
    await setPassword(user.id, password);
    console.log(`New password for ${user.username}: ${password}`);
  } else {
    console.error(`No account called "${name}".`);
    process.exitCode = 1;
  }
} else {
  console.error('Usage: pnpm user list | pnpm user password <username>');
  process.exitCode = 1;
}
await prisma.$disconnect();
