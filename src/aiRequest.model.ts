import { ISOString } from './epoch';
import { Resource } from './resource.model';
import { nowISOString, toISOString } from './utils';

/**
 * A request of an AI function's work of IDEA's AI standard: the reading, classification or generation a project asks
 * of a model, identified by the function (`feature`) and by an idempotency key of its own (e.g. the id of the document
 * to read). The back-end writes it (idea-aws's `AI`), and serves it without its trace; the front-end reads its status
 * and its output, which is the function's proposal, until a person confirms or corrects it.
 */
export class AIRequest extends Resource {
  /**
   * The AI function the request belongs to, e.g. `aiCoverReader`: with `key`, the identity of the request.
   */
  feature: string;
  /**
   * The idempotency key of the request within its function, e.g. the id of the document it reads: a function runs a key
   * once, however many times it is queued.
   */
  key: string;
  /**
   * The status of the request: queued, done with an output, failed after its attempts, or skipped (`skipReason` says
   * why). A request made while the function can't run is recorded as skipped (`DISABLED`, `BUDGET`, `UNAVAILABLE`), and
   * queued at the next request of its key once it can.
   */
  status: AIRequestStatus;
  /**
   * Why a skipped request wasn't run: one of `AISkipReason` (the function switched off, a budget reached, a document
   * gone, too large or in a format the model doesn't read) or a reason of the function's own (e.g. `TOO_LONG`).
   */
  skipReason?: string;
  /**
   * What the function needs to know about the request besides its key, e.g. the ids of the entities involved; a few
   * short strings, never the content to read.
   */
  context: Record<string, string>;
  /**
   * The documents the request reads, by reference: the API that queues the request names them, and the function loads
   * them.
   */
  documents: AIRequestDocument[];
  /**
   * The function's output (its proposal), in the shape the function's schema defines; only once `DONE`. As stored: an
   * empty string of the model's answer reads back as `null`.
   */
  output?: any;
  /**
   * The model that produced the output (the id of the inference profile).
   */
  model?: string;
  /**
   * The version of the prompt that produced the output, as the function names it.
   */
  promptVersion?: string;
  /**
   * The tokens and the estimated cost of the calls the request made: of a failed request too, for what it spent.
   */
  usage?: AIUsage;
  /**
   * How long the request's work took, in milliseconds.
   */
  durationMs?: number;
  /**
   * How many times the request was attempted.
   */
  attempts: number;
  /**
   * A failed request's error, as a short code: never the content the model received or produced (what was wrong with an
   * answer is in the trace, when the function keeps one).
   */
  error?: string;
  /**
   * When the request was made.
   */
  createdAt: ISOString;
  /**
   * When the request's last attempt started.
   */
  startedAt?: ISOString;
  /**
   * When the request ended (done, failed or skipped).
   */
  completedAt?: ISOString;
  /**
   * What a person did with the output: the function's quality metric, recorded by the back-end when the decision is
   * saved, by comparison with the proposal.
   */
  outcome?: AIOutcome;
  /**
   * When the outcome was recorded.
   */
  outcomeAt?: ISOString;
  /**
   * The trace of the calls (the prompt's text, the documents by reference): kept by the back-end when the function's
   * log level is `trace`, for the function's retention, and never sent to a client (`hideTrace`).
   */
  trace?: AITrace;
  /**
   * When the request's record expires (epoch seconds, the table's TTL): the function's retention.
   */
  expiresAt?: number;

  load(x: any): void {
    super.load(x);
    this.feature = this.clean(x.feature, String);
    this.key = this.clean(x.key, String);
    this.status = this.clean(x.status, String, AIRequestStatus.PENDING);
    if (x.skipReason) this.skipReason = this.clean(x.skipReason, String);
    this.context = {};
    if (x.context && typeof x.context === 'object')
      Object.keys(x.context).forEach(k => (this.context[k] = this.clean(x.context[k], String)));
    this.documents = this.cleanArray(x.documents, d => new AIRequestDocument(d));
    if (x.output !== undefined && x.output !== null) this.output = x.output;
    if (x.model) this.model = this.clean(x.model, String);
    if (x.promptVersion) this.promptVersion = this.clean(x.promptVersion, String);
    if (x.usage) this.usage = new AIUsage(x.usage);
    if (x.durationMs || x.durationMs === 0) this.durationMs = this.clean(x.durationMs, Number);
    this.attempts = this.clean(x.attempts, Number, 0);
    if (x.error) this.error = this.clean(x.error, String);
    this.createdAt = this.clean(x.createdAt, toISOString, nowISOString());
    if (x.startedAt) this.startedAt = this.clean(x.startedAt, toISOString);
    if (x.completedAt) this.completedAt = this.clean(x.completedAt, toISOString);
    if (x.outcome) this.outcome = this.clean(x.outcome, String);
    if (x.outcomeAt) this.outcomeAt = this.clean(x.outcomeAt, toISOString);
    if (x.trace) this.trace = new AITrace(x.trace);
    if (x.expiresAt) this.expiresAt = this.clean(x.expiresAt, Number);
  }

