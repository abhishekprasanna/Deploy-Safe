// DeploySafe - Main Application Logic

document.addEventListener('DOMContentLoaded', function() {
    const scanButton = document.getElementById('scanButton');
    const repoUrlInput = document.getElementById('repoUrl');
    const loadingState = document.getElementById('loadingState');
    const resultsArea = document.getElementById('resultsArea');

    scanButton.addEventListener('click', async function() {
        const repoUrl = repoUrlInput.value.trim();
        
        // Validate URL
        if (!repoUrl) {
            alert('Please enter a GitHub repository URL');
            return;
        }

        if (!isValidGitHubUrl(repoUrl)) {
            alert('Please enter a valid GitHub URL (example: https://github.com/username/repo-name)');
            return;
        }

        // Start scan
        await performScan(repoUrl);
    });

    // Allow Enter key to trigger scan
    repoUrlInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            scanButton.click();
        }
    });
});

function isValidGitHubUrl(url) {
    const githubPattern = /^https:\/\/github\.com\/[\w-]+\/[\w-]+\/?$/;
    return githubPattern.test(url);
}

function parseGitHubUrl(url) {
    const parts = url.replace('https://github.com/', '').replace(/\/$/, '').split('/');
    return {
        owner: parts[0],
        repo: parts[1]
    };
}

async function performScan(repoUrl) {
    const loadingState = document.getElementById('loadingState');
    const resultsArea = document.getElementById('resultsArea');
    
    loadingState.classList.remove('hidden');
    resultsArea.classList.add('hidden');

    try {
        const { owner, repo } = parseGitHubUrl(repoUrl);
        const repoData = await fetchGitHubRepo(owner, repo);
        const scanResults = await runScanners(repoData);
        displayResults(scanResults);
    } catch (error) {
        console.error('Scan error:', error);
        
        let userMessage = 'Error scanning repository. Please try again.';
        
        if (error.message.includes('not found or not accessible')) {
            userMessage = 'Repository not found or it is private (free scans only work on public repos).';
        } else if (error.message.includes('rate limit')) {
            userMessage = 'Too many scans right now (GitHub limit reached). Wait 5–60 minutes and try again.';
        } else if (error.message.includes('Could not fetch repository files')) {
            userMessage = 'Could not read the files in this repo. It might be empty or restricted.';
        }
        
        alert(userMessage);
    } finally {
        loadingState.classList.add('hidden');
    }
}

async function fetchGitHubRepo(owner, repo) {
    const headers = {
        'Accept': 'application/vnd.github.v3+json',
    };

    // Add token if it exists in Vercel environment
    if (process.env.GITHUB_TOKEN) {
        headers['Authorization'] = `token ${process.env.GITHUB_TOKEN}`;
    }

    try {
        // 1. Get repo info (to find default branch)
        const repoResponse = await fetch(
            `https://api.github.com/repos/${owner}/${repo}`,
            { headers }
        );

        if (!repoResponse.ok) {
            if (repoResponse.status === 403) {
                throw new Error('Rate limit exceeded or forbidden. Try again later.');
            }
            if (repoResponse.status === 404) {
                throw new Error('Repository not found or not accessible');
            }
            throw new Error(`GitHub API error: ${repoResponse.status}`);
        }

        const repoInfo = await repoResponse.json();
        const defaultBranch = repoInfo.default_branch || 'main';

        // 2. Get file tree using the correct default branch
        let treeUrl = `https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`;
        let treeResponse = await fetch(treeUrl, { headers });

        if (!treeResponse.ok && defaultBranch !== 'master') {
            // Fallback to master if default branch failed
            treeUrl = `https://api.github.com/repos/${owner}/${repo}/git/trees/master?recursive=1`;
            treeResponse = await fetch(treeUrl, { headers });
        }

        if (!treeResponse.ok) {
            throw new Error('Could not fetch repository files');
        }

        const treeData = await treeResponse.json();

        return {
            info: repoInfo,
            tree: treeData.tree
        };
    } catch (error) {
        throw error;
    }
}

