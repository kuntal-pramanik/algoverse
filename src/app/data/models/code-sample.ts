export type CodeLang = 'python' | 'javascript' | 'java' | 'cpp';

/** One line of real code, linked to the pseudocode line it implements (if any). */
export interface CodeLineDto {
  readonly text: string;
  /** 0-based pseudocode line; the line is highlighted while the animation is on that step. */
  readonly step?: number;
}

/** Implementation of a topic's algorithm in one programming language. */
export interface CodeSampleDto {
  readonly lang: CodeLang;
  readonly label: string;
  readonly lines: readonly CodeLineDto[];
}

export const CODE_LANG_LABELS: Readonly<Record<CodeLang, string>> = {
  python: 'Python',
  javascript: 'JavaScript',
  java: 'Java',
  cpp: 'C++',
};
