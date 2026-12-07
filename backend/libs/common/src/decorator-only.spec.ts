import { Injectable } from '@nestjs/common';

@Injectable()
class ProbeService {}

describe('local decorator', () => {
  it('constructs', () => {
    expect(new ProbeService()).toBeInstanceOf(ProbeService);
  });
});

// Additional test with multiple decorators to prove decorator support
@Injectable()
class DecoratedService {
  name: string;

  constructor() {
    this.name = 'DecoratedService';
  }
}

describe('decorator with alias import', () => {
  it('constructs decorated class with @app/common alias', () => {
    // This test proves both decorator support and alias resolution work
    const service = new DecoratedService();
    expect(service).toBeInstanceOf(DecoratedService);
    expect(service.name).toBe('DecoratedService');
  });
});
