import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AtherIntegrationController } from './ather-integration.controller';
import { AtherIntegrationService } from './ather-integration.service';
import { ATHER_PROVIDER } from './interfaces/ather-provider.interface';
import { ExperimentalCerberusProvider } from './providers/experimental-cerberus.provider';
import { MockAtherProvider } from './providers/mock-ather.provider';

@Module({
  controllers: [AtherIntegrationController],
  providers: [
    MockAtherProvider,
    ExperimentalCerberusProvider,
    {
      provide: ATHER_PROVIDER,
      inject: [ConfigService, MockAtherProvider, ExperimentalCerberusProvider],
      useFactory: (
        configService: ConfigService,
        mockProvider: MockAtherProvider,
        experimentalProvider: ExperimentalCerberusProvider,
      ) => {
        const mode = configService.get<string>('ather.providerMode');
        if (mode === 'experimental_cerberus') {
          return experimentalProvider;
        }
        return mockProvider;
      },
    },
    AtherIntegrationService,
  ],
  exports: [ATHER_PROVIDER, MockAtherProvider, AtherIntegrationService],
})
export class AtherIntegrationModule {}
