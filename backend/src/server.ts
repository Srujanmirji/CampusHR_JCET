import 'dotenv/config';

// Local development only: Vercel imports handler.ts directly.
const { default: app } = await import('./handler.js');
const port = Number(process.env.PORT ?? 4000);

const server = app.listen(port, () => {
  console.log(`CampusHR API listening on port ${port}`);
});
server.on('error', (error) => {
  console.error('API failed to start:', error.message);
  process.exit(1);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
