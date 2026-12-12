import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateManualAvailabilityDto {
  @IsOptional()
  @IsBoolean()
  isManuallyAvailable?: boolean;

  @IsOptional()
  @IsBoolean()
  isAvailable?: boolean;
}

export class UpdateStockOutDto {
  @IsBoolean()
  isStockOut: boolean;
}
