// src/auth/auth.controller.ts
import {
  Controller,
  Post,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Res,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  // ── GET /auth/google ────────────────────────────────────────────────
  // Step 1: redirect user to Google's consent screen.
  // AuthGuard('google') triggers GoogleStrategy — no code needed here.
  // ───────────────────────────────────────────────────────────────────
  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleLogin() {
    // Passport handles the redirect automatically — this body never runs
  }

  // ── GET /auth/google/callback ───────────────────────────────────────
  // Step 2: Google redirects here after user approves.
  // Passport has already called GoogleStrategy.validate() and attached
  // { user, token } to req.user.
  // We redirect the browser to the frontend with the JWT in the URL.
  // ───────────────────────────────────────────────────────────────────
  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  googleCallback(@Req() req: { user: { user: object; token: string } }, @Res() res: Response) {
    const { token, user } = req.user;
    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:3001');

    // Send token + user to frontend via query params
    // Frontend /auth/callback page will pick these up and save to localStorage
    const userJson = encodeURIComponent(JSON.stringify(user));
    res.redirect(`${frontendUrl}/auth/callback?token=${token}&user=${userJson}`);
  }
}
