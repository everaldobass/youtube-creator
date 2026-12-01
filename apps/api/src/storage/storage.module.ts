import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LocalStorageDriver } from './local-storage.driver';
import { SupabaseStorageDriver } from './supabase-storage.driver';
import { STORAGE_DRIVER } from './storage.service';

@Global()
@Module({
  providers: [
    {
      provide: STORAGE_DRIVER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const driver = config.get<string>('STORAGE_DRIVER') ?? 'local';
        if (driver === 'local') {
          return new LocalStorageDriver(config.get<string>('STORAGE_LOCAL_DIR') ?? '../../storage');
        }
        if (driver === 'supabase') {
          const url = config.get<string>('SUPABASE_URL') ?? '';
          const serviceRoleKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY') ?? '';
          if (!url || !serviceRoleKey) {
            throw new Error(
              'STORAGE_DRIVER=supabase exige SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no apps/api/.env',
            );
          }
          return new SupabaseStorageDriver({
            url,
            serviceRoleKey,
            bucket: config.get<string>('SUPABASE_STORAGE_BUCKET') ?? 'ytc',
          });
        }
        throw new Error(`STORAGE_DRIVER "${driver}" desconhecido (use "local" ou "supabase")`);
      },
    },
  ],
  exports: [STORAGE_DRIVER],
})
export class StorageModule {}
