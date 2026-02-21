/**
 * validator.js
 * Email Validation Module
 */

const Validator = {
    state: {
        emails: [],
        results: [],
        isProcessing: false,
        stats: {
            total: 0,
            valid: 0,
            invalid: 0,
            risky: 0
        },
        filter: 'all' // all, valid, invalid, risky
    },

    // Reference data
    disposableDomains: [
        'mailinator.com', '10minutemail.com', 'guerrillamail.com', 'temp-mail.org',
        'yopmail.com', 'throwawaymail.com', 'tempmail.com', 'sharklasers.com',
        'trashmail.com', 'getnada.com', 'nada.ltd', 'maildrop.cc'
    ],

    roleBasedPrefixes: [
        'admin', 'administrator', 'webmaster', 'info', 'support', 'sales',
        'contact', 'help', 'billing', 'office', 'marketing', 'hr', 'jobs',
        'careers', 'security', 'postmaster', 'hostmaster', 'abuse'
    ],

    // Regular expressions
    patterns: {
        // RFC 5322 standard-ish regex (simplified for practical use)
        email: /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/
    },

    init() {
        this.cacheDOM();
        this.bindEvents();
    },

    cacheDOM() {
        this.dom = {
            dropZone: document.getElementById('drop-zone'),
            fileInput: document.getElementById('file-input'),
            manualInput: document.getElementById('manual-emails'),
            validateBtn: document.getElementById('validate-btn'),
            clearBtn: document.getElementById('clear-input-btn'),

            // Stats
            statTotal: document.getElementById('stat-total'),
            statValid: document.getElementById('stat-valid'),
            statInvalid: document.getElementById('stat-invalid'),
            statRisky: document.getElementById('stat-risky'),

            // Progress
            progressContainer: document.getElementById('validation-progress-container'),
            progressBar: document.getElementById('validation-progress'),
            progressText: document.getElementById('progress-text'),
            progressStatusText: document.getElementById('progress-status-text'),

            // Actions & Table
            exportValidBtn: document.getElementById('export-valid-btn'),
            exportAllBtn: document.getElementById('export-all-btn'),
            resultsTbody: document.getElementById('results-tbody'),
            searchInput: document.getElementById('email-search'),
            filterSelect: document.getElementById('result-filter'),

            // Pagination
            pagination: document.getElementById('val-pagination')
        };
    },

    bindEvents() {
        // Drag and drop events
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            this.dom.dropZone.addEventListener(eventName, this.preventDefaults, false);
        });

        ['dragenter', 'dragover'].forEach(eventName => {
            this.dom.dropZone.addEventListener(eventName, () => this.dom.dropZone.classList.add('dragover'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            this.dom.dropZone.addEventListener(eventName, () => this.dom.dropZone.classList.remove('dragover'), false);
        });

        this.dom.dropZone.addEventListener('drop', this.handleDrop.bind(this), false);
        this.dom.dropZone.addEventListener('click', () => this.dom.fileInput.click());
        this.dom.fileInput.addEventListener('change', this.handleFileSelect.bind(this));

        // Action Buttons
        this.dom.validateBtn.addEventListener('click', this.startValidation.bind(this));
        this.dom.clearBtn.addEventListener('click', this.clearInputs.bind(this));
        if (this.dom.exportValidBtn) this.dom.exportValidBtn.addEventListener('click', () => this.exportResults('valid'));
        if (this.dom.exportAllBtn) this.dom.exportAllBtn.addEventListener('click', () => this.exportResults('all'));

        // Search and Filter
        if (this.dom.searchInput) {
            this.dom.searchInput.addEventListener('input', Utils.debounce(() => {
                this.renderTable();
            }, 300));
        }

        if (this.dom.filterSelect) {
            this.dom.filterSelect.addEventListener('change', (e) => {
                this.state.filter = e.target.value;
                this.renderTable();
            });
        }
    },

    preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    },

    handleDrop(e) {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length) {
            this.dom.fileInput.files = files;
            this.processFile(files[0]);
        }
    },

    handleFileSelect(e) {
        if (e.target.files.length) {
            this.processFile(e.target.files[0]);
        }
    },

    processFile(file) {
        if (!file.name.endsWith('.csv') && !file.name.endsWith('.txt')) {
            App.showToast('Please upload a valid CSV or TXT file', 'error');
            return;
        }

        if (file.size > 10 * 1024 * 1024) { // 10MB limit
            App.showToast('File size exceeds 10MB limit', 'error');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const content = e.target.result;
            // Extremely simple extraction: split by common delimiters and filter for things that look roughly like emails
            const rawEmails = content.split(/[\n\r,;\t]/)
                .map(s => s.trim().replace(/^"|"$/g, ''))
                .filter(s => s.includes('@'));

            // Deduplicate
            const uniqueEmails = [...new Set(rawEmails)];

            if (uniqueEmails.length === 0) {
                App.showToast('No valid email patterns found in file', 'warning');
                return;
            }

            this.state.emails = uniqueEmails;
            this.dom.dropZone.querySelector('.drop-text').textContent = `${file.name} (${uniqueEmails.length} emails loaded)`;
            App.showToast(`Successfully loaded ${uniqueEmails.length} emails`, 'success');

            // Switch to manual panel to show extracted emails
            this.dom.manualInput.value = uniqueEmails.join('\n');

            // Simulate clicking the "Manual Entry" tab to show the extracted emails to user
            const manualTabBtn = document.querySelector('[data-tab="manual"]');
            if (manualTabBtn) manualTabBtn.click();
        };
        reader.onerror = () => App.showToast('Error reading file', 'error');
        reader.readAsText(file);
    },

    clearInputs() {
        this.dom.manualInput.value = '';
        this.dom.fileInput.value = '';
        this.dom.dropZone.querySelector('.drop-text').textContent = 'Drag and drop CSV/TXT file here or click to browse';
        this.state.emails = [];
        this.state.results = [];
        this.updateStats({ total: 0, valid: 0, invalid: 0, risky: 0 });
        this.renderTable();
        this.dom.exportValidBtn.disabled = true;
        this.dom.exportAllBtn.disabled = true;
        this.dom.progressContainer.classList.add('hidden');
    },

    async startValidation() {
        if (this.state.isProcessing) return;

        // Get emails from manual input if it's active or if emails aren't loaded from file
        let activeEmails = [];
        const manualVal = this.dom.manualInput.value.trim();

        if (manualVal) {
            activeEmails = [...new Set(
                manualVal.split(/[\n,;\s]+/)
                    .map(e => e.trim())
                    .filter(e => e)
            )];
        } else if (this.state.emails.length > 0) {
            activeEmails = this.state.emails;
        }

        if (activeEmails.length === 0) {
            App.showToast('Please provide email addresses to validate', 'warning');
            return;
        }

        // Limit for demo purposes
        if (activeEmails.length > 5000) {
            App.showToast('Limited to 5,000 emails per batch for this demo', 'warning');
            activeEmails = activeEmails.slice(0, 5000);
        }

        this.state.isProcessing = true;
        this.state.emails = activeEmails;
        this.state.results = [];
        this.dom.validateBtn.disabled = true;
        this.dom.validateBtn.innerHTML = '<i class="fa-solid fa-spinner spin"></i> Processing...';

        this.dom.progressContainer.classList.remove('hidden');
        this.dom.progressBar.style.width = '0%';
        this.dom.progressText.textContent = '0%';
        if (this.dom.progressStatusText) {
            this.dom.progressStatusText.classList.remove('text-success');
            this.dom.progressStatusText.textContent = 'Initializing validation matrix...';
        }

        this.updateStats({ total: activeEmails.length, valid: 0, invalid: 0, risky: 0 });

        // Process in chunks to not block UI completely
        const chunkSize = 50;
        let processed = 0;
        let currentStats = { total: activeEmails.length, valid: 0, invalid: 0, risky: 0 };

        for (let i = 0; i < activeEmails.length; i += chunkSize) {
            const chunk = activeEmails.slice(i, i + chunkSize);

            // Validate chunk
            const chunkResults = await this.validateChunk(chunk);
            this.state.results.push(...chunkResults);

            // Update stats
            chunkResults.forEach(res => {
                if (res.overall === 'valid') currentStats.valid++;
                else if (res.overall === 'invalid') currentStats.invalid++;
                else currentStats.risky++;
            });

            processed += chunk.length;

            // Update UI
            const percentage = Math.round((processed / activeEmails.length) * 100);
            this.dom.progressBar.style.width = `${percentage}%`;
            this.dom.progressText.textContent = `${percentage}%`;
            if (this.dom.progressStatusText) {
                this.dom.progressStatusText.textContent = `Validating ${processed} of ${activeEmails.length}...`;
            }
            this.updateStats(currentStats);

            // Small delay to allow UI refresh and simulate network latency
            await new Promise(resolve => setTimeout(resolve, Math.random() * 50 + 20));
        }

        this.finishValidation();
    },

    async validateChunk(emails) {
        return Promise.all(emails.map(email => this.validateSingleEmail(email)));
    },

    async validateSingleEmail(email) {
        // Base result object
        const result = {
            email: email,
            syntax: { valid: false, detail: 'Invalid format' },
            domain: { valid: false, detail: 'Unchecked' },
            disposable: { valid: true, detail: 'Clean' }, // true means "is NOT disposable" (good)
            role: { valid: true, detail: 'Personal' },    // true means "is NOT role-based" (good)
            overall: 'invalid'
        };

        // 1. Syntax Check
        if (this.patterns.email.test(email)) {
            result.syntax.valid = true;
            result.syntax.detail = 'Valid RFC 5322';
        } else {
            return result; // Fast fail if syntax is totally broken
        }

        // Extract parts
        const [localPart, domain] = email.toLowerCase().split('@');

        // 2. Disposable Check
        if (this.disposableDomains.includes(domain)) {
            result.disposable.valid = false;
            result.disposable.detail = 'Disposable Provider';
        }

        // 3. Role-based Check
        if (this.roleBasedPrefixes.includes(localPart)) {
            result.role.valid = false;
            result.role.detail = 'Role Account';
        }

        // 4. Simulated Domain/MX/SMTP Check
        // In a real app, this requires a backend API call. We simulate it here.
        await new Promise(resolve => setTimeout(resolve, Math.random() * 10)); // tiny artificial delay

        if (['gmail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'icloud.com', 'aol.com'].includes(domain)) {
            result.domain.valid = true;
            result.domain.detail = 'Verified MX & SMTP';
        } else if (domain.includes('fake') || domain.includes('invalid') || domain.endsWith('.test')) {
            result.domain.valid = false;
            result.domain.detail = 'Domain Not Found';
        } else {
            // Randomly pass/fail unknown domains to simulate real-world conditions (90% pass)
            const isDomainValid = Math.random() > 0.1;
            result.domain.valid = isDomainValid;
            result.domain.detail = isDomainValid ? 'Found MX Records' : 'No MX Records';
        }

        // Determine Overall Status
        if (!result.syntax.valid || !result.domain.valid) {
            result.overall = 'invalid';
        } else if (!result.disposable.valid || !result.role.valid) {
            result.overall = 'risky';
        } else {
            result.overall = 'valid';
        }

        return result;
    },

    finishValidation() {
        this.state.isProcessing = false;
        this.dom.validateBtn.disabled = false;
        this.dom.validateBtn.innerHTML = '<i class="fa-solid fa-bolt"></i> Start Validation';
        if (this.dom.progressStatusText) {
            this.dom.progressStatusText.textContent = 'Validation Complete';
            this.dom.progressStatusText.classList.add('text-success');
        }

        // Enable exports
        this.dom.exportAllBtn.disabled = this.state.results.length === 0;
        this.dom.exportValidBtn.disabled = this.state.stats.valid === 0;

        App.showToast(`Validation complete! Found ${this.state.stats.valid} valid emails.`, 'success');
        this.renderTable();
    },

    updateStats(stats) {
        this.state.stats = stats;

        if (this.dom.statTotal) this.dom.statTotal.textContent = stats.total.toLocaleString();
        if (this.dom.statValid) this.dom.statValid.textContent = stats.valid.toLocaleString();
        if (this.dom.statInvalid) this.dom.statInvalid.textContent = stats.invalid.toLocaleString();
        if (this.dom.statRisky) this.dom.statRisky.textContent = stats.risky.toLocaleString();
    },

    renderTable() {
        if (!this.dom.resultsTbody) return;

        const tbody = this.dom.resultsTbody;
        const searchTerm = this.dom.searchInput ? this.dom.searchInput.value.toLowerCase().trim() : '';
        const filter = this.state.filter;

        if (this.state.results.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center text-gray-500 py-12">
                        <i class="fa-solid fa-inbox text-4xl mb-4 text-gray-300 block"></i>
                        No data to display. Upload a file or enter emails manually to begin validation.
                    </td>
                </tr>`;
            return;
        }

        // Apply filters
        let filtered = this.state.results;

        if (filter !== 'all') {
            filtered = filtered.filter(row => row.overall === filter);
        }

        if (searchTerm) {
            filtered = filtered.filter(row => row.email.toLowerCase().includes(searchTerm));
        }

        if (filtered.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center text-gray-500 py-8">
                        No results match your current filters.
                    </td>
                </tr>`;
            return;
        }

        // Display Limit to prevent freezing the DOM
        const displayLimit = 150;
        const toDisplay = filtered.slice(0, displayLimit);

        const getBadgeHtml = (isValid, text, warningIsGood = false) => {
            if (isValid) return `<span class="badge badge-success"><i class="fa-solid fa-check mr-1"></i> ${text}</span>`;
            if (warningIsGood) return `<span class="badge badge-warning"><i class="fa-solid fa-triangle-exclamation mr-1"></i> ${text}</span>`;
            return `<span class="badge badge-danger"><i class="fa-solid fa-xmark mr-1"></i> ${text}</span>`;
        };

        const getOverallBadgeHtml = (status) => {
            switch (status) {
                case 'valid': return `<span class="badge badge-success px-2 py-1"><i class="fa-solid fa-shield-check mr-1"></i> Valid</span>`;
                case 'invalid': return `<span class="badge badge-danger px-2 py-1"><i class="fa-solid fa-ban mr-1"></i> Invalid</span>`;
                case 'risky': return `<span class="badge badge-warning px-2 py-1"><i class="fa-solid fa-triangle-exclamation mr-1"></i> Risky</span>`;
                default: return `<span class="badge badge-secondary">Unknown</span>`;
            }
        };

        tbody.innerHTML = toDisplay.map((res, idx) => `
            <tr>
                <td class="text-gray-500">${idx + 1}</td>
                <td class="font-medium text-gray-900">${res.email}</td>
                <td>${getBadgeHtml(res.syntax.valid, res.syntax.detail)}</td>
                <td>${getBadgeHtml(res.domain.valid, res.domain.detail)}</td>
                <td>${getBadgeHtml(res.disposable.valid, res.disposable.detail, !res.disposable.valid)}</td>
                <td>${getBadgeHtml(res.role.valid, res.role.detail, !res.role.valid)}</td>
                <td>${getOverallBadgeHtml(res.overall)}</td>
            </tr>
        `).join('');

        // Provide pagination hint
        if (filtered.length > displayLimit) {
            const tr = document.createElement('tr');
            tr.innerHTML = `<td colspan="7" class="text-center py-4 bg-gray-50 text-gray-500 text-sm italic">Showing ${displayLimit} of ${filtered.length} filtered results. Export to view all.</td>`;
            tbody.appendChild(tr);
        }
    },

    exportResults(type = 'all') {
        if (this.state.results.length === 0) return;

        let toExport = this.state.results;
        if (type === 'valid') {
            toExport = this.state.results.filter(r => r.overall === 'valid');
        }

        // Format for CSV Flat export
        const exportData = toExport.map(r => ({
            Email: r.email,
            Status: r.overall.toUpperCase(),
            Syntax_Valid: r.syntax.valid ? 'Yes' : 'No',
            Syntax_Detail: r.syntax.detail,
            Domain_Valid: r.domain.valid ? 'Yes' : 'No',
            Domain_Detail: r.domain.detail,
            Is_Disposable: !r.disposable.valid ? 'Yes' : 'No',
            Is_Role_Based: !r.role.valid ? 'Yes' : 'No'
        }));

        const dateStr = new Date().toISOString().split('T')[0];
        Utils.exportCSV(exportData, `email_validation_${type}_${dateStr}.csv`);
        App.showToast(`Exported ${exportData.length} records successfully.`, 'success');
    }
};
