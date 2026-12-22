import { ProfileDto, ProjectDto } from '../models/project';

const REPO_NAME = 'kuntal-pramanik/algoverse';
const REPO = `https://github.com/${REPO_NAME}`;

const profile = (handle: string): ProfileDto => ({ handle, url: `https://github.com/${handle}` });

export const PROJECT: ProjectDto = {
  repo: REPO,
  repoName: REPO_NAME,
  fork: `${REPO}/fork`,
  newIssue: `${REPO}/issues/new`,
  contributors: [
    { name: 'Kuntal Pramanik', profiles: [profile('kuntal-pramanik'), profile('kuntalp-IAL')] },
    { name: 'Joy Kumar Sarkar', profiles: [profile('JoyKumarSarkar')] },
  ],
};