  validate(): string[] {
    const e = super.validate();
    if (this.iE(this.feature)) e.push('feature');
    if (this.iE(this.key)) e.push('key');
    if (!Object.values(AIRequestStatus).includes(this.status)) e.push('status');
    if (this.outcome && !Object.values(AIOutcome).includes(this.outcome)) e.push('outcome');
    return e;
  }

  /**
   * Whether the request is still queued, or running.
   */
  isPending(): boolean {
    return this.status === AIRequestStatus.PENDING;
  }
  /**
   * Whether the request produced an output.
   */
  isDone(): boolean {
    return this.status === AIRequestStatus.DONE;
  }
  /**
   * Whether the request ended, with or without an output: done, failed or skipped.
   */
  isSettled(): boolean {
    return !this.isPending();
  }
  /**
   * Whether the function couldn't do the request: switched off, out of budget or unreachable, or failed for a cause
   * that isn't the content. Unlike a request with nothing to propose, it may run once the function can.
   */
  isUnavailable(): boolean {
    if (this.status === AIRequestStatus.SKIPPED) return AVAILABILITY_SKIP_REASONS.includes(this.skipReason);
    if (this.status === AIRequestStatus.FAILED) return !CONTENT_ERRORS.includes(this.error);
    return false;
  }

  /**
   * Drop the trace, before the request leaves the back-end: it holds the prompt's text.
   */
  hideTrace(): this {
    delete this.trace;
    return this;
  }
}

/**
 * A document an AI request reads, by reference: a file of one of the media folders the function declares, never its
 * content.
 */
export class AIRequestDocument extends Resource {
  /**
   * The name the model sees, and the trace keeps: a neutral one (`cover`, `delivery note`), never the name of the file
   * a user uploaded, which would reach the model as an instruction could.
   */
  name: string;
  /**
   * The media folder, by its name in the function's declaration (e.g. `images`, `attachments`): the stage's subfolder
   * is the function's.
   */
  folder: string;
  /**
   * The file's key within the folder, e.g. `<id>.png`.
   */
  key: string;

  load(x: any): void {
    super.load(x);
    this.name = this.clean(x.name, String);
    this.folder = this.clean(x.folder, String);
    this.key = this.clean(x.key, String);
  }

  validate(): string[] {
    const e = super.validate();
    if (this.iE(this.name)) e.push('name');
    if (this.iE(this.folder)) e.push('folder');
    if (this.iE(this.key)) e.push('key');
    return e;
  }
}

/**
 * Why a request was skipped, for the reasons of IDEA's AI standard; a function may skip a request for reasons of its
 * own too.
 */
export enum AISkipReason {
  /**
   * The function's kill switch is off.
   */
  DISABLED = 'DISABLED',
  /**
   * The stage's budget for the month, or the function's share of it for the day, is reached.
   */
  BUDGET = 'BUDGET',
  /**
   * Whether the function could run couldn't be told (its kill switch or its budget unreadable).
   */
  UNAVAILABLE = 'UNAVAILABLE',
  /**
   * A document of the request is gone.
   */
  NOT_FOUND = 'NOT_FOUND',
  /**
   * A document of the request is larger than the model takes, and the function can't render it in pages.
   */
  TOO_LARGE = 'TOO_LARGE',
  /**
   * A document of the request is in a format the model doesn't read.
   */
  FORMAT = 'FORMAT'
}

/**
 * The status of an AI request.
 */
export enum AIRequestStatus {
  PENDING = 'PENDING',
  DONE = 'DONE',
  FAILED = 'FAILED',
  SKIPPED = 'SKIPPED'
}

/**
 * What a person did with the output of an AI request: the AI function's quality metric.
 */
export enum AIOutcome {
  /**
   * The output was confirmed as it was.
   */
  ACCEPTED = 'ACCEPTED',
  /**
   * The output was changed before being confirmed.
   */
  CORRECTED = 'CORRECTED',
  /**
   * The output wasn't used: the person did the work without it, or discarded it.
   */
  REJECTED = 'REJECTED'
}

