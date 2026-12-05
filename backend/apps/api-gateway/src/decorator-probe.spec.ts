import { Injectable } from '@nestjs/common';

@Injectable()
class ProbeService {}

describe('app decorator', () => {
  it('constructs', () => {
    expect(new ProbeService()).toBeInstanceOf(ProbeService);
  });
});
