import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import { Redis } from 'ioredis';

@Injectable()
export class DbService implements OnModuleDestroy {
  readonly pool: Pool;
  readonly redis: Redis;

  constructor() {
    this.pool = new Pool({
      connectionString:
        process.env.DATABASE_URL ||
        'postgres://admin:secret@localhost:5432/pentagonal_me',
      max: 20, // Keep pool_size * replicas < Postgres max_connections
    });

    this.redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6380');
  }

  async onModuleDestroy() {
    await this.pool.end();
    await this.redis.quit();
  }
}
