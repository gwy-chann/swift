/**
 * Bounded POS Scanner Realtime Channel Registry (SIAA-142 / SEC-06)
 *
 * Replaces the unbounded `activeChannels` Map in `/api/pos/scanner/event` with
 * idle TTL eviction and a hard maximum channel cap (LRU eviction) to prevent
 * server memory exhaustion and Realtime socket DoS.
 */

export const DEFAULT_MAX_ACTIVE_CHANNELS = 50;
export const DEFAULT_CHANNEL_IDLE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface ActiveChannelEntry<TChannel> {
  channelName: string;
  channel: TChannel;
  createdAt: number;
  lastUsedAt: number;
}

export interface ScannerChannelRegistryOptions<TChannel> {
  maxChannels?: number;
  idleTtlMs?: number;
  now?: () => number;
  onEvict?: (channel: TChannel, channelName: string) => void;
}

export class ScannerChannelRegistry<TChannel> {
  private readonly entries = new Map<string, ActiveChannelEntry<TChannel>>();
  private readonly maxChannels: number;
  private readonly idleTtlMs: number;
  private readonly now: () => number;
  private readonly onEvict?: (channel: TChannel, channelName: string) => void;

  constructor(options: ScannerChannelRegistryOptions<TChannel> = {}) {
    this.maxChannels = Math.max(1, options.maxChannels ?? DEFAULT_MAX_ACTIVE_CHANNELS);
    this.idleTtlMs = Math.max(1000, options.idleTtlMs ?? DEFAULT_CHANNEL_IDLE_TTL_MS);
    this.now = options.now ?? (() => Date.now());
    this.onEvict = options.onEvict;
  }

  get size(): number {
    return this.entries.size;
  }

  has(channelName: string): boolean {
    this.evictExpired();
    return this.entries.has(channelName);
  }

  /**
   * Evicts all channels whose idle time has reached or exceeded `idleTtlMs`.
   */
  evictExpired(currentTime: number = this.now()): number {
    let evictedCount = 0;
    for (const [name, entry] of this.entries.entries()) {
      if (currentTime - entry.lastUsedAt >= this.idleTtlMs) {
        this.entries.delete(name);
        evictedCount += 1;
        this.safeEvictCallback(entry.channel, name);
      }
    }
    return evictedCount;
  }

  /**
   * Retrieves an active non-expired channel and refreshes its `lastUsedAt` timestamp.
   */
  get(channelName: string): TChannel | undefined {
    const currentTime = this.now();
    this.evictExpired(currentTime);

    const existing = this.entries.get(channelName);
    if (!existing) {
      return undefined;
    }

    // Refresh LRU order by reinserting
    existing.lastUsedAt = currentTime;
    this.entries.delete(channelName);
    this.entries.set(channelName, existing);
    return existing.channel;
  }

  /**
   * Stores a channel, first evicting expired entries and then evicting the
   * least-recently-used entry if the registry is at `maxChannels` capacity.
   */
  set(channelName: string, channel: TChannel): void {
    const currentTime = this.now();
    this.evictExpired(currentTime);

    if (this.entries.has(channelName)) {
      const existing = this.entries.get(channelName)!;
      this.entries.delete(channelName);
      if (existing.channel !== channel) {
        this.safeEvictCallback(existing.channel, channelName);
      }
    }

    while (this.entries.size >= this.maxChannels) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldest = this.entries.get(oldestKey)!;
      this.entries.delete(oldestKey);
      this.safeEvictCallback(oldest.channel, oldestKey);
    }

    this.entries.set(channelName, {
      channelName,
      channel,
      createdAt: currentTime,
      lastUsedAt: currentTime,
    });
  }

  /**
   * Removes and cleans up a specific channel.
   */
  delete(channelName: string): boolean {
    const existing = this.entries.get(channelName);
    if (!existing) return false;
    this.entries.delete(channelName);
    this.safeEvictCallback(existing.channel, channelName);
    return true;
  }

  /**
   * Clears all channels and invokes cleanup callbacks.
   */
  clear(): void {
    for (const [name, entry] of this.entries.entries()) {
      this.entries.delete(name);
      this.safeEvictCallback(entry.channel, name);
    }
  }

  private safeEvictCallback(channel: TChannel, channelName: string): void {
    if (!this.onEvict) return;
    try {
      this.onEvict(channel, channelName);
    } catch {
      // Never let channel cleanup errors crash callers
    }
  }
}
