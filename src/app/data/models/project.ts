/** One GitHub account of a contributor. */
export interface ProfileDto {
  readonly handle: string;
  readonly url: string;
}

export interface ContributorDto {
  readonly name: string;
  readonly profiles: readonly ProfileDto[];
}

/** Where the project lives and who builds it. */
export interface ProjectDto {
  readonly repo: string;
  /** `owner/name`, as shown on GitHub. */
  readonly repoName: string;
  readonly fork: string;
  readonly newIssue: string;
  readonly contributors: readonly ContributorDto[];
}
