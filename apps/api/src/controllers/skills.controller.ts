import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import type {
  AddResourceRequest,
  AssistantMessageRequest,
  CompareVersionsRequest,
  CreateSkillRequest,
  DeleteResourceRequest,
  DraftDiffResponse,
  ImportSkillPackageRequest,
  MarkDiffReviewedRequest,
  MoveResourceRequest,
  PublishSkillRequest,
  RollbackSkillRequest,
  SaveDraftFileRequest,
  SkillDto,
  SkillSummary,
  VersionDiffResponse,
} from '@skill-hub/shared';

import { SkillsService } from '../skills.service';
import { optionalBodyBoolean, optionalBodyRecord, readUserConfirmation } from './request-body';

@Controller('skills')
export class SkillsController {
  constructor(private readonly skills: SkillsService) {}

  @Get()
  list(
    @Query('draftOnly') draftOnly?: string,
    @Query('agentReadable') agentReadable?: string
  ): SkillSummary[] {
    return this.skills.list({
      draftOnly: draftOnly === 'true',
      agentReadable: agentReadable === 'true',
    });
  }

  @Post()
  create(@Body() body?: unknown): SkillDto {
    return this.skills.createSkill(optionalBodyRecord<CreateSkillRequest>(body, 'Skill 创建请求'));
  }

  @Post('import-package')
  importPackage(@Body() body?: unknown): SkillDto {
    return this.skills.importSkillPackage(
      optionalBodyRecord<ImportSkillPackageRequest>(body, 'Skill 文件包导入请求')
    );
  }

  @Get(':id')
  get(@Param('id') id: string): SkillDto {
    return this.skills.getSkill(id);
  }

  @Post(':id/draft-file')
  saveDraftFile(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<SaveDraftFileRequest>(body, '保存草稿请求');
    return this.skills.saveDraftFile(id, request?.path, request?.content);
  }

  @Post(':id/diff-reviewed')
  markDiffReviewed(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<MarkDiffReviewedRequest>(body, 'Diff 审查请求');
    return this.skills.markDiffReviewed(id, request?.filePath);
  }

  @Get(':id/draft-diff')
  getDraftDiff(@Param('id') id: string, @Query('filePath') filePath?: string): DraftDiffResponse {
    return this.skills.compareDraft(id, filePath);
  }

  @Post(':id/validate')
  validate(@Param('id') id: string): SkillDto {
    return this.skills.validateDraft(id);
  }

  @Post(':id/publish')
  publish(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<PublishSkillRequest>(body, '发布请求');
    const confirmed = readUserConfirmation(request?.confirmed, '发布确认');
    return this.skills.publish(id, request?.version, request?.note, confirmed);
  }

  @Post(':id/assistant/messages')
  assistantMessage(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<AssistantMessageRequest>(body, '助手请求');
    const focus = optionalBodyBoolean(request?.focus, '助手 focus') ?? false;
    return this.skills.assistantMessage(id, request?.message, { focus });
  }

  @Post(':id/resources')
  addResource(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<AddResourceRequest>(body, '新增资源请求');
    return this.skills.addResource(id, request?.path, request?.content);
  }

  @Post(':id/resources/move')
  moveResource(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<MoveResourceRequest>(body, '移动资源请求');
    return this.skills.moveResource(id, request?.fromPath, request?.toPath);
  }

  @Post(':id/resources/delete')
  deleteResource(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<DeleteResourceRequest>(body, '删除资源请求');
    return this.skills.deleteResource(id, request?.path);
  }

  @Post(':id/compare-versions')
  compareVersions(@Param('id') id: string, @Body() body?: unknown): VersionDiffResponse {
    const request = optionalBodyRecord<CompareVersionsRequest>(body, '版本比较请求');
    return this.skills.compareVersions(id, request?.targetVersion, request?.filePath);
  }

  @Post(':id/rollback')
  rollback(@Param('id') id: string, @Body() body?: unknown): SkillDto {
    const request = optionalBodyRecord<RollbackSkillRequest>(body, '回滚请求');
    const confirmed = readUserConfirmation(request?.confirmed, '回滚确认');
    return this.skills.rollback(id, request?.targetVersion, confirmed);
  }
}
