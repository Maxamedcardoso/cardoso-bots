import type { BackgroundJobStatus } from '@cardoso/shared';
import type { StructuredLogger } from './logger.js';

export interface RegisteredJobDefinition {
  name: string;
  description: string;
  intervalMs: number;
  handler: () => Promise<void>;
}

interface InternalJobState {
  def: RegisteredJobDefinition;
  running: boolean;
  runCount: number;
  lastRunAt: string | null;
  lastDurationMs: number | null;
  lastStatus: 'idle' | 'ok' | 'error';
  lastError: string | null;
  timer: NodeJS.Timeout | null;
}

export class BackgroundJobScheduler {
  private readonly jobs = new Map<string, InternalJobState>();
  private readonly logger: StructuredLogger;

  constructor(logger: StructuredLogger) {
    this.logger = logger;
  }

  register(def: RegisteredJobDefinition): void {
    if (this.jobs.has(def.name)) {
      throw new Error(`Background job "${def.name}" is already registered.`);
    }
    this.jobs.set(def.name, {
      def,
      running: false,
      runCount: 0,
      lastRunAt: null,
      lastDurationMs: null,
      lastStatus: 'idle',
      lastError: null,
      timer: null,
    });
  }

  async runNow(name: string): Promise<BackgroundJobStatus> {
    const state = this.jobs.get(name);
    if (!state) {
      throw new Error(`Background job "${name}" does not exist.`);
    }

    if (state.running) {
      return this.toPublicStatus(state);
    }

    state.running = true;
    const startedAt = Date.now();
    try {
      await state.def.handler();
      state.lastStatus = 'ok';
      state.lastError = null;
      state.lastDurationMs = Date.now() - startedAt;
      state.lastRunAt = new Date().toISOString();
      state.runCount += 1;
      this.logger.debug(`Background job "${name}" completed`, {
        durationMs: state.lastDurationMs,
        runCount: state.runCount,
      });
    } catch (error) {
      state.lastStatus = 'error';
      state.lastError = error instanceof Error ? error.message : 'Unknown job error';
      state.lastDurationMs = Date.now() - startedAt;
      state.lastRunAt = new Date().toISOString();
      state.runCount += 1;
      this.logger.error(`Background job "${name}" failed`, {
        error: state.lastError,
        durationMs: state.lastDurationMs,
      });
    } finally {
      state.running = false;
    }

    return this.toPublicStatus(state);
  }

  startAll(runImmediately = false): void {
    for (const [name, state] of this.jobs.entries()) {
      if (state.timer) continue;
      if (runImmediately) {
        void this.runNow(name);
      }
      const timer = setInterval(() => {
        void this.runNow(name);
      }, state.def.intervalMs);
      timer.unref();
      state.timer = timer;
    }
    this.logger.info('Background job scheduler started', {
      jobCount: this.jobs.size,
    });
  }

  stopAll(): void {
    for (const state of this.jobs.values()) {
      if (state.timer) {
        clearInterval(state.timer);
        state.timer = null;
      }
    }
    this.logger.info('Background job scheduler stopped');
  }

  getStatuses(): BackgroundJobStatus[] {
    return Array.from(this.jobs.values()).map((state) => this.toPublicStatus(state));
  }

  private toPublicStatus(state: InternalJobState): BackgroundJobStatus {
    return {
      name: state.def.name,
      description: state.def.description,
      intervalMs: state.def.intervalMs,
      running: state.running,
      runCount: state.runCount,
      lastRunAt: state.lastRunAt,
      lastDurationMs: state.lastDurationMs,
      lastStatus: state.lastStatus,
      lastError: state.lastError,
    };
  }
}
