import { env } from 'cloudflare:workers';

const runtimeEnv = env as unknown as { INJECTIVE_WALLET_ADDRESSES?: string; INJECTIVE_WALLET_ADDRESS?: string };

export const monitorIntervalSeconds = 60;

const bech32Charset = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function polymod(values: number[]) {
  const generators = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let checksum = 1;
  for (const value of values) {
    const top = checksum >>> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ value;
    for (let index = 0; index < 5; index += 1) {
      if ((top >>> index) & 1) checksum ^= generators[index];
    }
  }
  return checksum;
}

export function isInjectiveWallet(value: string) {
  if (value !== value.toLowerCase() || !value.startsWith('inj1') || value.length !== 42) return false;
  const data = [...value.slice(4)].map((character) => bech32Charset.indexOf(character));
  if (data.some((item) => item < 0)) return false;
  const hrp = [3, 3, 3, 0, 9, 14, 10];
  return polymod([...hrp, ...data]) === 1;
}

export function configuredWallets() {
  const values = (runtimeEnv.INJECTIVE_WALLET_ADDRESSES ?? runtimeEnv.INJECTIVE_WALLET_ADDRESS ?? '')
    .split(',')
    .map((wallet) => wallet.trim())
    .filter(Boolean);
  const invalid = values.filter((wallet) => !isInjectiveWallet(wallet));
  if (invalid.length > 0) throw new Error('One or more configured Injective wallets are invalid.');
  if (values.length === 0) throw new Error('No Injective wallets are configured.');
  return [...new Set(values)];
}
