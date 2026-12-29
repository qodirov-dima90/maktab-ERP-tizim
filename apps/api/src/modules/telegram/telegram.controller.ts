import { Body, Controller, Post } from '@nestjs/common';
import { TelegramService } from './telegram.service';

@Controller('telegram')
export class TelegramController {
  constructor(private readonly telegramService: TelegramService) {}

  /** Passwordless Telegram Mini App authentication */
  @Post('mini-app/auth')
  authMiniApp(@Body() body: { initData: string }) {
    return this.telegramService.authenticateMiniApp(body.initData);
  }

  /** Telegram Bot Webhook endpoint */
  @Post('webhook')
  async handleWebhook(@Body() update: Record<string, unknown>) {
    const message = update?.message as
      | { chat?: { id?: number }; text?: string }
      | undefined;
    if (message?.chat?.id && message.text?.startsWith('/start')) {
      await this.telegramService.sendNotification(
        String(message.chat.id),
        '<b>MaktabOS Bot</b>ga xush kelibsiz! Farzandingizning baholari, davomati va vazifalarini real vaqtda kuzatish uchun pastdagi <i>Ilovani ochish</i> tugmasini bosing.',
      );
    }
    return { ok: true };
  }
}
