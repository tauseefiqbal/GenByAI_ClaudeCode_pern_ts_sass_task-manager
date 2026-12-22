import '@/netlify/runtime-env';
import { prisma } from '@/config/prisma';
import { syncReferenceData } from '@/modules/system/reference-data';

// Serverless deploys have no boot step, so permissions, roles and plans are synced at deploy time.
syncReferenceData(prisma)
  .then(() => console.log('Reference data is up to date.'))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
