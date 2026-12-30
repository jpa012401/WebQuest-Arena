import type { NetworkInterfaceInfo } from 'node:os';

/** Every address of this computer that a phone on the same network might reach. */
export const lanAddresses = (interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>): string[] =>
  Object.values(interfaces)
    .flatMap((list) => list ?? [])
    .filter((i) => i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
