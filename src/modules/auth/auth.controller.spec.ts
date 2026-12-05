import { RefreshTokenError, type TokenService } from '@nestjs/authentication';
import { AuthController } from './auth.controller.js';

const refreshFailingWith = (error: Error) =>
  new AuthController(
    {} as never,
    { refresh: () => Promise.reject(error) } as unknown as TokenService,
  ).refresh({ refreshToken: 'token' });

describe('AuthController refresh', () => {
  it.each(['invalid', 'expired', 'reused'] as const)(
    'answers 401 for a token that is %s',
    async (reason) => {
      await expect(
        refreshFailingWith(new RefreshTokenError(reason)),
      ).rejects.toMatchObject({ status: 401 });
    },
  );

  it('lets any other failure through, so it does not sign anyone out', async () => {
    const outage = new Error('database unavailable');
    await expect(refreshFailingWith(outage)).rejects.toBe(outage);
  });
});
