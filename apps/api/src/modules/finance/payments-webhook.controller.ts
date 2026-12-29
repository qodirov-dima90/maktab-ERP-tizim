import { Body, Controller, Post } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../common/prisma.service';

/**
 * Public payment gateway webhook handlers for Uzbekistan:
 * - Payme Merchant API (JSON-RPC 2.0)
 * - Click Shop API (prepare / complete with MD5 signature)
 * - Uzum Bank webhook
 */
@Controller('payments')
export class PaymentsWebhookController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('payme')
  async handlePayme(
    @Body()
    body: {
      id?: number;
      method: string;
      params?: {
        id?: string;
        amount?: number; // in tiyin
        account?: { invoice_id?: string };
      };
    },
  ) {
    const invoiceId = body.params?.account?.invoice_id;
    if (body.method === 'CheckPerformTransaction') {
      if (!invoiceId) {
        return { error: { code: -31050, message: 'invoice_id missing' }, id: body.id };
      }
      const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
      if (!inv) {
        return { error: { code: -31050, message: 'Invoice not found' }, id: body.id };
      }
      return { result: { allow: true }, id: body.id };
    }

    if (body.method === 'CreateTransaction') {
      return {
        result: {
          create_time: Date.now(),
          transaction: body.params?.id || `payme-${Date.now()}`,
          state: 1,
        },
        id: body.id,
      };
    }

    if (body.method === 'PerformTransaction') {
      if (invoiceId && body.params?.amount) {
        const uzs = Math.round(body.params.amount / 100);
        const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
        if (inv) {
          await this.prisma.payment.create({
            data: {
              invoiceId: inv.id,
              amount: BigInt(uzs),
              method: 'PAYME',
              externalRef: body.params.id || null,
            },
          });
          const newPaid = Number(inv.paidAmount) + uzs;
          await this.prisma.invoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: BigInt(newPaid),
              status: newPaid >= Number(inv.amount) ? 'PAID' : 'PARTIAL',
            },
          });
        }
      }
      return {
        result: {
          transaction: body.params?.id || `payme-${Date.now()}`,
          perform_time: Date.now(),
          state: 2,
        },
        id: body.id,
      };
    }

    if (body.method === 'CancelTransaction') {
      return {
        result: {
          transaction: body.params?.id || '',
          cancel_time: Date.now(),
          state: -1,
        },
        id: body.id,
      };
    }

    return { error: { code: -32601, message: 'Method not found' }, id: body.id };
  }

  private verifyClickSign(params: Record<string, string | number>, expectedSign?: string): boolean {
    const secret = process.env.CLICK_SECRET_KEY;
    if (!secret) return true; // Dev mode without secret key
    const raw = `${params.click_trans_id}${params.service_id}${secret}${params.merchant_trans_id}${params.amount}${params.action}${params.sign_time}`;
    const digest = crypto.createHash('md5').update(raw).digest('hex');
    return digest === expectedSign;
  }

  @Post('click/prepare')
  async clickPrepare(@Body() body: Record<string, string | number>) {
    if (!this.verifyClickSign(body, String(body.sign_string || ''))) {
      return { error: -1, error_note: 'SIGN CHECK FAILED' };
    }
    const inv = await this.prisma.invoice.findUnique({
      where: { id: String(body.merchant_trans_id || '') },
    });
    if (!inv) {
      return { error: -5, error_note: 'Invoice not found' };
    }
    return {
      click_trans_id: body.click_trans_id,
      merchant_trans_id: body.merchant_trans_id,
      merchant_prepare_id: Date.now(),
      error: 0,
      error_note: 'Success',
    };
  }

  @Post('click/complete')
  async clickComplete(@Body() body: Record<string, string | number>) {
    if (!this.verifyClickSign(body, String(body.sign_string || ''))) {
      return { error: -1, error_note: 'SIGN CHECK FAILED' };
    }
    const invoiceId = String(body.merchant_trans_id || '');
    const amount = Math.round(Number(body.amount || 0));
    const inv = await this.prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (inv && amount > 0) {
      await this.prisma.payment.create({
        data: {
          invoiceId: inv.id,
          amount: BigInt(amount),
          method: 'CLICK',
          externalRef: String(body.click_trans_id || ''),
        },
      });
      const newPaid = Number(inv.paidAmount) + amount;
      await this.prisma.invoice.update({
        where: { id: inv.id },
        data: {
          paidAmount: BigInt(newPaid),
          status: newPaid >= Number(inv.amount) ? 'PAID' : 'PARTIAL',
        },
      });
    }
    return {
      click_trans_id: body.click_trans_id,
      merchant_trans_id: invoiceId,
      merchant_confirm_id: Date.now(),
      error: 0,
      error_note: 'Success',
    };
  }

  @Post('uzum/webhook')
  async uzumWebhook(
    @Body() body: { invoiceId?: string; amount?: number; transactionId?: string },
  ) {
    if (body.invoiceId && body.amount && body.amount > 0) {
      const inv = await this.prisma.invoice.findUnique({ where: { id: body.invoiceId } });
      if (inv) {
        const uzs = Math.round(Number(body.amount));
        await this.prisma.payment.create({
          data: {
            invoiceId: inv.id,
            amount: BigInt(uzs),
            method: 'UZUM',
            externalRef: body.transactionId || null,
          },
        });
        const newPaid = Number(inv.paidAmount) + uzs;
        await this.prisma.invoice.update({
          where: { id: inv.id },
          data: {
            paidAmount: BigInt(newPaid),
            status: newPaid >= Number(inv.amount) ? 'PAID' : 'PARTIAL',
          },
        });
      }
    }
    return { status: 'OK' };
  }
}
