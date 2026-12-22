import { prepareTestDatabase } from './test-db';

prepareTestDatabase()
  .then(() => console.log('Test database is ready.'))
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
