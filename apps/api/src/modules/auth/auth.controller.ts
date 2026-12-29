import { Body, Controller, Get, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../../common/auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  login(@Body() body: { login: string; password: string }) {
    return this.authService.login(body.login, body.password);
  }

  @Post('forgot-password/request')
  requestOtp(@Body() body: { phone: string }) {
    return this.authService.requestPasswordResetOtp(body.phone);
  }

  @Post('forgot-password/verify')
  verifyOtp(@Body() body: { phone: string; code: string; newPassword: string }) {
    return this.authService.verifyPasswordResetOtp(
      body.phone,
      body.code,
      body.newPassword,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() body: { newPassword: string },
  ) {
    return this.authService.changePassword(user.sub, body.newPassword);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('preferences')
  updatePreferences(
    @CurrentUser() user: AuthUser,
    @Body() body: { locale?: string; theme?: string; fontSize?: string; nameFormat?: string },
  ) {
    return this.authService.updatePreferences(user.sub, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getProfile(user.sub);
  }
}
