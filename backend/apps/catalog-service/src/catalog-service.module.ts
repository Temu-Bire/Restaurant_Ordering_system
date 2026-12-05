import { Module } from '@nestjs/common';
import { CatalogServiceController } from './catalog-service.controller.js';
import { CatalogServiceService } from './catalog-service.service.js';
import { BranchesModule } from './branches/branches.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { MenuModule } from './menu/menu.module.js';
import { SettingsModule } from './settings/settings.module.js';

@Module({
  imports: [BranchesModule, CategoriesModule, MenuModule, SettingsModule],
  controllers: [CatalogServiceController],
  providers: [CatalogServiceService],
})
export class CatalogServiceModule {}
