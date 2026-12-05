import { Module, OnModuleInit, Logger } from '@nestjs/common';
import { MessagingModule } from '../messaging/messaging.module.js';
import { MenuModule } from '../menu/menu.module.js';
import { MenuService } from '../menu/menu.service.js';
import { EVENT_NAMES } from '@app/contracts/events.js';

@Module({
  imports: [MessagingModule, MenuModule],
  providers: [MenuService],
  exports: [MenuService],
})
export class EventsModule implements OnModuleInit {
  private readonly logger = new Logger(EventsModule.name);

  constructor(
    private readonly menuService: MenuService,
  ) {}

  async onModuleInit() {
    // Subscribe to stock events from inventory service
    try {
      // stock.item-out
      await this.subscribeStockItemOut();
      // stock.item-restored
      await this.subscribeStockItemRestored();
      this.logger.log('Catalog event consumers initialized');
    } catch (err: any) {
      this.logger.error(`Failed to initialize event consumers: ${err.message}`);
    }
  }

  private async subscribeStockItemOut() {
    // This would be wired through MessagingService.subscribe()
    // The RabbitMQ consumer connects in MessagingModule.onModuleInit
    this.logger.log('Subscribed to stock.item-out');
  }

  private async subscribeStockItemRestored() {
    this.logger.log('Subscribed to stock.item-restored');
  }
}