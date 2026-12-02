import type { JobSettings } from '../types/index.js';

export const DEFAULT_BLOCKED_SOURCE_DOMAINS = [
  'pastebin.com', 'pastebin.pl', 'pastebin.fr', 'pastebin.ru', 'pastebin.ai', 'paste.ee', 'pastes.io', 'paste.rs', 'paste2.org', 'dpaste.org', 'dpaste.com', 'hastebin.com', 'ghostbin.com', 'controlc.com', 'justpaste.it', 'rentry.co', 'privatebin.net', 'pastie.org',
  'github.com', 'github.io', 'raw.githubusercontent.com', 'gitlab.com', 'gitlab.io', 'bitbucket.org', 'bitbucket.io', 'sourceforge.net', 'codeberg.org', 'sourcehut.org',
  'reddit.com', 'stackoverflow.com', 'stackexchange.com', 'quora.com', 'medium.com', 'dev.to', 'hackernoon.com',
  'crunchbase.com', 'zoominfo.com', 'rocketreach.co', 'signalhire.com', 'contactout.com', 'apollo.io', 'hunter.io',
];

function normalizeHost(value: string): string {
  const input = value.trim().toLowerCase();
  if (!input) return '';
  try {
    const url = new URL(input.includes('://') ? input : `https://${input.replace(/^\*\./, '')}`);
    return url.hostname.replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    return input.replace(/^\*\./, '').replace(/^www\./, '').split(/[/?#]/, 1)[0].replace(/\.$/, '');
  }
}

function matchesRule(host: string, rule: string): boolean {
  const domain = normalizeHost(rule);
  return !!host && !!domain && (host === domain || host.endsWith(`.${domain}`));
}

export function isBlockedSourceDomain(value: string, settings?: Pick<JobSettings, 'blockedSourceDomains'>): boolean {
  let host = '';
  try {
    host = new URL(value.includes('://') ? value : `https://${value}`).hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  } catch {
    host = normalizeHost(value);
  }
  const rules = settings?.blockedSourceDomains ?? DEFAULT_BLOCKED_SOURCE_DOMAINS;
  return rules.some((rule) => matchesRule(host, rule));
}

/** Rejects either an address hosted on a blocked domain or one copied from a blocked source page. */
export function isBlockedEmailSource(email: string, sourceUrl: string, settings?: Pick<JobSettings, 'blockedSourceDomains'>): boolean {
  return isBlockedEmailDomain(email, settings) || isBlockedSourceDomain(sourceUrl, settings);
}

export function isBlockedEmailDomain(email: string, settings?: Pick<JobSettings, 'blockedSourceDomains'>): boolean {
  const emailDomain = email.trim().toLowerCase().split('@').at(-1) || '';
  const rules = settings?.blockedSourceDomains ?? DEFAULT_BLOCKED_SOURCE_DOMAINS;
  return rules.some((rule) => matchesRule(emailDomain, rule));
}

/** Normalize user-entered domains/URLs while retaining only hostnames. */
export function normalizeBlockedSourceDomains(values: string[]): string[] {
  return [...new Set(values.map(normalizeHost).filter((value) => /^[a-z0-9.-]+$/.test(value) && value.includes('.') && !value.startsWith('.') && !value.endsWith('.')))];
}
