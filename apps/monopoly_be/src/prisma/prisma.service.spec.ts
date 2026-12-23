import { warmPool } from './prisma.service';

describe('warmPool', () => {
  it('chạy đúng số lượng query no-op song song để làm ấm pool', async () => {
    const query = jest.fn().mockResolvedValue(undefined);

    await warmPool({ query }, 2);

    expect(query).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('không làm gì khi count = 0', async () => {
    const query = jest.fn().mockResolvedValue(undefined);

    await warmPool({ query }, 0);

    expect(query).not.toHaveBeenCalled();
  });
});
