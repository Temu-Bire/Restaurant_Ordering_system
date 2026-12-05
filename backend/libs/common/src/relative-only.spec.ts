import { CommonService } from './common.service.js';

describe('relative import', () => {
  it('constructs', () => {
    expect(new CommonService()).toBeInstanceOf(CommonService);
  });
});