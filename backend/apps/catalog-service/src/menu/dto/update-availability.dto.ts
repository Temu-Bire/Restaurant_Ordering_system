import { IsBoolean } from 'class-validator';

export class UpdateManualAvailabilityDto {
  @IsBoolean()
  isManuallyAvailable: boolean;
}

export class UpdateStockOutDto {
  @IsBoolean()
  isStockOut: boolean;
}