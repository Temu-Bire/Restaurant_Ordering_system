import { Test, TestingModule } from '@nestjs/testing';
import { WorkforceServiceController } from './workforce-service.controller.js';
import { WorkforceServiceService } from './workforce-service.service.js';

describe('WorkforceServiceController', () => {
  let workforceServiceController: WorkforceServiceController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      controllers: [WorkforceServiceController],
      providers: [WorkforceServiceService],
    }).compile();

    workforceServiceController = app.get<WorkforceServiceController>(WorkforceServiceController);
  });

  describe('root', () => {
    it('should return service message', () => {
      expect(workforceServiceController.getHello()).toBe('Workforce Service is running');
    });
  });
});
