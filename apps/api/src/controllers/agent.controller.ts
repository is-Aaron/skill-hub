import { Controller, Get, Param } from '@nestjs/common';
import type {
  AgentResourceView,
  AgentSkillDiscovery,
  AgentView,
  SkillSummary,
} from '@skill-hub/shared';

import { SkillsService } from '../skills.service';

@Controller('agent')
export class AgentController {
  constructor(private readonly skills: SkillsService) {}

  @Get('skills')
  listReadableSkills(): AgentSkillDiscovery[] {
    return this.skills.listAgentReadableSkills();
  }

  @Get('skills/:id')
  getReadableSkill(@Param('id') id: string): SkillSummary {
    return this.skills.getAgentSkillSummary(id);
  }

  @Get('skills/:id/agent-view')
  getAgentView(@Param('id') id: string): AgentView {
    return this.skills.getPublishedAgentView(id);
  }

  @Get('skills/:id/resources')
  getResources(@Param('id') id: string): AgentResourceView[] {
    return this.skills.getPublishedResources(id);
  }
}
