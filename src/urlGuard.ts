import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

// Addresses that must never be audited from our server (SSRF protection).
const blocked = new BlockList();
blocked.addSubnet('0.0.0.0', 8);
blocked.addSubnet('10.0.0.0', 8);
blocked.addSubnet('100.64.0.0', 10);
blocked.addSubnet('127.0.0.0', 8);
blocked.addSubnet('169.254.0.0', 16);
blocked.addSubnet('172.16.0.0', 12);
blocked.addSubnet('192.168.0.0', 16);
blocked.addSubnet('224.0.0.0', 3);
blocked.addAddress('::', 'ipv6');
blocked.addAddress('::1', 'ipv6');
blocked.addSubnet('fc00::', 7, 'ipv6');
blocked.addSubnet('fe80::', 10, 'ipv6');

export class InvalidUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidUrlError';
  }
}

const isBlockedAddress = (address: string): boolean => {
  // IPv4-mapped IPv6 (::ffff:10.0.0.1) → check the embedded IPv4 address
  const mapped = address.toLowerCase().match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return blocked.check(mapped[1], 'ipv4');
  return isIP(address) === 6 ? blocked.check(address, 'ipv6') : blocked.check(address, 'ipv4');
};

/** Parses, normalizes and checks that a URL points to a public http(s) site. */
export const validatePublicUrl = async (raw: string): Promise<string> => {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new InvalidUrlError('Please enter a valid URL, e.g. https://example.com');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new InvalidUrlError('Only http:// and https:// URLs can be analyzed');
  }
  if (url.username || url.password) {
    throw new InvalidUrlError('URLs with credentials are not allowed');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) {
    throw new InvalidUrlError('Local and private addresses cannot be analyzed');
  }

  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = (await lookup(host, { all: true })).map((a) => a.address);
    } catch {
      throw new InvalidUrlError(`Could not resolve ${host} - check the domain name`);
    }
  }
  if (addresses.some(isBlockedAddress)) {
    throw new InvalidUrlError('Local and private addresses cannot be analyzed');
  }

  url.hash = '';
  if (url.pathname !== '/' && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }
  return url.toString();
};
