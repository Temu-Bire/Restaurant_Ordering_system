var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var CommonService_1;
import { Injectable, Logger } from '@nestjs/common';
let CommonService = CommonService_1 = class CommonService {
    logger = new Logger(CommonService_1.name);
    generateId() {
        return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    }
    logInfo(message, context) {
        this.logger.log(message, context);
    }
};
CommonService = CommonService_1 = __decorate([
    Injectable()
], CommonService);
export { CommonService };
//# sourceMappingURL=common.service.js.map