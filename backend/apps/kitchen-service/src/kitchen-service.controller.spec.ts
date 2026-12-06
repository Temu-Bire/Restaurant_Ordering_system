import { Test, TestingModule } from '@nestjs/testing';
import { KitchenServiceController } from './kitchen-service.controller.js';
import { KitchenServiceService } from './kitchen-service.service.js';

describe('KitchenServiceController', () => {
  let kitchenServiceController: KitchenServiceController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [KitchenServiceController],
      providers: [KitchenServiceService],
    }).compile();

    kitchenServiceController = app.get<KitchenServiceController>(KitchenServiceController);
  });

  describe('root', () => {
    it('should return service message', () => {
      expect(kitchenServiceController.getHello()).toBe('Kitchen Service is running');
    });
  });
});
