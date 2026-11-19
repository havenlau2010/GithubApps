import { GitHubAsset, GitHubRelease, RepoInspectionResult } from '../types';

export class GitHubApiService {
  /**
   * Parse user input string into owner and repo.
   * Handles:
   * - https://github.com/owner/repo
   * - https://github.com/owner/repo/releases
   * - git@github.com:owner/repo.git
   * - owner/repo
   */
  static parseRepoUrl(input: string): { owner: string; repo: string } | null {
    const trimmed = input.trim().replace(/\.git$/, '');
    const httpMatch = trimmed.match(/github\.com\/([^/]+)\/([^/]+)/i);
    if (httpMatch) {
      return { owner: httpMatch[1], repo: httpMatch[2].replace(/\/.*$/, '') };
    }
    const sshMatch = trimmed.match(/github\.com:([^/]+)\/([^/]+)/i);
    if (sshMatch) {
      return { owner: sshMatch[1], repo: sshMatch[2].replace(/\/.*$/, '') };
    }
    const simpleMatch = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/);
    if (simpleMatch) {
      return { owner: simpleMatch[1], repo: simpleMatch[2] };
    }
    return null;
  }

  /**
   * Heuristic score for Windows asset selection.
   * Higher score = better candidate for a Windows 64-bit user.
   */
  static scoreAsset(name: string): number {
    const lower = name.toLowerCase();
    let score = 0;

    // Disqualification / Heavy penalties
    if (
      lower.includes('linux') ||
      lower.includes('darwin') ||
      lower.includes('macos') ||
      lower.includes('osx') ||
      lower.includes('android') ||
      lower.includes('ios') ||
      lower.endsWith('.deb') ||
      lower.endsWith('.rpm') ||
      lower.endsWith('.dmg') ||
      lower.endsWith('.tar.gz') ||
      lower.endsWith('.sha256') ||
      lower.endsWith('.sha512') ||
      lower.endsWith('.md5') ||
      lower.endsWith('.sig') ||
      lower.endsWith('.asc')
    ) {
      return -100;
    }

    // ARM vs x64 penalty (assume standard x64 Windows machine unless specified)
    if (lower.includes('arm64') || lower.includes('aarch64') || lower.includes('armv7')) {
      score -= 20;
    }

    // Windows target match
    if (lower.includes('win') || lower.includes('windows')) {
      score += 30;
    }

    // Architecture match
    if (
      lower.includes('x64') ||
      lower.includes('x86_64') ||
      lower.includes('amd64') ||
      lower.includes('win64')
    ) {
      score += 25;
    }

    // Portable preference (easiest for isolated directory management)
    if (lower.includes('portable') || lower.includes('standalone')) {
      score += 20;
    }

    // File format priority
    if (lower.endsWith('.zip') || lower.endsWith('.7z')) {
      score += 25;
    } else if (lower.endsWith('.exe')) {
      // Exe could be installer or standalone
      if (lower.includes('setup') || lower.includes('installer')) {
        score += 15;
      } else {
        score += 22;
      }
    } else if (lower.endsWith('.msi')) {
      score += 18;
    }

    return score;
  }

  /**
   * Inspect a GitHub repository: fetch info, releases, and README
   */
  static async inspectRepo(
    owner: string,
    repo: string,
    token?: string
  ): Promise<RepoInspectionResult> {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github.v3+json',
    };
    if (token) {
      headers['Authorization'] = `token ${token}`;
    }

    // 1. Fetch Repo info
    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
    if (!repoRes.ok) {
      if (repoRes.status === 404) {
        throw new Error(`找不到仓库 ${owner}/${repo}，请检查 URL 是否正确或仓库是否公开`);
      }
      if (repoRes.status === 403) {
        throw new Error('GitHub API 调用次数超限，请在设置中配置个人 GitHub Token (PAT)');
      }
      throw new Error(`获取仓库信息失败 (${repoRes.status}): ${repoRes.statusText}`);
    }
    const repoData = await repoRes.json();

    // 2. Fetch latest release
    let latestRelease: GitHubRelease | null = null;
    let scoredAssets: GitHubAsset[] = [];
    let recommendedAsset: GitHubAsset | null = null;

    try {
      const releaseRes = await fetch(
        `https://api.github.com/repos/${owner}/${repo}/releases/latest`,
        { headers }
      );
      if (releaseRes.ok) {
        const releaseData = await releaseRes.json();
        latestRelease = {
          id: releaseData.id,
          tag_name: releaseData.tag_name,
          name: releaseData.name || releaseData.tag_name,
          body: releaseData.body || '',
          published_at: releaseData.published_at,
          assets: releaseData.assets || [],
        };

        // Score assets
        scoredAssets = (latestRelease.assets || []).map((asset: any) => {
          const score = this.scoreAsset(asset.name);
          return {
            id: asset.id,
            name: asset.name,
            size: asset.size,
            browser_download_url: asset.browser_download_url,
            score,
            isRecommended: false,
          };
        });

        // Sort descending by score
        scoredAssets.sort((a, b) => (b.score || 0) - (a.score || 0));

        // Best match with positive score
        if (scoredAssets.length > 0 && (scoredAssets[0].score || 0) > 0) {
          scoredAssets[0].isRecommended = true;
          recommendedAsset = scoredAssets[0];
        }
      }
    } catch (e) {
      console.warn('Failed to fetch release info:', e);
    }

    // 3. Fetch README snippet
    let readmeSnippet = '';
    try {
      const readmeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, {
        headers,
      });
      if (readmeRes.ok) {
        const readmeData = await readmeRes.json();
        if (readmeData.content) {
          // Base64 decode UTF-8 string safely
          const binaryString = atob(readmeData.content.replace(/\s/g, ''));
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          const decoded = new TextDecoder('utf-8').decode(bytes);
          readmeSnippet = decoded.slice(0, 4000); // Take first 4000 characters
        }
      }
    } catch (e) {
      console.warn('Failed to fetch README:', e);
    }

    return {
      owner,
      repo,
      name: repoData.name,
      description: repoData.description || '',
      topics: repoData.topics || [],
      stars: repoData.stargazers_count || 0,
      license: repoData.license?.spdx_id,
      readmeSnippet,
      latestRelease,
      recommendedAsset,
      allAssets: scoredAssets,
    };
  }
}
