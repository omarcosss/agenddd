import { PhoneVerifierError } from './phone-verifier.js';
import {
  TwilioVerifyClient,
  type TwilioVerifyService,
} from './twilio-verify.client.js';

const PHONE = '+5582999999999';

function setup() {
  const service = {
    verifications: {
      create: vi.fn<TwilioVerifyService['verifications']['create']>(() =>
        Promise.resolve({ sid: 'VE1' }),
      ),
    },
    verificationChecks: {
      create: vi.fn<TwilioVerifyService['verificationChecks']['create']>(() =>
        Promise.resolve({ status: 'approved' }),
      ),
    },
  } satisfies TwilioVerifyService;
  return { service, client: new TwilioVerifyClient(service) };
}

const twilioError = (code: number, status: number) =>
  Object.assign(new Error(`Twilio said something about ${PHONE}`), {
    code,
    status,
  });

const reasonOf = async (work: Promise<unknown>) => {
  const error = await work.catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(PhoneVerifierError);
  expect((error as Error).message).not.toContain(PHONE);
  return (error as PhoneVerifierError).reason;
};

describe('TwilioVerifyClient', () => {
  it('asks Verify to send the code by SMS, in the language of the request', async () => {
    const { service, client } = setup();
    await client.start(PHONE, 'pt-BR');
    expect(service.verifications.create).toHaveBeenCalledWith({
      to: PHONE,
      channel: 'sms',
      locale: 'pt-BR',
    });
    // No code of our own is ever handed to Twilio.
    expect(
      Object.keys(service.verifications.create.mock.calls[0]![0]),
    ).not.toContain('customCode');
  });

  it('approves only what Verify approves', async () => {
    const { service, client } = setup();
    expect(await client.check(PHONE, '123456')).toBe(true);
    expect(service.verificationChecks.create).toHaveBeenCalledWith({
      to: PHONE,
      code: '123456',
    });

    service.verificationChecks.create.mockResolvedValue({ status: 'pending' });
    expect(await client.check(PHONE, '000000')).toBe(false);
  });

  it('treats an expired or unknown verification as a wrong code', async () => {
    const { service, client } = setup();
    service.verificationChecks.create.mockRejectedValue(
      twilioError(20404, 404),
    );
    expect(await client.check(PHONE, '123456')).toBe(false);
  });

  it.each([
    [60203, 429, 'rate_limited'],
    [60212, 429, 'rate_limited'],
    [99999, 429, 'rate_limited'],
    [60200, 400, 'invalid_number'],
    [60205, 400, 'invalid_number'],
    [20003, 401, 'unavailable'],
    [99999, 500, 'unavailable'],
  ])(
    'maps Twilio error %i (HTTP %i) on send to %s',
    async (code, status, reason) => {
      const { service, client } = setup();
      service.verifications.create.mockRejectedValue(twilioError(code, status));
      expect(await reasonOf(client.start(PHONE, 'en'))).toBe(reason);
    },
  );

  it('maps too many check attempts to rate_limited, and anything else to unavailable', async () => {
    const { service, client } = setup();
    service.verificationChecks.create.mockRejectedValue(
      twilioError(60202, 429),
    );
    expect(await reasonOf(client.check(PHONE, '1'))).toBe('rate_limited');
    service.verificationChecks.create.mockRejectedValue(
      new Error('socket hang up'),
    );
    expect(await reasonOf(client.check(PHONE, '1'))).toBe('unavailable');
  });
});
