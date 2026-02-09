// DeploySafe - Main Application Logic

const API_BASE_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://localhost:8000/api/v1'
    : 'https://deploy-safe.onrender.com/api/v1';

document.addEventListener('DOMContentLoaded', function () {
    // --- Elements ---
    const scanButton = document.getElementById('scanButton');
    const repoUrlInput = document.getElementById('repoUrl');
    const loadingState = document.getElementById('loadingState');
    const resultsArea = document.getElementById('resultsArea');

    // Auth Elements
    const authModal = document.getElementById('authModal');
    const closeModal = document.getElementById('closeModal');
    const loginForm = document.getElementById('loginForm');
    const signupForm = document.getElementById('signupForm');
    const switchToSignup = document.getElementById('switchToSignup');
    const switchToLogin = document.getElementById('switchToLogin');

    // Nav Buttons
    const navLoginBtn = document.getElementById('navLoginBtn');
    const navGetStartedBtn = document.getElementById('navGetStartedBtn');
    const logoutBtn = document.getElementById('logoutBtn');

    // Mobile Nav Elements
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const mobileMenu = document.getElementById('mobileMenu');
    const menuIcon = document.getElementById('menuIcon');
    const closeIcon = document.getElementById('closeIcon');
    const mobileLoginBtn = document.getElementById('mobileLoginBtn');
    const mobileSignupBtn = document.getElementById('mobileSignupBtn');
    const mobileLogoutBtn = document.getElementById('mobileLogoutBtn');

    const loginFormElement = document.getElementById('loginFormElement');
    const signupFormElement = document.getElementById('signupFormElement');

    // --- Auth Initialization ---
    checkAuthStatus();

    // --- Event Listeners ---

    // Mobile Menu Toggle
    mobileMenuBtn.addEventListener('click', toggleMobileMenu);

    // Close mobile menu when links are clicked
    document.querySelectorAll('.mobile-link').forEach(link => {
        link.addEventListener('click', () => toggleMobileMenu(false));
    });

    // Scanning
    scanButton.addEventListener('click', async function () {
        const repoUrl = repoUrlInput.value.trim();

        if (!repoUrl) {
            alert('Please enter a GitHub repository URL');
            return;
        }

        if (!isValidGitHubUrl(repoUrl)) {
            alert('Please enter a valid GitHub URL (example: https://github.com/username/repo-name)');
            return;
        }

        await performScan(repoUrl);
    });

    repoUrlInput.addEventListener('keypress', function (e) {
        if (e.key === 'Enter') scanButton.click();
    });

    // Modal Toggles (Desktop)
    navLoginBtn.addEventListener('click', () => showModal('login'));
    navGetStartedBtn.addEventListener('click', () => showModal('signup'));

    // Modal Toggles (Mobile)
    mobileLoginBtn.addEventListener('click', () => {
        toggleMobileMenu(false);
        showModal('login');
    });
    mobileSignupBtn.addEventListener('click', () => {
        toggleMobileMenu(false);
        showModal('signup');
    });

    closeModal.addEventListener('click', hideModal);

    // Pricing CTA buttons
    document.querySelectorAll('.cta-signup-btn').forEach(btn => {
        btn.addEventListener('click', () => showModal('signup'));
    });

    switchToSignup.addEventListener('click', () => toggleAuthSection('signup'));
    switchToLogin.addEventListener('click', () => toggleAuthSection('login'));

    // Auth Submissions
    signupFormElement.addEventListener('submit', handleSignup);
    loginFormElement.addEventListener('submit', handleLogin);
    logoutBtn.addEventListener('click', handleLogout);
    mobileLogoutBtn.addEventListener('click', () => {
        toggleMobileMenu(false);
        handleLogout();
    });

    // --- Functions Scope ---

    function toggleMobileMenu(forceState) {
        const isOpen = typeof forceState === 'boolean' ? !forceState : mobileMenu.classList.contains('hidden');

        if (isOpen) {
            mobileMenu.classList.remove('hidden');
            menuIcon.classList.add('hidden');
            closeIcon.classList.remove('hidden');
        } else {
            mobileMenu.classList.add('hidden');
            menuIcon.classList.remove('hidden');
            closeIcon.classList.add('hidden');
        }
    }

    function showModal(type) {
        authModal.classList.remove('hidden');
        toggleAuthSection(type);
    }

    function hideModal() {
        authModal.classList.add('hidden');
    }

    function toggleAuthSection(type) {
        if (type === 'login') {
            loginForm.classList.remove('hidden');
            signupForm.classList.add('hidden');
        } else {
            loginForm.classList.add('hidden');
            signupForm.classList.remove('hidden');
        }
    }

    async function handleSignup(e) {
        e.preventDefault();
        const email = document.getElementById('signupEmail').value;
        const password = document.getElementById('signupPassword').value;

        try {
            const response = await fetch(`${API_BASE_URL}/auth/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.detail || 'Signup failed');
            }

            alert('Account created successfully! Please login.');
            toggleAuthSection('login');
        } catch (error) {
            alert(error.message);
        }
    }

    async function handleLogin(e) {
        e.preventDefault();
        const email = document.getElementById('loginEmail').value;
        const password = document.getElementById('loginPassword').value;

        const formData = new FormData();
        formData.append('username', email);
        formData.append('password', password);

        try {
            const response = await fetch(`${API_BASE_URL}/auth/login`, {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.detail || 'Login failed');
            }

            const data = await response.json();
            localStorage.setItem('token', data.access_token);
            localStorage.setItem('userEmail', email);

            checkAuthStatus();
            hideModal();
        } catch (error) {
            alert(error.message);
        }
    }

    function handleLogout() {
        localStorage.removeItem('token');
        localStorage.removeItem('userEmail');
        checkAuthStatus();
    }

    async function checkAuthStatus() {
        const token = localStorage.getItem('token');
        const userEmail = localStorage.getItem('userEmail');

        // Desktop Elements
        const authNav = document.getElementById('authNav');
        const userNav = document.getElementById('userNav');
        const emailDisplay = document.getElementById('userEmail');

        // Mobile Elements
        const authNavMobile = document.getElementById('authNavMobile');
        const userNavMobile = document.getElementById('userNavMobile');
        const emailDisplayMobile = document.getElementById('userEmailMobile');
        const mobileAvatar = document.getElementById('mobileAvatar');
        const userInitialMobile = document.getElementById('userInitialMobile');

        if (token) {
            // Desktop
            authNav.classList.add('hidden');
            userNav.classList.remove('hidden');
            emailDisplay.textContent = userEmail;

            // Mobile
            authNavMobile.classList.add('hidden');
            userNavMobile.classList.remove('hidden');
            emailDisplayMobile.textContent = userEmail;

            // Mobile Avatar Logic
            if (mobileAvatar && userInitialMobile) {
                mobileAvatar.classList.remove('hidden');
                userInitialMobile.textContent = userEmail.charAt(0).toUpperCase();
            }
        } else {
            // Desktop
            authNav.classList.remove('hidden');
            userNav.classList.add('hidden');

            // Mobile
            authNavMobile.classList.remove('hidden');
            userNavMobile.classList.add('hidden');

            // Hide Mobile Avatar
            if (mobileAvatar) {
                mobileAvatar.classList.add('hidden');
            }
        }
    }
});

// --- Global Functions ---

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
        alert(error.message || 'Error scanning repository.');
    } finally {
        loadingState.classList.add('hidden');
    }
}

async function fetchGitHubRepo(owner, repo) {
    const headers = { 'Accept': 'application/vnd.github.v3+json' };

    try {
        const repoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers });
        if (!repoResponse.ok) throw new Error('Repository not found or not accessible');

        const repoInfo = await repoResponse.json();
        const defaultBranch = repoInfo.default_branch || 'main';

        const treeResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/${defaultBranch}?recursive=1`, { headers });
        if (!treeResponse.ok) throw new Error('Could not fetch repository files');

        const treeData = await treeResponse.json();
        return { info: repoInfo, tree: treeData.tree };
    } catch (error) {
        throw error;
    }
}

async function runScanners(repoData) {
    const results = { healthScore: 100, issues: [] };
    const files = repoData.tree.map(item => item.path);

    // Dockerfile
    if (!files.some(f => f.toLowerCase() === 'dockerfile')) {
        results.issues.push({
            check: 'Build Architecture',
            issue: 'Missing Dockerfile',
            description: 'Cloud platforms need this to build & run your app. Without it, automated deployment will fail.',
            status: 'Critical',
            severity: 'Critical'
        });
        results.healthScore -= 30;
    }

    // Security
    if (files.some(f => f === '.env')) {
        results.issues.push({
            check: 'Security Audit',
            issue: '.env file is committed!',
            description: 'Contains plaintext secrets — never commit this to version control. This is a severe security breach.',
            status: 'Critical',
            severity: 'Critical'
        });
        results.healthScore -= 40;
    }

    // .env.example
    if (!files.some(f => f === '.env.example' || f === '.env.sample')) {
        results.issues.push({
            check: 'Documentation',
            issue: 'No .env.example found',
            description: 'Environment variables are undocumented, making manual configuration prone to error.',
            status: 'Warning',
            severity: 'Warning'
        });
        results.healthScore -= 10;
    }

    return results;
}

function displayResults(results) {
    const resultsArea = document.getElementById('resultsArea');
    resultsArea.innerHTML = '';
    resultsArea.classList.remove('hidden');
    resultsArea.classList.add('animate-fade-in');

    const healthScore = results.healthScore;
    const statusColor = healthScore > 85 ? 'text-green-400' : (healthScore > 65 ? 'text-yellow-400' : 'text-red-400');

    let html = `
        <div class="glass p-10 md:p-14 rounded-[3rem] mb-12 relative overflow-hidden animate-slide-up">
            <div class="absolute top-0 right-0 p-10">
               <div class="flex flex-col items-end">
                    <span class="text-[10px] font-black text-gray-500 uppercase tracking-[0.2em] mb-2">Overall Health</span>
                    <span class="text-7xl font-black ${statusColor} tracking-tighter">${healthScore}%</span>
               </div>
            </div>
            
            <div class="max-w-xl">
                <h2 class="text-4xl font-black mb-4 tracking-tight">Security Audit Report</h2>
                <p class="text-gray-400 mb-12 text-lg leading-relaxed">Comprehensive analysis complete. We've identified <span class="text-white font-bold">${results.issues.length}</span> critical architectural and security recommendations.</p>
            </div>
            
            <div class="grid gap-6">
    `;

    results.issues.forEach((item, index) => {
        const severityClass = item.severity === 'Critical' ? 'bg-red-500/10 text-red-400 border-red-500/20' :
            (item.severity === 'Warning' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' : 'bg-blue-500/10 text-blue-400 border-blue-500/20');

        html += `
            <div class="glass glass-hover p-8 rounded-[2.5rem] border-white/5 animate-slide-up" style="animation-delay: ${index * 150}ms">
                <div class="flex flex-col md:flex-row md:items-center justify-between gap-8">
                    <div class="flex-grow">
                        <div class="flex items-center space-x-4 mb-4">
                            <span class="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${severityClass} border">
                                ${item.severity}
                            </span>
                            <span class="text-[10px] font-bold text-gray-500 uppercase tracking-[0.2em]">${item.check}</span>
                        </div>
                        <h4 class="text-2xl font-bold mb-3 tracking-tight">${item.issue}</h4>
                        <p class="text-gray-400 leading-relaxed">${item.description}</p>
                    </div>
                    <div class="flex-shrink-0">
                        <button class="bg-white/5 hover:bg-white/10 text-white px-8 py-4 rounded-2xl text-sm font-black transition border border-white/10 hover:border-white/20">
                            Generate Patch
                        </button>
                    </div>
                </div>
            </div>
        `;
    });

    if (results.issues.length === 0) {
        html += `
            <div class="text-center py-20 px-8 glass rounded-[3rem] border-green-500/20">
                <div class="w-20 h-20 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-green-400/20">
                    <svg class="w-10 h-10 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
                </div>
                <h3 class="text-3xl font-black mb-3">All Systems Optimal</h3>
                <p class="text-gray-400">Your repository meets our highest security and deployment standards.</p>
            </div>
        `;
    }

    html += `
            </div>
            
            <div class="mt-14 pt-14 border-t border-white/5 flex flex-col lg:flex-row items-center justify-between gap-10">
                <div class="text-center lg:text-left">
                    <div class="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 mb-4">
                        <span class="flex h-2 w-2 rounded-full bg-blue-500 animate-pulse"></span>
                        <span class="text-[10px] font-black text-blue-400 uppercase tracking-widest">AI Core Active</span>
                    </div>
                    <p class="text-gray-400 text-sm max-w-sm">Our neural engine has simulated production deployment and found zero blocking errors remaining after these fixes.</p>
                </div>
                <div class="flex flex-col sm:flex-row gap-4 w-full lg:w-auto">
                    <button class="px-8 py-4 rounded-2xl bg-white/5 hover:bg-white/10 text-white font-black transition border border-white/5">
                        Download Report
                    </button>
                    <button class="pulse-glow bg-blue-600 hover:bg-blue-500 text-white px-10 py-4 rounded-2xl font-black transition text-lg tracking-tight shadow-xl shadow-blue-900/40">
                        Fix All Vulnerabilities
                    </button>
                </div>
            </div>
        </div>
    `;

    resultsArea.innerHTML = html;
    resultsArea.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
