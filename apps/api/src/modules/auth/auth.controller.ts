import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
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

  @UseGuards(JwtAuthGuard)
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() body: { newPassword: string },
  ) {
    return this.authService.changePassword(user.sub, body.newPassword);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.getProfile(user.sub);
  }
}