async function runScanners(repoData) {
    const results = {
        healthScore: 100,
        critical: [],
        warnings: [],
        good: []
    };

    const files = repoData.tree.map(item => item.path);

    // Scanner 1: Dockerfile
    const hasDockerfile = files.some(f => f.toLowerCase() === 'dockerfile');
    if (!hasDockerfile) {
        results.critical.push({
            title: 'Missing Dockerfile',
            description: 'Most cloud platforms need this file to know how to build & run your app.',
            impact: 'Cannot deploy easily to Vercel, Railway, Fly.io, Render, AWS, GCP...',
            fix: 'Generate a Dockerfile based on your project type',
            severity: 'critical'
        });
        results.healthScore -= 20;
    } else {
        results.good.push({ title: 'Dockerfile found', description: 'Deployment instructions exist' });
    }

    // Scanner 2: .env committed (security risk)
    const hasEnvFile = files.some(f => f === '.env');
    if (hasEnvFile) {
        results.critical.push({
            title: '.env file is in the repository!',
            description: 'This usually contains secrets like API keys — never commit it!',
            impact: 'Anyone can steal your keys/tokens/passwords',
            fix: 'Remove .env, add it to .gitignore, rotate leaked secrets',
            severity: 'critical'
        });
        results.healthScore -= 20;
    }

    // Scanner 3: .env.example
    const hasEnvExample = files.some(f => f === '.env.example' || f === '.env.sample');
    if (!hasEnvExample) {
        results.warnings.push({
            title: 'No .env.example file',
            description: 'New developers won’t know which variables your app needs.',
            impact: 'Harder onboarding and deployment mistakes',
            fix: 'Create .env.example with fake/placeholder values',
            severity: 'warning'
        });
        results.healthScore -= 10;
    } else {
        results.good.push({ title: '.env.example exists', description: 'Env vars are documented' });
    }

    // Scanner 4: Large files (>1MB)
    const largeFiles = repoData.tree.filter(item => item.type === 'blob' && item.size > 1000000);
    if (largeFiles.length > 0) {
        results.warnings.push({
            title: `${largeFiles.length} large file${largeFiles.length > 1 ? 's' : ''} (>1MB)`,
            description: `Examples: ${largeFiles.slice(0,3).map(f => f.path).join(', ')}${largeFiles.length > 3 ? ' ...' : ''}`,
            impact: 'Slower clones, higher costs, deployment timeouts',
            fix: 'Move big files to Git LFS or remove them',
            severity: 'warning'
        });
        results.healthScore -= 10 * Math.min(1, largeFiles.length / 5); // cap penalty
    }

    // Scanner 5 & 6: README + .gitignore
    if (files.some(f => f.toLowerCase().includes('readme'))) {
        results.good.push({ title: 'README found', description: 'Project is documented' });
    }
    if (files.some(f => f === '.gitignore')) {
        results.good.push({ title: '.gitignore found', description: 'Good hygiene' });
    }

    // Project type detection
    if (files.some(f => f === 'package.json'))        results.projectType = 'Node.js / JavaScript';
    else if (files.some(f => f === 'requirements.txt')) results.projectType = 'Python';
    else if (files.some(f => f === 'Gemfile'))         results.projectType = 'Ruby';
    else if (files.some(f => f === 'pom.xml'))         results.projectType = 'Java / Maven';
    else if (files.some(f => f === 'go.mod'))          results.projectType = 'Go';
    else                                               results.projectType = 'Unknown';

    return results;
}

