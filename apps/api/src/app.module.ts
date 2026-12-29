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

@Module({
  imports: [AuthModule],
  controllers: [
    SchoolsController,
    AcademicController,
    JournalController,
    TelegramController,
    UsersController,
    RolesController,
  ],
  providers: [PrismaService, TelegramService, UsersService],
})
export class AppModule {}
