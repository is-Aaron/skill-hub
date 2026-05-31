import { Module } from '@nestjs/common';

import { AgentController } from './controllers/agent.controller';
import { HealthController } from './controllers/health.controller';
import { SkillsController } from './controllers/skills.controller';
import { SkillsRepository } from './skills.repository';
import { SkillsService } from './skills.service';

@Module({
  controllers: [HealthController, SkillsController, AgentController],
  providers: [SkillsRepository, SkillsService],
})
export class AppModule {}
