const TRANSIENT_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ECONNABORTED",
  "ETIMEDOUT",
  "ETIMEOUT",
  "ENOTFOUND",
  "EAI_AGAIN",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "PROTOCOL_CONNECTION_LOST",
  "PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR",
  "PROTOCOL_SEQUENCE_TIMEOUT",
  "ER_CON_COUNT_ERROR",
  "ER_SERVER_SHUTDOWN",
]);

const TRANSIENT_ERRNOS = new Set([
  1040, // ER_CON_COUNT_ERROR
  1042, // ER_BAD_HOST_ERROR
  1043, // ER_HANDSHAKE_ERROR
  1053, // ER_SERVER_SHUTDOWN
  1077, // ER_NORMAL_SHUTDOWN
  1078, // ER_GOT_SIGNAL
  1079, // ER_SHUTDOWN_COMPLETE
  1080, // ER_FORCING_CLOSE
  1152, // ER_ABORTING_CONNECTION
  1158, // ER_NET_READ_ERROR
  1159, // ER_NET_READ_INTERRUPTED
  1160, // ER_NET_ERROR_ON_WRITE
  1161, // ER_NET_WRITE_INTERRUPTED
  1184, // ER_NEW_ABORTING_CONNECTION
  1927, // ER_CONNECTION_KILLED
  2002, // CR_CONNECTION_ERROR
  2003, // CR_CONN_HOST_ERROR
  2006, // CR_SERVER_GONE_ERROR
  2013, // CR_SERVER_LOST
]);

const TRANSIENT_MESSAGE_RE =
  /can't connect|connection lost|connect etimedout|econnrefused|econnreset|eai_again|getaddrinfo|server closed the connection|too many connections|handshake inactivity timeout/i;

const MYSQL_URL_RE = /mysql:\/\/[^\s"'`]+/gi;
const USERINFO_RE = /(\/\/[^:/@\s]+:)([^@/\s]+)(@)/g;

type ErrorLike = {
  message?: unknown;
  code?: unknown;
  errno?: unknown;
  cause?: unknown;
  errors?: unknown;
};

function asErrorLike(value: unknown): ErrorLike | undefined {
  if (!value || typeof value !== "object") return undefined;
  return value as ErrorLike;
}

export function redactDbText(value: string): string {
  return value.replace(MYSQL_URL_RE, "mysql://<redacted>").replace(USERINFO_RE, "$1<redacted>$3");
}

function firstLine(message: string): string {
  return redactDbText(message.split("\n")[0] ?? message);
}

function stringField(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function numberField(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function* walkErrorChain(error: unknown): Generator<unknown> {
  const seen = new Set<unknown>();
  const queue: unknown[] = [error];
  while (queue.length) {
    const current = queue.shift();
    if (current == null || seen.has(current)) continue;
    seen.add(current);
    yield current;
    const like = asErrorLike(current);
    if (!like) continue;
    if (like.cause !== undefined) queue.push(like.cause);
    if (Array.isArray(like.errors)) queue.push(...like.errors);
  }
}

export function isTransientDbError(error: unknown): boolean {
  for (const current of walkErrorChain(error)) {
    const like = asErrorLike(current);
    if (!like) {
      if (typeof current === "string" && TRANSIENT_MESSAGE_RE.test(current)) return true;
      continue;
    }
    const code = stringField(like.code);
    if (code && TRANSIENT_CODES.has(code)) return true;
    const errno = numberField(like.errno);
    if (errno !== undefined && TRANSIENT_ERRNOS.has(errno)) return true;
    const message = stringField(like.message);
    if (message && TRANSIENT_MESSAGE_RE.test(message)) return true;
  }
  return false;
}

export function formatDbError(error: unknown): Record<string, unknown> {
  const chain = [...walkErrorChain(error)];
  const top = asErrorLike(chain[0]);
  const cause = chain.length > 1 ? asErrorLike(chain[chain.length - 1]) : undefined;
  const topMessage = stringField(top?.message) ?? (typeof error === "string" ? error : String(error));
  const causeMessage = stringField(cause?.message);
  const formatted: Record<string, unknown> = {
    error: firstLine(topMessage),
  };
  const causeCode = stringField(cause?.code) ?? stringField(top?.code);
  const errno = numberField(cause?.errno) ?? numberField(top?.errno);
  if (causeCode) formatted.causeCode = causeCode;
  if (causeMessage) formatted.causeMessage = redactDbText(causeMessage);
  if (errno !== undefined) formatted.errno = errno;
  return formatted;
}
