import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.compose';
const CALLBACK_PATH = '/api/gmail/oauth/callback';
const TOKEN_DIRECTORY = path.join(os.homedir(), '.recruitagent');
const TOKEN_FILE = path.join(TOKEN_DIRECTORY, 'gmail-oauth.json');
const CONFIG_FILE = path.join(TOKEN_DIRECTORY, 'gmail-config.json');

type StoredTokens = {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
  token_type?: string;
};

type GmailConfig = { clientId: string; clientSecret: string; redirectUri: string };
let cachedConfig: GmailConfig | null | undefined;

function readSavedConfig(): GmailConfig | null {
  if (cachedConfig !== undefined) return cachedConfig;
  try {
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as Partial<GmailConfig>;
    cachedConfig = typeof parsed.clientId === 'string' && typeof parsed.clientSecret === 'string'
      ? { clientId: parsed.clientId, clientSecret: parsed.clientSecret, redirectUri: typeof parsed.redirectUri === 'string' ? parsed.redirectUri : '' }
      : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') cachedConfig = null;
    else throw error;
  }
  return cachedConfig;
}

function clientCredentials() {
  const saved = readSavedConfig();
  return {
    clientId: saved?.clientId || process.env.GMAIL_CLIENT_ID?.trim() || '',
    clientSecret: saved?.clientSecret || process.env.GMAIL_CLIENT_SECRET?.trim() || '',
  };
}

export function getGmailRedirectUri() {
  const saved = readSavedConfig();
  if (saved?.redirectUri) return saved.redirectUri;
  const explicit = process.env.GMAIL_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  const port = process.env.PORT ? Number.parseInt(process.env.PORT, 10) : 3000;
  return `http://localhost:${Number.isFinite(port) ? port : 3000}${CALLBACK_PATH}`;
}

export function gmailOAuthConfigured() {
  const { clientId, clientSecret } = clientCredentials();
  return Boolean(clientId && clientSecret);
}

export function gmailConfiguration() {
  const saved = readSavedConfig();
  const { clientId, clientSecret } = clientCredentials();
  return {
    configured: Boolean(clientId && clientSecret),
    source: saved ? 'settings' : clientId && clientSecret ? 'environment' : 'missing',
    clientId,
    redirectUri: getGmailRedirectUri(),
  };
}

export function gmailClientCredentialsJson() {
  const { clientId, clientSecret } = clientCredentials();
  if (!clientId || !clientSecret) throw new Error('Salve as credenciais do Gmail antes de exportar o JSON.');
  const redirectUri = getGmailRedirectUri();
  const origin = new URL(redirectUri).origin;
  return {
    web: {
      client_id: clientId,
      client_secret: clientSecret,
      auth_uri: 'https://accounts.google.com/o/oauth2/auth',
      token_uri: 'https://oauth2.googleapis.com/token',
      auth_provider_x509_cert_url: 'https://www.googleapis.com/oauth2/v1/certs',
      redirect_uris: [redirectUri],
      javascript_origins: [origin],
    },
  };
}

export async function saveGmailConfiguration(input: { clientId?: string; clientSecret?: string; redirectUri?: string }) {
  const old = readSavedConfig();
  const oldCredentials = clientCredentials();
  const clientId = input.clientId?.trim() || old?.clientId || process.env.GMAIL_CLIENT_ID?.trim() || '';
  const clientSecret = input.clientSecret?.trim() || old?.clientSecret || process.env.GMAIL_CLIENT_SECRET?.trim() || '';
  const redirectUri = input.redirectUri?.trim() || old?.redirectUri || process.env.GMAIL_REDIRECT_URI?.trim() || getGmailRedirectUri();
  if (!clientId || !clientSecret) throw new Error('Informe o Client ID e o Client Secret do cliente OAuth do Google.');
  if (!clientId.endsWith('.apps.googleusercontent.com')) throw new Error('O Client ID não parece ser um ID de cliente OAuth do Google.');
  let parsedRedirect: URL;
  try { parsedRedirect = new URL(redirectUri); } catch { throw new Error('Informe uma URI de retorno válida.'); }
  if (parsedRedirect.pathname !== CALLBACK_PATH || parsedRedirect.search || parsedRedirect.hash || parsedRedirect.username || parsedRedirect.password) {
    throw new Error(`A URI de retorno precisa terminar exatamente em ${CALLBACK_PATH}, sem query ou fragmento.`);
  }
  if (parsedRedirect.protocol !== 'https:' && !(parsedRedirect.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(parsedRedirect.hostname))) {
    throw new Error('A URI deve usar HTTPS; HTTP é permitido apenas para localhost.');
  }
  await fsp.mkdir(TOKEN_DIRECTORY, { recursive: true, mode: 0o700 });
  const next = { clientId, clientSecret, redirectUri };
  await fsp.writeFile(CONFIG_FILE, JSON.stringify(next, null, 2), { mode: 0o600 });
  await fsp.chmod(CONFIG_FILE, 0o600).catch(() => {});
  cachedConfig = next;
  if (oldCredentials.clientId !== clientId || oldCredentials.clientSecret !== clientSecret) await removeGmailTokens();
  return gmailConfiguration();
}

export async function clearSavedGmailConfiguration() {
  await fsp.rm(CONFIG_FILE, { force: true });
  cachedConfig = null;
  await removeGmailTokens();
  return gmailConfiguration();
}

