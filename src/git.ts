import { simpleGit, type SimpleGit } from 'simple-git';

export interface GitState {
  branch: string;
  /** Files with uncommitted changes. */
  dirty: number;
  ahead: number;
  behind: number;
  /** Age of the last commit, e.g. "5 weeks ago". Empty when there are no commits. */
  last: string;
}

const NOT_A_REPO: GitState = {
  branch: '(not a git repo)',
  dirty: 0,
  ahead: 0,
  behind: 0,
  last: '',
};

async function lastCommitAge(git: SimpleGit): Promise<string> {
  try {
    return (await git.raw(['log', '-1', '--format=%cr'])).trim();
  } catch {
    return ''; // a repo with no commits yet has no last commit
  }
}

export async function readGitState(path: string): Promise<GitState> {
  const git = simpleGit(path);
  try {
    const [status, last] = await Promise.all([git.status(), lastCommitAge(git)]);
    return {
      branch: status.current ?? '(detached)',
      dirty: status.files.length,
      ahead: status.ahead,
      behind: status.behind,
      last,
    };
  } catch {
    return NOT_A_REPO; // simple-git throws when `path` is not inside a repository
  }
}
