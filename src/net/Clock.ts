/**
 * The host's clock as seen by a guest (NTP-style): each ping/pong gives an offset estimate whose error is at most half
 * its round trip, so the offset of the quickest recent round trip is trusted. The host's own Clock stays at offset 0.
 */
interface Sample { offset: number; rtt: number }

const KEEP = 10;

export class Clock {
  private samples: Sample[] = [];
  offset = 0;
  rtt = 0;

  /** A pong: `sent` and `recv` on this machine's clock, `hostTime` on the host's when it answered. */
  sample(sent: number, hostTime: number, recv: number): void {
    const rtt = Math.max(0, recv - sent);
    this.samples.push({ offset: hostTime - (sent + rtt / 2), rtt });
    if (this.samples.length > KEEP) this.samples.shift();
    let best = this.samples[0];
    for (const s of this.samples) if (s.rtt < best.rtt) best = s;
    this.offset = best.offset;
    this.rtt = this.samples.reduce((a, s) => a + s.rtt, 0) / this.samples.length;
  }

  hostNow(local: number): number {
    return local + this.offset;
  }
}
