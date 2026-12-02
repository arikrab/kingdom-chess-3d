/**
 * Temporary guest auth — placeholder until Supabase email/password + anonymous
 * sign-in lands (M1). Guests get a random id and an HMAC-signed stateless
 * token; there is no password and nothing persists across restarts.
 */

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export interface GuestPlayer {
  readonly userId: string;
  readonly username: string;
  readonly elo: number;
  readonly guest: true;
}

export interface GuestSession {
  readonly token: string;
  readonly player: GuestPlayer;
}

export class GuestAuth {
  private readonly secret: string;

  constructor(secret: string) {
    this.secret = secret;
  }

  private signature(userId: string): string {
    return createHmac('sha256', this.secret).update(userId).digest('base64url');
  }

  sign(userId: string): string {
    return `${userId}.${this.signature(userId)}`;
  }

  /** Returns the user id for a valid token, else null. */
  verify(token: string): string | null {
    const [userId, sig] = token.split('.');
    if (userId === undefined || sig === undefined || userId.length === 0) return null;
    const expected = this.signature(userId);
    const given = Buffer.from(sig);
    const want = Buffer.from(expected);
    if (given.length !== want.length) return null;
    return timingSafeEqual(given, want) ? userId : null;
  }

  createGuest(): GuestSession {
    const userId = `guest-${randomUUID().slice(0, 12)}`;
    const player: GuestPlayer = {
      userId,
      username: `Guest-${userId.slice(-4)}`,
      elo: 800,
      guest: true,
    };
    return { token: this.sign(userId), player };
  }
}
