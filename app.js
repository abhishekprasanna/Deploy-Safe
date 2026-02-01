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
            alert('Please enter a valid GitHub URL (e.g., https://github.com/username/repo)');
            return;
        }

        // Start scan
        await performScan(repoUrl);
    });

    // Also allow Enter key to trigger scan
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
    // Extract owner and repo from URL
    // https://github.com/username/repo-name
    const parts = url.replace('https://github.com/', '').replace(/\/$/, '').split('/');
    return {
        owner: parts[0],
        repo: parts[1]
    };
}

async function performScan(repoUrl) {
    const loadingState = document.getElementById('loadingState');
    const resultsArea = document.getElementById('resultsArea');
    
    // Show loading
    loadingState.classList.remove('hidden');
    resultsArea.classList.add('hidden');

    try {
        // Parse URL
        const { owner, repo } = parseGitHubUrl(repoUrl);
        
        // Fetch repository data from GitHub API
        const repoData = await fetchGitHubRepo(owner, repo);
        
        // Run scanners
        const scanResults = await runScanners(repoData);
        
        // Display results
        displayResults(scanResults);
        
    } catch (error) {
        console.error('Scan error:', error);
        alert('Error scanning repository: ' + error.message);
    } finally {
        // Hide loading
        loadingState.classList.add('hidden');
    }
}

