/**
 * Downloads a public repository as an archive, for hosts without the git program (Vercel).
 */

const axios = require('axios');
const tar = require('tar');
const { pipeline } = require('stream/promises');

const MAX_BYTES = 200 * 1024 * 1024;

const archiveUrl = ({ platform, owner, repo }, ref) =>
    platform === 'gitlab'
        ? `https://gitlab.com/${owner}/${repo}/-/archive/${ref}/${repo}.tar.gz`
        : `https://codeload.github.com/${owner}/${repo}/tar.gz/${ref}`;

async function downloadRepository(repoInfo, targetPath, branch) {
    const ref = encodeURIComponent(branch || 'HEAD');
    const response = await axios.get(archiveUrl(repoInfo, ref), {
        responseType: 'stream',
        timeout: 60000
    });

    let extracted = 0;
    await pipeline(
        response.data,
        tar.x({
            cwd: targetPath,
            strip: 1,
            // Links could point at files outside the repository, so only real files are kept.
            filter: (_path, entry) => {
                if (entry.type !== 'File' && entry.type !== 'Directory') return false;
                extracted += entry.size || 0;
                if (extracted > MAX_BYTES) {
                    response.data.destroy(new Error('Repository is too large to scan here'));
                    return false;
                }
                return true;
            }
        })
    );
}

module.exports = { downloadRepository };
