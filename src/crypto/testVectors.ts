export interface Ed25519TestVector {
  seed: Uint8Array;
  publicKey: Uint8Array;
  message: Uint8Array;
  signature: Uint8Array;
  provider: 'nacl' | 'dalek';
}

export const NACL_TEST_VECTORS: Ed25519TestVector[] = [
  {
    seed: hexToBytes('9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60'),
    publicKey: hexToBytes('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a'),
    message: new Uint8Array(0),
    signature: hexToBytes('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b'),
    provider: 'nacl',
  },
  {
    seed: hexToBytes('4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb'),
    publicKey: hexToBytes('3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c'),
    message: new Uint8Array(0),
    signature: hexToBytes('30cfcc460a3e51b55ac3e7daf88dbbde2f66c76b1b8e6fe424568f222d25940563360b9c527840b6b7d784a5a13fa383661a0db2734ab5e66eacedd150af6603'),
    provider: 'nacl',
  },
];

export const KNOWN_TEST_VECTORS: Ed25519TestVector[] = NACL_TEST_VECTORS;

function hexToBytes(hex: string): Uint8Array {
  const len = hex.length;
  const result = new Uint8Array(len / 2);
  for (let i = 0; i < len; i += 2) {
    result[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return result;
}
