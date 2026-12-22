import argon2 from 'argon2';

/** OWASP-recommended Argon2id parameters (19 MiB memory, 2 iterations, 1 lane). */
const OPTIONS = { type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, OPTIONS);
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function passwordNeedsRehash(hash: string): boolean {
  return argon2.needsRehash(hash, OPTIONS);
}

let dummyHash: Promise<string> | null = null;
/** Verifies against a throwaway hash so unknown-email logins take as long as real ones (no user enumeration by timing). */
export async function burnPasswordVerification(password: string): Promise<void> {
  dummyHash ??= hashPassword('timing-equalisation-placeholder');
  await verifyPassword(await dummyHash, password);
}
