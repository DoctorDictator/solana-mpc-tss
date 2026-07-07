export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '');
  const len = clean.length;
  if (len % 2 !== 0) {
    throw new Error('Hex string must have even length');
  }
  const result = new Uint8Array(len / 2);
  for (let i = 0; i < len; i += 2) {
    result[i / 2] = parseInt(clean.substring(i, i + 2), 16);
  }
  return result;
}

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

export function base58Encode(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] * 256;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let numZeros = 0;
  while (numZeros < bytes.length && bytes[numZeros] === 0) {
    numZeros++;
  }
  const result = '1'.repeat(numZeros) + digits.reverse().map(d => BASE58_ALPHABET[d]).join('');
  return result;
}

export function base58Decode(str: string): Uint8Array {
  if (str.length === 0) return new Uint8Array(0);
  const bytes = new Uint8Array(str.length * 2);
  let length = 0;
  for (const char of str) {
    const digit = BASE58_ALPHABET.indexOf(char);
    if (digit < 0) throw new Error(`Invalid base58 character: ${char}`);
    let carry = digit;
    for (let j = 0; j < length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes[length] = carry & 0xff;
      length++;
      carry >>= 8;
    }
  }
  let numZeros = 0;
  while (numZeros < str.length && str[numZeros] === '1') {
    numZeros++;
  }
  const result = new Uint8Array(bytes.subarray(0, length));
  const prefix = new Uint8Array(numZeros);
  return concatBytes(prefix, result);
}

export function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const totalLen = arrays.reduce((sum, a) => sum + a.length, 0);
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }
  return result;
}

export function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