/**
 * The tokens and the estimated cost of the calls of an AI request.
 */
export class AIUsage extends Resource {
  /**
   * The input tokens, the ones read from the cache excluded.
   */
  inputTokens: number;
  /**
   * The output tokens.
   */
  outputTokens: number;
  /**
   * The input tokens read from the prompt cache.
   */
  cacheReadInputTokens: number;
  /**
   * The input tokens written to the prompt cache.
   */
  cacheWriteInputTokens: number;
  /**
   * The estimated cost of the calls, in USD, from the list prices of the models: an estimate for the metrics and the
   * budgets, not the invoice.
   */
  estimatedCostUSD: number;

  load(x: any): void {
    super.load(x);
    this.inputTokens = this.clean(x.inputTokens, Number, 0);
    this.outputTokens = this.clean(x.outputTokens, Number, 0);
    this.cacheReadInputTokens = this.clean(x.cacheReadInputTokens, Number, 0);
    this.cacheWriteInputTokens = this.clean(x.cacheWriteInputTokens, Number, 0);
    this.estimatedCostUSD = this.clean(x.estimatedCostUSD, Number, 0);
  }

  /**
   * Add the usage of another call to this one.
   */
  add(other: AIUsage): this {
    this.inputTokens += other.inputTokens;
    this.outputTokens += other.outputTokens;
    this.cacheReadInputTokens += other.cacheReadInputTokens;
    this.cacheWriteInputTokens += other.cacheWriteInputTokens;
    this.estimatedCostUSD += other.estimatedCostUSD;
    return this;
  }
}

/**
 * The trace of the calls of an AI request: what reached the model, as text, and the documents by reference only. It
 * lives in the back-end's data for the function's retention, never in a log nor in a client's hands.
 */
export class AITrace extends Resource {
  /**
   * The system prompt.
   */
  system?: string;
  /**
   * The user prompt (the text parts of the messages).
   */
  prompt?: string;
  /**
   * The documents and images sent, by name, format, size and the project's reference (e.g. an S3 key): never their
   * content.
   */
  documents: AITraceDocument[];
  /**
   * The name of the schema the output was asked in, if any.
   */
  schema?: string;
  /**
   * Of a request that failed on its answer: what the answer was refused for (the schema's checks, or the project's).
   */
  problems?: string[];
  /**
   * Of a request that failed on its answer: the last answer refused.
   */
  refusedOutput?: any;

  load(x: any): void {
    super.load(x);
    if (x.system) this.system = this.clean(x.system, String);
    if (x.prompt) this.prompt = this.clean(x.prompt, String);
    this.documents = this.cleanArray(x.documents, d => new AITraceDocument(d));
    if (x.schema) this.schema = this.clean(x.schema, String);
    if (x.problems?.length) this.problems = this.cleanArray(x.problems, String);
    if (x.refusedOutput !== undefined && x.refusedOutput !== null) this.refusedOutput = x.refusedOutput;
  }
}

/**
 * A document of an AI request's trace: a reference, never the content.
 */
export class AITraceDocument extends Resource {
  /**
   * The name the document was sent with.
   */
  name: string;
  /**
   * The format of the document (e.g. `pdf`, `jpeg`).
   */
  format: string;
  /**
   * The size of the document sent, in bytes.
   */
  bytes: number;
  /**
   * The project's reference to the document, e.g. its S3 key or its attachment id.
   */
  ref?: string;

  load(x: any): void {
    super.load(x);
    this.name = this.clean(x.name, String);
    this.format = this.clean(x.format, String);
    this.bytes = this.clean(x.bytes, Number, 0);
    if (x.ref) this.ref = this.clean(x.ref, String);
  }
}

/**
 * The reasons for skipping a request that say the function couldn't run, not that its documents couldn't be read.
 */
const AVAILABILITY_SKIP_REASONS: string[] = [AISkipReason.DISABLED, AISkipReason.BUDGET, AISkipReason.UNAVAILABLE];
/**
 * The errors of a failed request whose cause is the content (as idea-aws's AI module writes them): a document that
 * can't be sent or that Bedrock refuses, an answer refused twice or cut, a call the model declines, a document too slow
 * to read on every attempt. Another run would end the same.
 */
const CONTENT_ERRORS = ['DOCUMENT', 'SCHEMA', 'VALIDATION', 'REFUSED', 'TIMEOUT'];
