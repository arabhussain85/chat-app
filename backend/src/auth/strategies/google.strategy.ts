// ═══════════════════════════════════════════════════════════════════
// google.strategy.ts — Passport strategy for Google OAuth 2.0
//
// ─── HOW OAUTH WORKS (simplified) ───────────────────────────────────
//  1. User clicks "Sign in with Google" → browser goes to /auth/google
//  2. Passport redirects to Google's consent page (accounts.google.com)
//  3. User approves → Google redirects to /auth/google/callback?code=...
//  4. Passport exchanges the code for an access token (server-to-server)
//  5. Google returns the user's profile (name, email, photo)
//  6. validate() runs — we upsert the user in our DB, return our User row
//  7. AuthController.googleCallback() receives that user, issues our JWT
//
// ─── WHY PASSPORT? ──────────────────────────────────────────────────
//  Passport handles steps 2-5 automatically (OAuth handshake, token
//  exchange, profile parsing). We only write step 6 (validate).
// ═══════════════════════════════════════════════════════════════════

import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile, VerifyCallback } from 'passport-google-oauth20';
import { ConfigService } from '@nestjs/config';
import { AuthService } from '../auth.service';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(
    private config: ConfigService,
    private authService: AuthService,
  ) {
    super({
      // These come from Google Cloud Console → Credentials → OAuth 2.0 Client
      clientID: config.get<string>('GOOGLE_CLIENT_ID')!,
      clientSecret: config.get<string>('GOOGLE_CLIENT_SECRET')!,
      callbackURL: config.get<string>('GOOGLE_CALLBACK_URL')!,

      // Which pieces of profile data we want Google to send us
      scope: ['email', 'profile'],
    });
  }

  // ── validate ──────────────────────────────────────────────────────
  // Passport calls this after the OAuth handshake succeeds.
  // profile = the user's Google profile data
  // done(error, user) = Passport callback — call done(null, user) on success
  // ─────────────────────────────────────────────────────────────────
  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: Profile,
    done: VerifyCallback,
  ): Promise<void> {
    const email = profile.emails?.[0]?.value;
    const avatar = profile.photos?.[0]?.value;

    // Find or create user in our PostgreSQL DB
    const user = await this.authService.handleGoogleUser({
      googleId: profile.id,
      email: email ?? '',
      name: profile.displayName,
      avatar,
    });

    // Pass user to the controller — Passport attaches it to req.user
    done(null, user);
  }
}
