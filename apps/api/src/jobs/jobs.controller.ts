import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JobsService } from './jobs.service';
import { ProjectsService } from '../projects/projects.service';

@ApiTags('jobs')
@Controller()
export class JobsController {
  constructor(
    private readonly jobs: JobsService,
    private readonly projects: ProjectsService,
  ) {}

  @Get('projects/:id/jobs')
  async list(@Param('id') id: string) {
    await this.projects.get(id);
    return this.jobs.listar(id);
  }

  /** O job pode ser de outro projeto: valida que ele pertence ao usuário logado. */
  @Post('jobs/:jobId/retry')
  async retry(@Param('jobId') jobId: string) {
    const job = await this.jobs.buscar(jobId);
    await this.projects.get(job.projectId);
    return this.jobs.retry(jobId);
  }
}
