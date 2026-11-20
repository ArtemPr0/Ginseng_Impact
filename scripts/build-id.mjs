// The build's id for multiplayer (net/Protocol NET_VERSION): the commit, '+' when src/ or public/ has changes on top.
import { execSync } from 'node:child_process';

export function buildId() {
  try {
    const head = execSync('git rev-parse --short HEAD').toString().trim();
    const dirty = execSync('git status --porcelain --untracked-files=no -- src public').toString().trim() ? '+' : '';
    return head + dirty;
  } catch {
    return 'dev';
  }
}
