const TWO_LEVEL_SUFFIXES = new Set([
  'com.br', 'net.br', 'org.br', 'gov.br', 'co.uk', 'org.uk', 'com.au', 'co.nz', 'co.jp',
]);

const PUBLIC_MAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com',
  'yahoo.com.br', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'aol.com',
]);

export function rootDomain(value?: string): string {
  if (!value) return '';
  let host = value.trim().toLowerCase();
  if (host.includes('@')) host = host.slice(host.lastIndexOf('@') + 1);
  try {
    if (host.includes('://')) host = new URL(host).hostname;
  } catch { return ''; }
  host = host.replace(/^www\./, '').replace(/:\d+$/, '').replace(/\.$/, '');
  const labels = host.split('.').filter(Boolean);
  if (labels.length < 2) return host;
  return labels.length > 2 && TWO_LEVEL_SUFFIXES.has(labels.slice(-2).join('.'))
    ? labels.slice(-3).join('.')
    : labels.slice(-2).join('.');
}

export function contactDomains(email?: string, site?: string): string[] {
  const fromSite = rootDomain(site);
  const fromEmail = rootDomain(email);
  const emailDomain = email?.split('@')[1]?.toLowerCase() || '';
  return [...new Set([
    fromSite,
    fromEmail && !PUBLIC_MAIL_DOMAINS.has(emailDomain) ? fromEmail : '',
  ].filter(Boolean))];
}

export function sharesOrganizationDomain(emailA?: string, siteA?: string, emailB?: string, siteB?: string): boolean {
  const domainsA = new Set(contactDomains(emailA, siteA));
  return contactDomains(emailB, siteB).some((domain) => domainsA.has(domain));
}
