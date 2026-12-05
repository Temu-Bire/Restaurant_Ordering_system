import { CommonService } from '@app/common';

describe('alias import', () => {
  it('constructs', () => {
    expect(new CommonService()).toBeInstanceOf(CommonService);
  });
});