function displayResults(results) {
    const resultsArea = document.getElementById('resultsArea');
    
    let healthStatus = 'Good';
    let healthColor = 'green-500';
    if (results.healthScore < 60) {
        healthStatus = 'Critical';
        healthColor = 'red-500';
    } else if (results.healthScore < 80) {
        healthStatus = 'Needs Attention';
        healthColor = 'yellow-500';
    }

    const html = `
        <div class="bg-gray-800 p-8 rounded-xl border border-gray-700">
            <div class="border-b border-gray-700 pb-6 mb-6">
                <h2 class="text-2xl font-bold mb-2">Scan Results</h2>
                <div class="flex items-center justify-between flex-wrap gap-4">
                    <div>
                        <p class="text-gray-400">Health Score</p>
                        <p class="text-5xl font-bold text-${healthColor}">
                            ${results.healthScore}/100
                        </p>
                        <p class="text-sm text-gray-400 mt-1">${healthStatus}</p>
                    </div>
                    ${results.projectType ? `
                        <div class="text-right">
                            <p class="text-gray-400">Detected Type</p>
                            <p class="text-2xl font-semibold">${results.projectType}</p>
                        </div>
                    ` : ''}
                </div>
            </div>

            ${results.critical.length > 0 ? `
            <div class="mb-8">
                <h3 class="text-xl font-bold text-red-500 mb-4">🔴 Critical (${results.critical.length})</h3>
                <div class="space-y-4">
                    ${results.critical.map(issue => `
                    <div class="bg-red-950/40 border border-red-800/60 rounded-lg p-5">
                        <h4 class="font-bold mb-2">${issue.title}</h4>
                        <p class="text-gray-300 mb-2">${issue.description}</p>
                        <p class="text-sm text-red-300 mb-3"><strong>Impact:</strong> ${issue.impact}</p>
                        <button class="bg-red-700 hover:bg-red-600 px-4 py-2 rounded text-sm">
                            ${issue.fix}
                        </button>
                    </div>
                    `).join('')}
                </div>
            </div>` : ''}

            ${results.warnings.length > 0 ? `
            <div class="mb-8">
                <h3 class="text-xl font-bold text-yellow-500 mb-4">🟡 Warnings (${results.warnings.length})</h3>
                <div class="space-y-4">
                    ${results.warnings.map(issue => `
                    <div class="bg-yellow-950/30 border border-yellow-800/50 rounded-lg p-5">
                        <h4 class="font-bold mb-2">${issue.title}</h4>
                        <p class="text-gray-300 mb-2">${issue.description}</p>
                        <p class="text-sm text-yellow-300 mb-3"><strong>Impact:</strong> ${issue.impact}</p>
                        <button class="bg-yellow-700 hover:bg-yellow-600 px-4 py-2 rounded text-sm">
                            ${issue.fix}
                        </button>
                    </div>
                    `).join('')}
                </div>
            </div>` : ''}

            ${results.good.length > 0 ? `
            <div class="mb-8">
                <h3 class="text-xl font-bold text-green-500 mb-4">🟢 Good (${results.good.length})</h3>
                <div class="space-y-3">
                    ${results.good.map(item => `
                    <div class="flex items-start">
                        <span class="text-green-500 text-xl mr-3">✓</span>
                        <div>
                            <p class="font-medium">${item.title}</p>
                            <p class="text-sm text-gray-400">${item.description}</p>
                        </div>
                    </div>
                    `).join('')}
                </div>
            </div>` : ''}

            <div class="border-t border-gray-700 pt-6 mt-6">
                <p class="text-gray-300 mb-4 font-medium">
                    ${results.critical.length > 0 
                        ? `Fix the ${results.critical.length} critical issue${results.critical.length > 1 ? 's' : ''} before deploying!`
                        : 'Looks deployment-ready! 🎉'}
                </p>
                <div class="flex flex-wrap gap-4">
                    <button class="bg-blue-600 hover:bg-blue-700 px-6 py-3 rounded font-medium">
                        Download Report
                    </button>
                    <button class="bg-gray-700 hover:bg-gray-600 px-6 py-3 rounded font-medium">
                        Share Results
                    </button>
                </div>
            </div>
        </div>
    `;

    resultsArea.innerHTML = html;
    resultsArea.classList.remove('hidden');
    resultsArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
