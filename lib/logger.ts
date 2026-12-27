export type LogMetadata = Readonly<{
  entity?: "subscription_plan" | "credit_pack" | "user_subscription" | "user";
  entityId?: string;
  operation?: "create" | "update" | "delete" | "read";
  result?: "success" | "failure";
  errorCode?: string;
  errorName?: string;
  count?: number;
  durationMs?: number;
}>;

type LogSink = {
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
};

type LogLevel = "info" | "warn" | "error";

function safeMetadata(metadata?: LogMetadata): LogMetadata | undefined {
  if (!metadata) return undefined;

  const safe: {
    entity?: LogMetadata["entity"];
    entityId?: string;
    operation?: LogMetadata["operation"];
    result?: LogMetadata["result"];
    errorCode?: string;
    errorName?: string;
    count?: number;
    durationMs?: number;
  } = {};

  if (metadata.entity) safe.entity = metadata.entity;
  if (metadata.entityId && /^[A-Za-z0-9_-]{1,64}$/.test(metadata.entityId)) {
    safe.entityId = metadata.entityId;
  }
  if (metadata.operation) safe.operation = metadata.operation;
  if (metadata.result) safe.result = metadata.result;
  if (metadata.errorCode && /^[A-Z0-9_-]{1,32}$/.test(metadata.errorCode)) {
    safe.errorCode = metadata.errorCode;
  }
  if (metadata.errorName && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(metadata.errorName)) {
    safe.errorName = metadata.errorName;
  }
  if (Number.isFinite(metadata.count)) safe.count = metadata.count;
  if (Number.isFinite(metadata.durationMs)) {
    safe.durationMs = metadata.durationMs;
  }

  return Object.keys(safe).length > 0 ? safe : undefined;
}

export function createLogger(sink: LogSink = console) {
  const write = (level: LogLevel, event: string, metadata?: LogMetadata) => {
    const filteredMetadata = safeMetadata(metadata);
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      event,
      ...(filteredMetadata ? { metadata: filteredMetadata } : {}),
    };
    sink[level](JSON.stringify(entry));
  };

  return {
    info: (event: string, metadata?: LogMetadata) =>
      write("info", event, metadata),
    warn: (event: string, metadata?: LogMetadata) =>
      write("warn", event, metadata),
    error: (event: string, metadata?: LogMetadata) =>
      write("error", event, metadata),
  };
}

export const logger = createLogger();
