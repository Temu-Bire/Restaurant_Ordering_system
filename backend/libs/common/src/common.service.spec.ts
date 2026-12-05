import { Injectable } from '@nestjs/common';
import { CommonService } from '@app/common';

@Injectable()
class ProbeService {}

describe('CommonService', () => {
  it('loads a decorated class from @app/common', () => {
    expect(new CommonService()).toBeInstanceOf(CommonService);
    expect(new ProbeService()).toBeInstanceOf(ProbeService);
  });
});
