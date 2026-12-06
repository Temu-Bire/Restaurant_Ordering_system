var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var TransactionalOutbox_1;
import { Injectable, Logger } from '@nestjs/common';
let TransactionalOutbox = TransactionalOutbox_1 = class TransactionalOutbox {
    outboxStorage;
    logger = new Logger(TransactionalOutbox_1.name);
    constructor(outboxStorage) {
        this.outboxStorage = outboxStorage;
    }
    async save(event, tx) {
        const data = event.data;
        const entry = {
            aggregateId: data?.aggregateId ?? data?.orderId ?? data?.userId ?? 'unknown',
            aggregateType: event.type.split('.')[0],
            eventType: event.type,
            eventVersion: event.version,
            payload: event.data,
            occurredAt: new Date(event.occurredAt),
            correlationId: event.correlationId,
            branchId: event.branchId,
            processed: false,
            retryCount: 0,
        };
        const id = await this.outboxStorage.save(entry, tx);
        this.logger.debug(`Saved event ${event.type} to outbox (id: ${id})`);
        return id;
    }
};
TransactionalOutbox = TransactionalOutbox_1 = __decorate([
    Injectable()
], TransactionalOutbox);
export { TransactionalOutbox };
//# sourceMappingURL=transactional-outbox.js.map