import { Module } from '@nestjs/common';
import { AuthModule } from './modules/auth/auth.module';
import { PrismaService } from './common/prisma.service';
import { SchoolsController } from './modules/schools/schools.controller';
import { AcademicController } from './modules/academic/academic.controller';
import { JournalController } from './modules/journal/journal.controller';
import { TelegramController } from './modules/telegram/telegram.controller';
import { TelegramService } from './modules/telegram/telegram.service';
import { UsersController } from './modules/users/users.controller';
import { UsersService } from './modules/users/users.service';
import { RolesController } from './modules/roles/roles.controller';
import { TimetableController } from './modules/timetable/timetable.controller';
import { FinanceController } from './modules/finance/finance.controller';
import { PaymentsWebhookController } from './modules/finance/payments-webhook.controller';
import { AdmissionsController } from './modules/admissions/admissions.controller';
import { HrController } from './modules/hr/hr.controller';
import { LmsController } from './modules/lms/lms.controller';
import { TurnstileController } from './modules/turnstile/turnstile.controller';
import { KitchenWarehouseController } from './modules/operations/kitchen-warehouse.controller';
import { LibraryTasksController } from './modules/operations/library-tasks.controller';
import { HealthController } from './modules/health/health.controller';

@Module({
  imports: [AuthModule],
  controllers: [
    HealthController,
    SchoolsController,
    AcademicController,
    JournalController,
    TelegramController,
    UsersController,
    RolesController,
    TimetableController,
    FinanceController,
    PaymentsWebhookController,
    AdmissionsController,
    HrController,
    LmsController,
    TurnstileController,
    KitchenWarehouseController,
    LibraryTasksController,
  ],
  providers: [PrismaService, TelegramService, UsersService],
})
export class AppModule {}
