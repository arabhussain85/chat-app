// src/auth/auth.service.ts
import {
  Injectable,
  UnauthorizedException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DatabaseService } from '../database/database.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private db: DatabaseService,
    private jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    // Check if email already exists
    const exists = await this.db.user.findUnique({
      where: { email: dto.email },
    });
    if (exists) throw new ConflictException('Email already in use');

    // Hash password
    const hashed = await bcrypt.hash(dto.password, 10);

    // Create user
    const user = await this.db.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        password: hashed,
      },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
      },
    });

    // Generate token
    const token = this.generateToken(user.id, user.email);

    return { user, token };
  }

  async login(dto: LoginDto) {
    // Find user
    const user = await this.db.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Verify password
    const valid = await bcrypt.compare(dto.password, user.password);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    // Generate token
    const token = this.generateToken(user.id, user.email);

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
      token,
    };
  }

  // ── handleGoogleUser ──────────────────────────────────────────────
  // Called by GoogleStrategy.validate() after Google confirms the user.
  // If the user already exists (same googleId or email) → return them.
  // If they're new → create their account (no password needed for OAuth).
  // Either way, return a { user, token } object just like login().
  // ─────────────────────────────────────────────────────────────────
  async handleGoogleUser(profile: {
    googleId: string;
    email: string;
    name: string;
    avatar?: string;
  }) {
    // Check if we already have this Google account
    let user = await this.db.user.findUnique({
      where: { googleId: profile.googleId },
    });

    if (!user) {
      // Maybe they registered with email before — link the accounts
      user = await this.db.user.findUnique({
        where: { email: profile.email },
      });

      if (user) {
        // Existing email user — attach their Google ID
        user = await this.db.user.update({
          where: { id: user.id },
          data: {
            googleId: profile.googleId,
            avatar: user.avatar ?? profile.avatar,
            provider: 'google',
          },
        });
      } else {
        // Brand new user — create from Google profile
        user = await this.db.user.create({
          data: {
            googleId: profile.googleId,
            email: profile.email,
            name: profile.name,
            avatar: profile.avatar,
            provider: 'google',
            // password left null — Google users don't have a local password
          },
        });
      }
    }

    const token = this.generateToken(user.id, user.email);
    return { user, token };
  }

  private generateToken(userId: number, email: string): string {
    return this.jwt.sign({ sub: userId, email });
  }
}
