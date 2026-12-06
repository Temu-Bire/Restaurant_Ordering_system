var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var MessagingService_1;
import { Injectable, Logger } from '@nestjs/common';
let MessagingService = MessagingService_1 = class MessagingService {
    publisher;
    consumer;
    outbox;
    logger = new Logger(MessagingService_1.name);
    constructor(publisher, consumer, outbox) {
        this.publisher = publisher;
        this.consumer = consumer;
        this.outbox = outbox;
    }
    async publish(exchange, routingKey, event, options) {
        await this.publisher.publish(exchange, routingKey, event, options);
    }
    async subscribe(exchange, queue, routingKey, handler, consumerService) {
        await this.consumer.subscribe(exchange, queue, routingKey, handler, consumerService);
    }
    async saveToOutbox(event, tx) {
        return this.outbox.save(event, tx);
    }
    async publishPendingOutbox(exchange) {
        await this.publisher.publishPendingOutbox(exchange);
    }
};
MessagingService = MessagingService_1 = __decorate([
    Injectable()
], MessagingService);
export { MessagingService };
//# sourceMappingURL=messaging.service.js.map