export async function gmailConnected() {
  if (!gmailOAuthConfigured()) return false;
  const tokens = await readTokens();
  return Boolean(tokens?.refresh_token);
}

async function readTokens(): Promise<StoredTokens | null> {
  try {
    const value = JSON.parse(await fsp.readFile(TOKEN_FILE, 'utf8')) as StoredTokens;
    return value && typeof value === 'object' ? value : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

async function writeTokens(tokens: StoredTokens) {
  await fsp.mkdir(TOKEN_DIRECTORY, { recursive: true, mode: 0o700 });
  await fsp.writeFile(TOKEN_FILE, JSON.stringify(tokens, null, 2), { mode: 0o600 });
  await fsp.chmod(TOKEN_FILE, 0o600).catch(() => {});
}

export async function removeGmailTokens() {
  await fsp.rm(TOKEN_FILE, { force: true });
}

export function createGmailAuthorizationUrl(state: string) {
  const { clientId } = clientCredentials();
  if (!clientId) throw new Error('Configure o Client ID em Configurações → Gmail OAuth antes de conectar.');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', getGmailRedirectUri());
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', GMAIL_SCOPE);
  url.searchParams.set('access_type', 'offline');
  url.searchParams.set('prompt', 'consent');
  url.searchParams.set('state', state);
  return url.toString();
}

export function createOAuthState() {
  return randomUUID();
}

export async function finishGmailAuthorization(code: string) {
  const { clientId, clientSecret } = clientCredentials();
  if (!clientId || !clientSecret) throw new Error('As credenciais OAuth do Gmail não estão configuradas em Configurações → Gmail OAuth.');
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: getGmailRedirectUri(),
      grant_type: 'authorization_code',
    }),
  });
  const payload = await response.json() as StoredTokens & { expires_in?: number; error_description?: string; error?: string };
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || 'O Google não concluiu a autorização do Gmail.');
  }
  const previous = await readTokens();
  const refreshToken = payload.refresh_token || previous?.refresh_token;
  if (!refreshToken) throw new Error('O Google não retornou um token de renovação. Revogue a autorização antiga da conta e conecte novamente.');
  await writeTokens({
    access_token: payload.access_token,
    refresh_token: refreshToken,
    expires_at: Date.now() + Math.max(0, payload.expires_in || 3600) * 1000,
    token_type: payload.token_type,
  });
}

async function getAccessToken() {
  const { clientId, clientSecret } = clientCredentials();
  if (!clientId || !clientSecret) throw new Error('Configure as credenciais do Gmail em Configurações → Gmail OAuth.');
  const tokens = await readTokens();
  if (!tokens?.refresh_token) throw new Error('Conecte sua conta Google antes de criar rascunhos.');
  if (tokens.access_token && (tokens.expires_at || 0) > Date.now() + 60_000) return tokens.access_token;

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token',
    }),
  });
  const payload = await response.json() as StoredTokens & { expires_in?: number; error_description?: string; error?: string };
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || payload.error || 'Não foi possível renovar a autorização do Gmail.');
  }
  const updated = {
    ...tokens,
    access_token: payload.access_token,
    expires_at: Date.now() + Math.max(0, payload.expires_in || 3600) * 1000,
  };
  await writeTokens(updated);
  return updated.access_token;
}

function encodeHeader(value: string) {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function base64Url(value: Buffer | string) {
  return Buffer.from(value).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function createRawEmail(input: {
  to: string;
  subject: string;
  body: string;
  pdf: Buffer;
  filename: string;
}) {
  const boundary = `recruitagent_${randomUUID().replace(/-/g, '')}`;
  const safeFilename = input.filename.replace(/[\r\n"\\]/g, '_').slice(0, 180) || 'resume.pdf';
  const mime = [
    `To: ${input.to}`,
    `Subject: ${encodeHeader(input.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(input.body, 'utf8').toString('base64').replace(/.{1,76}/g, '$&\r\n').trim(),
    `--${boundary}`,
    'Content-Type: application/pdf; name="resume.pdf"',
    `Content-Disposition: attachment; filename="resume.pdf"; filename*=UTF-8''${encodeURIComponent(safeFilename)}`,
    'Content-Transfer-Encoding: base64',
    '',
    input.pdf.toString('base64').replace(/.{1,76}/g, '$&\r\n').trim(),
    `--${boundary}--`,
    '',
  ].join('\r\n');

  return base64Url(mime);
}

export async function createGmailDraft(input: {
  to: string;
  subject: string;
  body: string;
  pdf: Buffer;
  filename: string;
}) {
  const accessToken = await getAccessToken();
  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/drafts', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { raw: createRawEmail(input) } }),
  });
  const payload = await response.json() as { id?: string; message?: { id?: string }; error?: { message?: string } };
  if (!response.ok || !payload.id) throw new Error(payload.error?.message || 'O Gmail não conseguiu criar o rascunho.');
  return { id: payload.id, messageId: payload.message?.id };
}

export async function sendGmailMessage(input: {
  to: string;
  subject: string;
  body: string;
  pdf: Buffer;
  filename: string;
}) {
  const accessToken = await getAccessToken();
  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: createRawEmail(input) }),
  });
  const payload = await response.json() as { id?: string; threadId?: string; error?: { message?: string } };
  if (!response.ok || !payload.id) throw new Error(payload.error?.message || 'O Gmail não conseguiu enviar o email.');
  return { id: payload.id, threadId: payload.threadId };
}

