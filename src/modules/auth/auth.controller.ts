import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  Public,
  RefreshTokenError,
  TokenService,
} from '@nestjs/authentication';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AppError } from '../../common/errors/app-error.js';
import {
  refreshSchema,
  signInSchema,
  signUpSchema,
  type RefreshDto,
  type SessionResponse,
  type SignInDto,
  type SignUpDto,
  type TokensResponse,
} from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';

@ApiTags('auth')
@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentialsService: CredentialsService,
    private readonly tokenService: TokenService,
  ) {}

  @Post('sign-up')
  @ApiOperation({ summary: 'Create an account and sign in' })
  async signUp(
    @Body({ schema: signUpSchema }) body: SignUpDto,
  ): Promise<SessionResponse> {
    const user = await this.credentialsService.register(body);
    return { user, ...(await this.issue(user.id)) };
  }

  @Post('sign-in')
  @HttpCode(200)
  @ApiOperation({ summary: 'Exchange an e-mail and password for tokens' })
  async signIn(
    @Body({ schema: signInSchema }) body: SignInDto,
  ): Promise<SessionResponse> {
    const user = await this.credentialsService.verify(
      body.email,
      body.password,
    );
    if (!user) {
      throw AppError.unauthorized('auth.invalidCredentials');
    }
    return { user, ...(await this.issue(user.id)) };
  }

  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Exchange a refresh token for a new pair',
    description:
      'Each refresh token works once. Presenting a spent one revokes the whole family.',
  })
  async refresh(
    @Body({ schema: refreshSchema }) body: RefreshDto,
  ): Promise<TokensResponse> {
    try {
      return await this.tokenService.refresh(body.refreshToken);
    } catch (error) {
      // Only a refused token ends a session. An outage must answer as one,
      // or the web app would sign the person out.
      if (error instanceof RefreshTokenError) {
        throw AppError.unauthorized('auth.invalidRefreshToken');
      }
      throw error;
    }
  }

  @Post('sign-out')
  @HttpCode(204)
  @ApiOperation({ summary: 'Revoke a refresh token and its family' })
  async signOut(
    @Body({ schema: refreshSchema }) body: RefreshDto,
  ): Promise<void> {
    await this.tokenService.revoke(body.refreshToken);
  }

  private issue(userId: string): Promise<TokensResponse> {
    return this.tokenService.issue(userId, {
      method: 'password',
      claims: { amr: ['pwd'] },
    });
  }
}
