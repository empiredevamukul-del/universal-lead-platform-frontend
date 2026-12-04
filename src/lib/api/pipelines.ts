import { apiGet, apiPatch, apiPost } from './client';
import type {
  CreateStageRequest,
  PipelineResponse,
  StageResponse,
  UpdateStageRequest,
} from './types';

export const pipelinesApi = {
  list: () => apiGet<PipelineResponse[]>('/pipelines'),
  create: (name: string) => apiPost<PipelineResponse>('/pipelines', { name }),
  addStage: (pipelineId: string, body: CreateStageRequest) =>
    apiPost<StageResponse>(`/pipelines/${pipelineId}/stages`, body),
  updateStage: (pipelineId: string, stageId: string, body: UpdateStageRequest) =>
    apiPatch<StageResponse>(`/pipelines/${pipelineId}/stages/${stageId}`, body),
};
