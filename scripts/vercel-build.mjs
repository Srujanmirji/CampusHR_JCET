import { execSync } from 'node:child_process';

const run = (command) => execSync(command, { stdio: 'inherit' });

// Prisma's config reads DATABASE_URL even for `generate`; builds that have no
// database (previews) get a placeholder that is never connected to.
process.env.DATABASE_URL ??= 'postgresql://unused:unused@localhost:5432/unused';

run('npm run build --workspace @campushr/web');
run('npm run build --workspace @campushr/api');

// Only production deploys migrate, so a preview can never change the live data.
if (process.env.VERCEL_ENV === 'production') {
  run('npm run db:deploy --workspace @campushr/api');
}