async function fetchGitHubRepo(owner, repo) {
    try {
        // Fetch repo metadata
        const repoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`);
        if (!repoResponse.ok) {
            throw new Error('Repository not found or not accessible');
        }
        const repoInfo = await repoResponse.json();

        // Fetch file tree
        const treeResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/main?recursive=1`);
        if (!treeResponse.ok) {
            // Try 'master' branch if 'main' doesn't exist
            const masterResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/master?recursive=1`);
            if (!masterResponse.ok) {
                throw new Error('Could not fetch repository files');
            }
            const masterData = await masterResponse.json();
            return { info: repoInfo, tree: masterData.tree };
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

    // Get list of files
    const files = repoData.tree.map(item => item.path);
    
    // Scanner 1: Check for Dockerfile
    const hasDockerfile = files.some(f => f === 'Dockerfile' || f === 'dockerfile');
    if (!hasDockerfile) {
        results.critical.push({
            title: 'Missing Dockerfile',
            description: 'Your project cannot be deployed to most cloud platforms without a Dockerfile. This file tells the platform how to build and run your application.',
            impact: 'Cannot deploy to AWS, GCP, Heroku, Railway, or most cloud platforms',
            fix: 'Generate Dockerfile based on your project type',
            severity: 'critical'
        });
        results.healthScore -= 20;
    } else {
        results.good.push({
            title: 'Dockerfile present',
            description: 'Your project has deployment instructions'
        });
    }

    // Scanner 2: Check for .env file (should NOT be in repo)
    const hasEnvFile = files.some(f => f === '.env');
    if (hasEnvFile) {
        results.critical.push({
            title: 'Environment file (.env) committed to repository',
            description: 'Your .env file contains sensitive information and should NEVER be committed to Git. This is a major security risk.',
            impact: 'Secrets and API keys are exposed to anyone with repository access',
            fix: 'Remove .env from repository and add to .gitignore',
            severity: 'critical'
        });
        results.healthScore -= 20;
    }

    // Scanner 3: Check for .env.example
    const hasEnvExample = files.some(f => f === '.env.example' || f === '.env.sample');
    if (!hasEnvExample) {
        results.warnings.push({
            title: 'Missing .env.example file',
            description: 'Without an example environment file, other developers won\'t know what environment variables are needed.',
            impact: 'Team onboarding friction, deployment confusion',
            fix: 'Create .env.example with placeholder values',
            severity: 'warning'
        });
        results.healthScore -= 10;
    } else {
        results.good.push({
            title: '.env.example present',
            description: 'Environment variables are documented'
        });
    }

    // Scanner 4: Check for large files
    const largeFiles = repoData.tree.filter(item => item.size && item.size > 1000000); // > 1MB
    if (largeFiles.length > 0) {
        results.warnings.push({
            title: `Large files detected (${largeFiles.length} files > 1MB)`,
            description: `Files: ${largeFiles.slice(0, 3).map(f => f.path).join(', ')}${largeFiles.length > 3 ? '...' : ''}`,
            impact: 'Slow deployment, high bandwidth costs, poor performance',
            fix: 'Optimize images, remove unnecessary large files',
            severity: 'warning'
        });
        results.healthScore -= 10;
    }

    // Scanner 5: Check for README
    const hasReadme = files.some(f => f.toLowerCase().includes('readme'));
    if (hasReadme) {
        results.good.push({
            title: 'README documentation exists',
            description: 'Project is documented'
        });
    }

    // Scanner 6: Check for .gitignore
    const hasGitignore = files.some(f => f === '.gitignore');
    if (hasGitignore) {
        results.good.push({
            title: '.gitignore present',
            description: 'Project properly ignores unnecessary files'
        });
    }

    // Detect project type for better recommendations
    const hasPackageJson = files.some(f => f === 'package.json');
    const hasRequirementsTxt = files.some(f => f === 'requirements.txt');
    const hasGemfile = files.some(f => f === 'Gemfile');
    
    if (hasPackageJson) {
        results.projectType = 'Node.js';
    } else if (hasRequirementsTxt) {
        results.projectType = 'Python';
    } else if (hasGemfile) {
        results.projectType = 'Ruby';
    } else {
        results.projectType = 'Unknown';
    }

    return results;
}

function displayResults(results) {
    const resultsArea = document.getElementById('resultsArea');
    
    // Determine health status
    let healthStatus = 'Good';
    let healthColor = 'green';
    if (results.healthScore < 60) {
        healthStatus = 'Critical';
        healthColor = 'red';
    } else if (results.healthScore < 80) {
        healthStatus = 'Warning';
        healthColor = 'yellow';
    }

    const html = `
        <div class="bg-gray-800 p-8 rounded-xl border border-gray-700">
            <!-- Header -->
            <div class="border-b border-gray-700 pb-6 mb-6">
                <h2 class="text-2xl font-bold mb-2">Scan Complete</h2>
                <div class="flex items-center justify-between">
                    <div>
                        <p class="text-gray-400">Health Score</p>
                        <p class="text-4xl font-bold ${healthColor === 'green' ? 'text-green-500' : healthColor === 'yellow' ? 'text-yellow-500' : 'text-red-500'}">
                            ${results.healthScore}/100
                        </p>
                        <p class="text-sm text-gray-500">${healthStatus}</p>
                    </div>
                    ${results.projectType ? `
                    <div class="text-right">
                        <p class="text-gray-400">Project Type</p>
                        <p class="text-xl font-semibold">${results.projectType}</p>
                    </div>
                    ` : ''}
                </div>
            </div>

            <!-- Critical Issues -->
            ${results.critical.length > 0 ? `
            <div class="mb-6">
                <h3 class="text-xl font-semibold mb-4 text-red-500">🔴 Critical Issues (${results.critical.length})</h3>
                <div class="space-y-4">
                    ${results.critical.map(issue => `
                        <div class="bg-red-900/20 border border-red-800 rounded-lg p-4">
                            <h4 class="font-semibold mb-2">${issue.title}</h4>
                            <p class="text-sm text-gray-400 mb-2">${issue.description}</p>
                            <p class="text-sm text-red-400 mb-3"><strong>Impact:</strong> ${issue.impact}</p>
                            <button class="bg-red-600 hover:bg-red-700 px-4 py-2 rounded text-sm font-medium">
                                ${issue.fix}
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            <!-- Warnings -->
            ${results.warnings.length > 0 ? `
            <div class="mb-6">
                <h3 class="text-xl font-semibold mb-4 text-yellow-500">🟡 Warnings (${results.warnings.length})</h3>
                <div class="space-y-4">
                    ${results.warnings.map(issue => `
                        <div class="bg-yellow-900/20 border border-yellow-800 rounded-lg p-4">
                            <h4 class="font-semibold mb-2">${issue.title}</h4>
                            <p class="text-sm text-gray-400 mb-2">${issue.description}</p>
                            <p class="text-sm text-yellow-400 mb-3"><strong>Impact:</strong> ${issue.impact}</p>
                            <button class="bg-yellow-600 hover:bg-yellow-700 px-4 py-2 rounded text-sm font-medium">
                                ${issue.fix}
                            </button>
                        </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            <!-- Good Practices -->
            ${results.good.length > 0 ? `
            <div class="mb-6">
                <h3 class="text-xl font-semibold mb-4 text-green-500">🟢 Good Practices (${results.good.length})</h3>
                <div class="space-y-2">
                    ${results.good.map(item => `
                        <div class="flex items-start">
                            <span class="text-green-500 mr-2">✓</span>
                            <div>
                                <p class="font-medium">${item.title}</p>
                                <p class="text-sm text-gray-400">${item.description}</p>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>
            ` : ''}

            <!-- Actions -->
            <div class="border-t border-gray-700 pt-6 mt-6">
                <p class="text-gray-400 mb-4">
                    ${results.critical.length > 0 
                        ? `Fix ${results.critical.length} critical issue${results.critical.length > 1 ? 's' : ''} before deploying`
                        : 'Your project is deployment-ready!'}
                </p>
                <div class="flex gap-4">
                    <button class="bg-blue-600 hover:bg-blue-700 px-6 py-2 rounded font-medium">
                        Download Full Report
                    </button>
                    <button class="bg-gray-700 hover:bg-gray-600 px-6 py-2 rounded font-medium">
                        Share Results
                    </button>
                </div>
            </div>
        </div>
    `;

    resultsArea.innerHTML = html;
    resultsArea.classList.remove('hidden');
    
    // Scroll to results
    resultsArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
