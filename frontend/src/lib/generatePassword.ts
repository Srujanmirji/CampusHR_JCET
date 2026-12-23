import { passwordIsValid } from '@campushr/password-policy';

// Rejection sampling avoids modulo bias; retry until every required class occurs.
const ALPHABET =
  'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*?';

/** A random password that meets the CampusHR password policy. */
export function generatePassword() {
  const limit = 256 - (256 % ALPHABET.length);
  let password: string;
  do {
    password = '';
    while (password.length < 16) {
      for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
        if (byte < limit && password.length < 16)
          password += ALPHABET[byte % ALPHABET.length];
      }
    }
  } while (!passwordIsValid(password));
  return password;
}
