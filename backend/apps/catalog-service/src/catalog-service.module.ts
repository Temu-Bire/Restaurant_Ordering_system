import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { CommonModule } from '@app/common/common.module.js';
import { JwtAuthGuard } from '@app/common/auth/jwt-auth.guard.js';
import { RolesGuard } from '@app/common/auth/roles.guard.js';
import { CatalogConfigModule } from './config/config.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { MessagingModule } from './messaging/messaging.module.js';
import { ImageStorageModule } from './image/image-storage.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { MenuModule } from './menu/menu.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { IngredientsModule } from './ingredients/ingredients.module.js';
import { TablesModule } from './tables/tables.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { ReviewsModule } from './reviews/reviews.module.js';
import { MenuCacheModule } from './cache/menu-cache.module.js';
import { CatalogServiceController } from './catalog-service.controller.js';
import { CatalogServiceService } from './catalog-service.service.js';
import { HealthController } from './health/health.controller.js';

@Module({
  imports: [
    CommonModule,
    CatalogConfigModule,
    PrismaModule,
    OutboxModule,
    MessagingModule,
    ImageStorageModule,
    AuthModule,
    CategoriesModule,
    MenuModule,
    SettingsModule,
    IngredientsModule,
    TablesModule,
    ReservationsModule,
    ReviewsModule,
    MenuCacheModule,
  ],
  controllers: [CatalogServiceController, HealthController],
  providers: [
    CatalogServiceService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class CatalogServiceModule implements OnModuleInit {
  private readonly logger = new Logger(CatalogServiceModule.name);

  async onModuleInit() {
    this.logger.log('Catalog Service initialized');
  }
}
